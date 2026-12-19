import { useCallback, useEffect, useRef, useState } from "react";
import { learningProgressApi } from "../api/services";
import { getErrorMessage } from "../api/client";
import { createPlaybackTracker } from "../utils/playbackTracker";

export default function useTrackedPlayback({ courseId, lesson, completed, onSaved, onCompleted }) {
  const lessonId = String(lesson._id);
  const videoRevision = lesson.videoRevision || 0;
  const [tracker] = useState(createPlaybackTracker);
  const [completedLocally, setCompletedLocally] = useState(false);
  const [saveError, setSaveError] = useState("");
  const completedRef = useRef(completed);
  const mounted = useRef(true);
  const callbacks = useRef({ onSaved, onCompleted });
  const queue = useRef(Promise.resolve());
  const failedRanges = useRef([]);
  const lastSave = useRef(0);
  const lastSnapshot = useRef(null);

  useEffect(() => {
    callbacks.current = { onSaved, onCompleted };
    if (completed) completedRef.current = true;
  }, [completed, onSaved, onCompleted]);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const flush = useCallback((snapshot, ended = false) => {
    if (!snapshot || completedRef.current) return Promise.resolve(null);
    const { duration, position } = snapshot;
    if (!(duration > 0) || !Number.isFinite(position) || !Number.isFinite(duration)) return Promise.resolve(null);

    const segmentBatch = tracker.takeRanges();
    const positionSeconds = Math.max(0, Math.min(duration, position));
    const base = { positionSeconds, mediaDurationSeconds: duration, videoRevision };
    lastSave.current = performance.now();
    lastSnapshot.current = { snapshot, ended };

    const request = queue.current.then(async () => {
      if (completedRef.current) return null;
      const ranges = [...failedRanges.current, ...segmentBatch];
      failedRanges.current = [];
      const batches = ranges.length ? ranges : [null];
      let result;
      for (let index = 0; index < batches.length; index += 1) {
        try {
          const range = batches[index];
          const response = await learningProgressApi.update(courseId, lessonId, {
            ...base,
            ended: ended && index === batches.length - 1,
            ...(range ? { playedRange: range } : {}),
          });
          result = response.data;
          if (mounted.current) callbacks.current.onSaved?.(result);
          if (result?.progress?.completed) {
            completedRef.current = true;
            if (mounted.current) {
              setCompletedLocally(true);
              setSaveError("");
              callbacks.current.onCompleted?.(result);
            }
            return result;
          }
        } catch (error) {
          failedRanges.current = batches.slice(index).filter(Boolean);
          if (mounted.current) setSaveError(getErrorMessage(error, "Không lưu được tiến độ. Vui lòng thử lại."));
          return null;
        }
      }
      if (mounted.current) setSaveError(ended ? "Video đã kết thúc nhưng chưa xem đủ 95% nội dung. Hãy xem những đoạn còn thiếu." : "");
      return result;
    });
    queue.current = request.catch((error) => {
      if (mounted.current) setSaveError(getErrorMessage(error, "Không lưu được tiến độ."));
    });
    return queue.current;
  }, [courseId, lessonId, tracker, videoRevision]);

  const record = useCallback((snapshot) => {
    if (!snapshot || !(snapshot.duration > 0)) { tracker.reset(); return; }
    if (completedRef.current) return;
    const now = performance.now();
    tracker.sample(snapshot.position, now, snapshot.rate);
    if (now - lastSave.current >= 2000) void flush(snapshot);
  }, [tracker, flush]);

  const reset = useCallback(() => tracker.reset(), [tracker]);
  const retry = () => {
    if (lastSnapshot.current) void flush(lastSnapshot.current.snapshot, lastSnapshot.current.ended);
  };

  return { record, reset, flush, retry, saveError, isCompleted: completed || completedLocally };
}
