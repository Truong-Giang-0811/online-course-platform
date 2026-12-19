import { useEffect, useRef, useState } from "react";
import useTrackedPlayback from "./useTrackedPlayback";
import VideoProgressNotice from "./VideoProgressNotice";

const snapshot = (video) => video && Number.isFinite(video.duration) && video.duration > 0
  ? { position: video.currentTime, duration: video.duration, rate: video.playbackRate }
  : null;

export default function TrackedVideoPlayer(props) {
  const { lesson, initialPosition = 0, completed = false } = props;
  const videoRef = useRef(null);
  const playing = useRef(false);
  const restoring = useRef(false);
  const lastSnapshot = useRef(null);
  const [resumePosition] = useState(() => completed ? 0 : Math.max(0, Number(initialPosition) || 0));
  const [resumedAt, setResumedAt] = useState(0);
  const { record, flush, reset, retry, saveError, isCompleted } = useTrackedPlayback(props);

  const handleLoadedMetadata = (event) => {
    const video = event.currentTarget;
    if (!snapshot(video) || resumePosition <= 0) return;
    const resume = Math.min(resumePosition, Math.max(0, video.duration - 0.5));
    if (!resume) return;
    restoring.current = true;
    video.currentTime = resume;
    setResumedAt(resume);
  };

  useEffect(() => {
    const video = videoRef.current;
    const save = () => {
      if (restoring.current) return;
      if (video?.seeking) { void flush(lastSnapshot.current); return; }
      const current = snapshot(video);
      if (playing.current && !video.paused) record(current);
      void flush(current);
    };
    const handleVisibilityChange = () => { if (document.visibilityState === "hidden") save(); };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      save();
      reset();
      playing.current = false;
    };
  }, [record, flush, reset]);

  return <div className="tracked-video-wrapper">
    <div className="watch-player">
      <video ref={videoRef} src={lesson.videoUrl} controls playsInline preload="metadata" controlsList="nodownload"
        onLoadedMetadata={handleLoadedMetadata}
        onPlay={(event) => {
          playing.current = true;
          reset();
          if (!restoring.current) {
            lastSnapshot.current = snapshot(event.currentTarget);
            record(lastSnapshot.current);
          }
        }}
        onTimeUpdate={(event) => {
          const video = event.currentTarget;
          if (playing.current && !video.paused && !video.seeking && !restoring.current) {
            lastSnapshot.current = snapshot(video);
            record(lastSnapshot.current);
          }
        }}
        onSeeking={() => {
          reset();
          if (!restoring.current) void flush(lastSnapshot.current);
        }}
        onSeeked={(event) => {
          restoring.current = false;
          reset();
          const video = event.currentTarget;
          lastSnapshot.current = snapshot(video);
          playing.current = !video.paused;
          if (playing.current) record(lastSnapshot.current);
          else void flush(lastSnapshot.current);
        }}
        onWaiting={() => reset()}
        onPlaying={(event) => {
          playing.current = true;
          reset();
          if (!restoring.current) {
            lastSnapshot.current = snapshot(event.currentTarget);
            record(lastSnapshot.current);
          }
        }}
        onPause={(event) => {
          const video = event.currentTarget;
          if (restoring.current || video.seeking) { playing.current = false; reset(); return; }
          if (playing.current) record(snapshot(video));
          playing.current = false;
          reset();
          void flush(snapshot(video));
        }}
        onEnded={(event) => {
          if (playing.current && !restoring.current) record(snapshot(event.currentTarget));
          playing.current = false;
          reset();
          void flush(snapshot(event.currentTarget), true);
        }}>
        Trình duyệt không hỗ trợ video này.
      </video>
    </div>
    <VideoProgressNotice resumedAt={resumedAt} isCompleted={isCompleted} saveError={saveError} retry={retry} />
  </div>;
}
