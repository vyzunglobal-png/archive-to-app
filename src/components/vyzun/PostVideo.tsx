import { useEffect, useRef } from "react";

/** Decoder ownership lasts only as long as this video is inside the three-slot feed window. */
export function PostVideo({ src, active }: { src: string; active: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.src = src; video.load();
    return () => { video.pause(); video.removeAttribute("src"); video.load(); };
  }, [src]);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (!active) { video.pause(); return; }
    document.querySelectorAll("video").forEach(other => { if (other !== video) other.pause(); });
    void video.play().catch(() => { video.muted = true; void video.play().catch(() => undefined); });
  }, [active, src]);
  return <video ref={ref} src={src} controls playsInline muted autoPlay={active} preload={active ? "auto" : "metadata"} className="mt-3 aspect-video max-h-80 w-full rounded-lg object-contain" />;
}