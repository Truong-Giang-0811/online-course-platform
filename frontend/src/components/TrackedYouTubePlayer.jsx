import { useCallback, useEffect, useRef, useState } from "react";
import YouTubePlayer from "./YouTubePlayer";
import useTrackedPlayback from "./useTrackedPlayback";
import VideoProgressNotice from "./VideoProgressNotice";
import { getYouTubeId } from "../utils/youtube";

const PLAYING = 1;
const ENDED = 0;

export default function TrackedYouTubePlayer(props) {
  const { lesson, initialPosition = 0, completed = false } = props;
  const [resumePosition] = useState(() => {
    if (completed) return 0;
    const position = Math.max(0, Math.floor(Number(initialPosition) || 0));
    return lesson.durationSeconds > 0 ? Math.min(position, Math.max(0, lesson.durationSeconds - 1)) : position;
  });
  const videoId = getYouTubeId(lesson.videoUrl);
  const playerRef = useRef(null);
  const playing = useRef(false);
  const hasPlayed = useRef(false);
  const endedRef = useRef(false);
  const { record, flush, reset, retry, isCompleted, saveError } = useTrackedPlayback(props);

  const read = useCallback((player) => {
    try {
      if (!player || getYouTubeId(player.getVideoUrl()) !== videoId) return null;
      const duration = player.getDuration();
      const position = player.getCurrentTime();
      const rate = player.getPlaybackRate();
      if (!(duration > 0) || !Number.isFinite(position) || !(rate > 0)) return null;
      return { duration, position, rate };
    } catch { return null; }
  }, [videoId]);

  const onReady = (player) => {
    playerRef.current = player;
    if (player.getPlayerState() === PLAYING) onStateChange({ target: player, data: PLAYING });
  };
  const onStateChange = (event) => {
    const current = read(event.target);
    if (event.data === PLAYING) {
      reset();
      playing.current = true;
      endedRef.current = false;
      if (current) hasPlayed.current = true;
      record(current);
      return;
    }
    if (playing.current) record(current);
    reset();
    playing.current = false;
    if (event.data === ENDED) endedRef.current = true;
    if (hasPlayed.current) void flush(current, endedRef.current);
  };

  const save = useCallback((player) => {
    if (!hasPlayed.current) return;
    const current = read(player);
    if (playing.current) record(current);
    void flush(current, endedRef.current);
  }, [read, record, flush]);

  const onDestroy = (player) => {
    save(player);
    reset();
    playing.current = false;
    hasPlayed.current = false;
    playerRef.current = null;
  };

  useEffect(() => {
    const interval = setInterval(() => {
      const player = playerRef.current;
      if (!player || !playing.current) return;
      try {
        if (player.getPlayerState() === PLAYING) {
          const current = read(player);
          if (current) hasPlayed.current = true;
          record(current);
        }
        else reset();
      } catch { reset(); }
    }, 250);
    const onVisibilityChange = () => { if (document.visibilityState === "hidden") save(playerRef.current); };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [read, record, reset, save]);

  return <div className="tracked-video-wrapper">
    <YouTubePlayer videoUrl={lesson.videoUrl} title={lesson.title} startAt={resumePosition} onReady={onReady} onStateChange={onStateChange} onDestroy={onDestroy} />
    <VideoProgressNotice resumedAt={resumePosition} isCompleted={isCompleted} saveError={saveError} retry={retry} />
  </div>;
}
