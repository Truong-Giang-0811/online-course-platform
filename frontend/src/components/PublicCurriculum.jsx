import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, Lock, PlayCircle } from "lucide-react";
import { discoveryApi } from "../api/services";
import { getErrorMessage } from "../api/client";
import { formatDuration } from "../utils/constants";
import Alert from "./Alert";

export default function PublicCurriculum({ courseId, canAccess }) {
  const [sections, setSections] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    discoveryApi.curriculum(courseId).then(({ data }) => {
      if (active) setSections(data);
    }).catch((err) => {
      if (active) setError(getErrorMessage(err, "Không thể tải nội dung khóa học."));
    });
    return () => { active = false; };
  }, [courseId]);

  if (error) return <Alert>{error}</Alert>;
  if (!sections) return <p className="muted">Đang tải chương trình học...</p>;
  if (!sections.length) return <p className="muted">Khóa học chưa có chương trình học.</p>;

  return <div className="public-curriculum">
    {sections.map((section, index) => (
      <details className="public-curriculum-section" key={section._id} open={index === 0 || section.lessons.some((lesson) => lesson.isPreview)}>
        <summary><ChevronDown size={18} /><strong>Chương {index + 1}. {section.title}</strong><small>{section.lessons.length} bài</small></summary>
        {section.lessons.map((lesson) => {
          const path = canAccess ? `/watch/${courseId}/${section._id}/${lesson._id}` : `/courses/${courseId}/preview/${section._id}/${lesson._id}`;
          return <div className="public-curriculum-lesson" key={lesson._id}>
            <span>{canAccess || lesson.isPreview ? <PlayCircle size={18} /> : <Lock size={16} />}</span>
            <span className="public-curriculum-lesson-title">{lesson.title}</span>
            {lesson.durationSeconds > 0 && <small>{formatDuration(lesson.durationSeconds)}</small>}
            {canAccess || lesson.isPreview ? <Link to={path} aria-label={`${canAccess ? "Mở bài học" : "Xem thử"} ${lesson.title}`}>{canAccess ? "Mở bài học" : "Xem thử"}</Link> : <small>Đã khóa</small>}
          </div>;
        })}
        {!section.lessons.length && <p className="muted public-curriculum-empty">Chương chưa có bài học được công bố.</p>}
      </details>
    ))}
  </div>;
}
