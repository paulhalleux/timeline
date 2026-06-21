/** Opens a browser file picker and resolves the first selected file. */
export const pickBrowserFile = (accept: string): Promise<File | undefined> =>
  new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.addEventListener(
      "change",
      () => {
        resolve(input.files?.[0]);
        input.remove();
      },
      { once: true },
    );
    input.addEventListener(
      "cancel",
      () => {
        resolve(undefined);
        input.remove();
      },
      { once: true },
    );
    input.click();
  });

/** Infers a useful media MIME type when the browser leaves File.type empty. */
export const inferBrowserMediaType = (file: File): string => {
  if (file.type) return file.type;
  const extension = file.name.split(".").pop()?.toLowerCase();
  const types: Readonly<Record<string, string>> = {
    mp3: "audio/mpeg",
    wav: "audio/wav",
    ogg: "audio/ogg",
    flac: "audio/flac",
    m4a: "audio/mp4",
    aac: "audio/aac",
    mp4: "video/mp4",
    m4v: "video/mp4",
    mov: "video/quicktime",
    webm: "video/webm",
    mkv: "video/x-matroska",
  };
  return (extension && types[extension]) ?? "video/*";
};
