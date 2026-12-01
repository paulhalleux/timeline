import type { MediaImportInput, SubtitleMediaImporter } from "@subtitle/platform";

const extractPeaks = (channels: readonly Float32Array[], length = 2_000): Float32Array => {
  const sampleCount = channels[0]?.length ?? 0;
  if (sampleCount === 0) return new Float32Array();
  const peaks = new Float32Array(Math.min(length, sampleCount));
  const bucketSize = sampleCount / peaks.length;
  for (let bucket = 0; bucket < peaks.length; bucket++) {
    const start = Math.floor(bucket * bucketSize);
    const end = Math.max(start + 1, Math.floor((bucket + 1) * bucketSize));
    let peak = 0;
    for (const channel of channels) {
      for (let sample = start; sample < end; sample++) {
        peak = Math.max(peak, Math.abs(channel[sample] ?? 0));
      }
    }
    peaks[bucket] = peak;
  }
  return peaks;
};

const decodeAudio = async (
  data: ArrayBuffer,
): Promise<{ readonly durationMs: number; readonly peaks: Float32Array } | undefined> => {
  const audioContext = new AudioContext();
  try {
    const buffer = await audioContext.decodeAudioData(data.slice(0));
    return {
      durationMs: Math.round(buffer.duration * 1_000),
      peaks: extractPeaks(
        Array.from({ length: buffer.numberOfChannels }, (_, channel) =>
          buffer.getChannelData(channel),
        ),
      ),
    };
  } catch {
    return undefined;
  } finally {
    await audioContext.close();
  }
};

const extractVideoAudioPeaks = async (
  input: import("mediabunny").Input,
  durationMs: number,
  length = 2_000,
): Promise<Float32Array | undefined> => {
  const { AudioBufferSink } = await import("mediabunny");
  const audioTrack = await input.getPrimaryAudioTrack();
  if (!audioTrack || !(await audioTrack.canDecode())) return undefined;
  const peaks = new Float32Array(length);
  const durationSeconds = Math.max(0.001, durationMs / 1_000);
  const sink = new AudioBufferSink(audioTrack);
  for await (const wrapped of sink.buffers()) {
    const buffer = wrapped.buffer;
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
      const samples = buffer.getChannelData(channel);
      for (let sample = 0; sample < samples.length; sample++) {
        const time = wrapped.timestamp + sample / buffer.sampleRate;
        const bucket = Math.min(length - 1, Math.floor((time / durationSeconds) * length));
        peaks[bucket] = Math.max(peaks[bucket] ?? 0, Math.abs(samples[sample] ?? 0));
      }
    }
  }
  return peaks;
};

const prepareVideo = async (
  data: ArrayBuffer,
  type: string,
): Promise<{
  readonly blob: Blob;
  readonly durationMs: number;
  readonly frameRate?: number;
  readonly mimeType: string;
  readonly peaks?: Float32Array;
}> => {
  const { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output } =
    await import("mediabunny");
  const sourceBlob = new Blob([Uint8Array.from(new Uint8Array(data)).buffer], { type });
  const input = new Input({
    source: new BlobSource(sourceBlob),
    formats: ALL_FORMATS,
  });
  try {
    const durationMs = Math.round((await input.computeDuration()) * 1_000);
    const peaks = await extractVideoAudioPeaks(input, durationMs);
    const videoTrack = await input.getPrimaryVideoTrack();
    if (!videoTrack) throw new TypeError("The media has no video track");
    const packetStats = await videoTrack.computePacketStats(120);
    const frameRate =
      Number.isFinite(packetStats.averagePacketRate) && packetStats.averagePacketRate > 0
        ? Math.round(packetStats.averagePacketRate * 1_000) / 1_000
        : undefined;
    if (await videoTrack.canDecode()) {
      return { blob: sourceBlob, durationMs, frameRate, mimeType: type, peaks };
    }

    const target = new BufferTarget();
    const output = new Output({
      format: new Mp4OutputFormat(),
      target,
    });
    const conversion = await Conversion.init({
      input,
      output,
      tracks: "primary",
      video: { codec: "avc", forceTranscode: true },
      audio: { codec: "aac", forceTranscode: true },
    });
    if (!conversion.isValid) {
      throw new TypeError("This browser cannot decode or convert the video codec");
    }
    await conversion.execute();
    if (!target.buffer) throw new TypeError("Video conversion produced no output");
    return {
      blob: new Blob([target.buffer], { type: "video/mp4" }),
      durationMs,
      frameRate,
      mimeType: "video/mp4",
      peaks,
    };
  } finally {
    input.dispose();
  }
};

/** Imports browser media while retaining sole ownership of its object URL. */
export const browserMediaImporter: SubtitleMediaImporter = {
  id: "editor.browser-media",
  accepts: ["audio", "video"],
  async import(input: MediaImportInput) {
    if (input.data.byteLength === 0) {
      throw new TypeError(`"${input.name}" is empty and contains no media data`);
    }
    const kind = input.type.startsWith("video/") ? "video" : "audio";
    const decodedAudio = kind === "audio" ? await decodeAudio(input.data) : undefined;
    const preparedVideo = kind === "video" ? await prepareVideo(input.data, input.type) : undefined;
    const blob =
      preparedVideo?.blob ??
      new Blob([Uint8Array.from(new Uint8Array(input.data)).buffer], {
        type: input.type,
      });

    return {
      id: input.name,
      name: input.name,
      kind,
      durationMs: preparedVideo?.durationMs ?? decodedAudio?.durationMs ?? 0,
      frameRate: preparedVideo?.frameRate,
      url: URL.createObjectURL(blob),
      mimeType: preparedVideo?.mimeType ?? input.type,
      waveformPeaks: preparedVideo?.peaks ?? decodedAudio?.peaks,
    };
  },
};
