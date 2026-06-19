import type { MediaImportInput, SubtitleMediaImporter } from "@subtitle/platform";

const loadDuration = (url: string, kind: "audio" | "video"): Promise<number> =>
  new Promise((resolve, reject) => {
    const media = document.createElement(kind);
    const timeout = window.setTimeout(() => {
      cleanup();
      reject(new TypeError("Timed out while reading media metadata"));
    }, 15_000);
    const cleanup = (): void => {
      window.clearTimeout(timeout);
      media.removeAttribute("src");
      media.load();
    };
    media.preload = "metadata";
    media.onloadedmetadata = () => {
      const duration = media.duration;
      cleanup();
      if (!Number.isFinite(duration) || duration <= 0) {
        reject(new TypeError("Media has no readable duration"));
        return;
      }
      resolve(Math.round(duration * 1_000));
    };
    media.onerror = () => {
      cleanup();
      reject(new TypeError("Unable to read media metadata"));
    };
    media.src = url;
  });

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

const normalizeVideo = async (
  data: ArrayBuffer,
  type: string,
): Promise<{ readonly blob: Blob; readonly durationMs: number } | undefined> => {
  const { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output } =
    await import("mediabunny");
  const input = new Input({
    source: new BlobSource(new Blob([Uint8Array.from(new Uint8Array(data)).buffer], { type })),
    formats: ALL_FORMATS,
  });
  try {
    const durationMs = Math.round((await input.computeDuration()) * 1_000);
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
    if (!conversion.isValid) return undefined;
    await conversion.execute();
    if (!target.buffer) return undefined;
    return {
      blob: new Blob([target.buffer], { type: "video/mp4" }),
      durationMs,
    };
  } catch {
    return undefined;
  } finally {
    input.dispose();
  }
};

/** Browser media importer using native metadata and optional audio waveform decoding. */
export const browserMediaImporter: SubtitleMediaImporter = {
  id: "editor.browser-media",
  accepts: ["audio", "video"],
  async import(input: MediaImportInput) {
    const kind = input.type.startsWith("video/") ? "video" : "audio";
    const normalizedVideo =
      kind === "video" ? await normalizeVideo(input.data, input.type) : undefined;
    const normalizedUrl = normalizedVideo ? URL.createObjectURL(normalizedVideo.blob) : undefined;
    if (normalizedUrl && input.url) URL.revokeObjectURL(input.url);
    const ownedUrl = input.url
      ? undefined
      : URL.createObjectURL(
          new Blob([Uint8Array.from(new Uint8Array(input.data)).buffer], {
            type: input.type,
          }),
        );
    const url = normalizedUrl ?? input.url ?? ownedUrl;
    if (!url) throw new TypeError("Media URL could not be created");

    const decodedAudio = kind === "audio" ? await decodeAudio(input.data) : undefined;
    let durationMs = normalizedVideo?.durationMs ?? decodedAudio?.durationMs ?? 0;
    try {
      durationMs = await loadDuration(url, kind);
    } catch {
      if (durationMs === 0 && kind === "video") durationMs = 10_000;
    }

    return {
      id: input.name,
      name: input.name,
      kind,
      durationMs,
      url,
      mimeType: normalizedVideo ? "video/mp4" : input.type,
      waveformPeaks: decodedAudio?.peaks,
    };
  },
};
