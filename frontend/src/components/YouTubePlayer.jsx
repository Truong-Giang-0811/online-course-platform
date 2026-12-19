import { useEffect, useRef, useState } from "react";
import { getYouTubeId } from "../utils/youtube";
import { loadYouTubePlayerAPI } from "../utils/youtubePlayer";
import Alert from "./Alert";

export default function YouTubePlayer({ videoUrl, title, startAt = 0, onReady, onStateChange, onDestroy, onDuration }) {
  const host = useRef(null);
  const callbacks = useRef({ title, onReady, onStateChange, onDestroy, onDuration });
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const id = getYouTubeId(videoUrl);

  useEffect(() => {
    callbacks.current = { title, onReady, onStateChange, onDestroy, onDuration };
  }, [title, onReady, onStateChange, onDestroy, onDuration]);

  useEffect(() => {
    if (!id || !host.current) return;
    let active = true;
    let player;
    let durationTimer;
    const iframe = document.createElement("iframe");
    const params = new URLSearchParams({ enablejsapi: "1", origin: window.location.origin, playsinline: "1", rel: "0", start: String(Math.max(0, Math.floor(startAt))) });
    iframe.src = `https://www.youtube-nocookie.com/embed/${id}?${params}`;
    iframe.title = callbacks.current.title || "Video YouTube";
    iframe.allow = "accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; web-share";
    iframe.allowFullscreen = true;
    iframe.referrerPolicy = "strict-origin-when-cross-origin";
    host.current.appendChild(iframe);

    const reportDuration = () => {
      const duration = player?.getDuration?.();
      if (duration > 0 && getYouTubeId(player.getVideoUrl()) === id) {
        callbacks.current.onDuration?.(duration);
        clearInterval(durationTimer);
      }
    };

    loadYouTubePlayerAPI().then((YT) => {
      if (!active) return;
      player = new YT.Player(iframe, { events: {
        onReady: (event) => {
          if (!active) return;
          callbacks.current.onReady?.(event.target);
          if (callbacks.current.onDuration) {
            durationTimer = setInterval(reportDuration, 500);
            reportDuration();
          }
        },
        onStateChange: (event) => { if (active) callbacks.current.onStateChange?.(event); },
        onError: () => { if (active) setError("YouTube không thể phát video này. Hãy kiểm tra quyền nhúng hoặc thử lại."); },
      } });
    }).catch((err) => { if (active) setError(err.message); });

    return () => {
      active = false;
      clearInterval(durationTimer);
      if (player) {
        callbacks.current.onDestroy?.(player);
        player.destroy();
      }
      iframe.remove();
    };
  }, [id, startAt, attempt]);

  return <>
    <div className="watch-player" ref={host} />
    {error && <Alert>{error} <button type="button" className="btn btn-sm" onClick={() => { setError(""); setAttempt((value) => value + 1); }}>Thử lại</button></Alert>}
  </>;
}
