import { AlertCircle, Play } from "lucide-react";
import { getYouTubeEmbedUrl } from "../utils/youtube";
import { isDirectVideo } from "../utils/video";

export default function LessonVideoPlayer({ lesson }) {
  const videoUrl = lesson?.videoUrl?.trim() || "";
  const youtubeUrl = getYouTubeEmbedUrl(videoUrl);

  if (!videoUrl) return (
    <div className="watch-player">
      <div className="watch-player-empty">
        <Play size={38} />
        <strong>Bài học chưa có video</strong>
        <p>Giảng viên chưa bổ sung video cho bài học này.</p>
      </div>
    </div>
  );

  if (youtubeUrl) return (
    <div className="watch-player">
      <iframe src={youtubeUrl} title={lesson.title} allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
    </div>
  );

  if (isDirectVideo(lesson)) return (
    <div className="watch-player">
      <video src={videoUrl} controls playsInline preload="metadata" controlsList="nodownload">Trình duyệt không hỗ trợ video này.</video>
    </div>
  );

  return (
    <div className="watch-player">
      <div className="watch-player-empty">
        <AlertCircle size={38} />
        <strong>Không thể phát video</strong>
        <p>Nguồn video hiện tại không được hỗ trợ. Giảng viên cần cập nhật lại video.</p>
      </div>
    </div>
  );
}
