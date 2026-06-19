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

/** Browser media importer with decoded duration and waveform extraction. */
export const browserMediaImporter: SubtitleMediaImporter = {
  id: "editor.browser-media",
  accepts: ["audio", "video"],
  async import(input: MediaImportInput) {
    let durationMs = 0;
    let waveformPeaks: Float32Array | undefined;
    try {
      const audioContext = new AudioContext();
      const buffer = await audioContext.decodeAudioData(input.data.slice(0));
      durationMs = Math.round(buffer.duration * 1_000);
      waveformPeaks = extractPeaks(
        Array.from({ length: buffer.numberOfChannels }, (_, channel) =>
          buffer.getChannelData(channel),
        ),
      );
      await audioContext.close();
    } catch {
      const media = document.createElement(input.type.startsWith("video/") ? "video" : "audio");
      durationMs = await new Promise<number>((resolve, reject) => {
        media.preload = "metadata";
        media.onloadedmetadata = () => resolve(Math.round(media.duration * 1_000));
        media.onerror = () => reject(new TypeError("Unable to decode media metadata"));
        media.src = input.url ?? URL.createObjectURL(new Blob([input.data], { type: input.type }));
      });
    }
    return {
      id: input.name,
      name: input.name,
      kind: input.type.startsWith("video/") ? "video" : "audio",
      durationMs,
      url: input.url,
      waveformPeaks,
    };
  },
};
