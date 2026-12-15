/** Decode one frame without re-encoding or reading the file into JavaScript memory. */
export function readableVideoDuration(file: Blob): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.muted = true; video.playsInline = true; video.preload = "auto";
    const cleanup = () => { clearTimeout(timer); video.pause(); video.removeAttribute("src"); video.load(); URL.revokeObjectURL(url); };
    const timer = setTimeout(() => { cleanup(); reject(new Error("This video could not be opened. Choose an H.264 MP4 or WebM video.")); }, 15000);
    video.onloadeddata = () => { const duration = video.duration; cleanup(); Number.isFinite(duration) && duration > 0 ? resolve(duration) : reject(new Error("Invalid video duration.")); };
    video.onerror = () => { cleanup(); reject(new Error("This browser cannot play that video. Choose an H.264 MP4 or WebM video.")); };
    video.src = url;
    video.load();
  });
}