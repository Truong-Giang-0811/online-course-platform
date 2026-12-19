import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, ChevronRight, FileText } from "lucide-react";
import { discoveryApi } from "../api/services";
import { getErrorMessage } from "../api/client";
import LessonVideoPlayer from "../components/LessonVideoPlayer";
import Alert from "../components/Alert";
import "./LearnCoursePage.css";

export default function LessonPreviewPage() {
  const { id, sectionId, lessonId } = useParams();
  return <LessonPreview key={`${id}:${sectionId}:${lessonId}`} courseId={id} sectionId={sectionId} lessonId={lessonId} />;
}

function LessonPreview({ courseId, sectionId, lessonId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const back = `/courses/${courseId}`;

  useEffect(() => {
    let active = true;
    discoveryApi.previewLesson(courseId, sectionId, lessonId).then((response) => {
      if (active) setData(response.data);
    }).catch((err) => {
      if (active) setError(getErrorMessage(err, "Không thể mở bài học xem thử."));
    });
    return () => { active = false; };
  }, [courseId, sectionId, lessonId]);

  return <div className="watch-page lesson-preview-page">
    <nav className="watch-breadcrumb">
      <Link to={back}><ArrowLeft size={16} /> {data?.course.title || "Chi tiết khóa học"}</Link>
      {data && <><ChevronRight size={15} /><span>{data.section.title}</span></>}
    </nav>
    <Alert>{error}</Alert>
    {!data && !error && <div className="watch-loading">Đang tải bài học xem thử...</div>}
    {data && <>
      <div className="watch-video-info lesson-preview-info">
        <p className="muted">Bài học xem thử miễn phí</p>
        <h1>{data.lesson.title}</h1>
      </div>
      {data.lesson.videoUrl && <LessonVideoPlayer lesson={data.lesson} />}
      {data.lesson.content && <section className="watch-description"><h2>Nội dung bài học</h2><div className="watch-description-text">{data.lesson.content}</div></section>}
      {data.lesson.resources?.length > 0 && <section className="watch-description"><h2>Tài liệu bài học</h2><div className="watch-resources">
        {data.lesson.resources.map((resource, index) => <a key={`${resource.url}:${index}`} className="watch-resource" href={resource.url} target="_blank" rel="noopener noreferrer"><FileText size={19} /> <span>{resource.name}</span><ArrowRight size={15} /></a>)}
      </div></section>}
      <div className="lesson-preview-cta"><p>Đăng ký khóa học để truy cập đầy đủ chương trình học và lưu tiến độ.</p><Link className="btn btn-primary" to={back}>Xem chi tiết khóa học <ArrowRight size={16} /></Link></div>
    </>}
  </div>;
}
