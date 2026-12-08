import { useRef, useState } from "react";

export type Upload = {
  name: string;
  kind: "image" | "video";
  // A local copy for the preview, so the file shows before it is on the server.
  previewUrl: string;
  width: number;
  height: number;
  progress: number;
  mediaId: string | null;
  error: string | null;
};

function sizeOf(file: File, url: string) {
  return new Promise<{ width: number; height: number }>((resolve, reject) => {
    if (file.type.startsWith("video/")) {
      const video = document.createElement("video");
      video.preload = "metadata";
      video.onloadedmetadata = () =>
        resolve({ width: video.videoWidth, height: video.videoHeight });
      video.onerror = () => reject(new Error("unreadable"));
      video.src = url;
    } else {
      const image = new Image();
      image.onload = () =>
        resolve({ width: image.naturalWidth, height: image.naturalHeight });
      image.onerror = () => reject(new Error("unreadable"));
      image.src = url;
    }
  });
}

// One file per post. It goes up at once, so it is ready when the person presses Share.
export function useUpload() {
  const [upload, setUpload] = useState<Upload | null>(null);
  const request = useRef<XMLHttpRequest | null>(null);

  function clear() {
    request.current?.abort();
    request.current = null;
    if (upload) URL.revokeObjectURL(upload.previewUrl);
    setUpload(null);
  }

  async function start(file: File) {
    clear();
    const kind = file.type.startsWith("video/") ? "video" : "image";
    const previewUrl = URL.createObjectURL(file);
    // HEIC and some videos do not show in the browser. The server still reads them.
    const size = await sizeOf(file, previewUrl).catch(() => ({
      width: 4,
      height: 3,
    }));
    const base: Upload = {
      name: file.name,
      kind,
      previewUrl,
      ...size,
      progress: 0,
      mediaId: null,
      error: null,
    };
    setUpload(base);
    const xhr = new XMLHttpRequest();
    request.current = xhr;
    xhr.open("POST", "/api/upload");
    xhr.setRequestHeader(
      "content-type",
      file.type || "application/octet-stream",
    );
    xhr.setRequestHeader("x-file-name", encodeURIComponent(file.name));
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable)
        setUpload((current) =>
          current?.previewUrl === previewUrl
            ? { ...current, progress: event.loaded / event.total }
            : current,
        );
    };
    xhr.onload = () => {
      const body = JSON.parse(xhr.responseText || "{}") as {
        id?: string;
        width?: number;
        height?: number;
        message?: string;
      };
      setUpload((current) =>
        current?.previewUrl !== previewUrl
          ? current
          : xhr.status === 200 && body.id
            ? {
                ...current,
                progress: 1,
                mediaId: body.id,
                width: body.width ?? current.width,
                height: body.height ?? current.height,
              }
            : { ...current, error: body.message ?? "The upload failed." },
      );
    };
    xhr.onerror = () =>
      setUpload((current) =>
        current?.previewUrl === previewUrl
          ? { ...current, error: "The upload failed. Check the connection." }
          : current,
      );
    xhr.send(file);
  }

  return { upload, start, clear };
}
