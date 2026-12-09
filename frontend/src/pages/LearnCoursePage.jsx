import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { getErrorMessage } from "../api/client";
import { courseApi, enrollmentApi, lessonApi, sectionApi } from "../api/services";
import Alert from "../components/Alert";
import { formatDuration } from "../utils/constants";
import { getYouTubeEmbedUrl } from "../utils/youtube";
import "./LearnCoursePage.css";

export default function LearnCoursePage() {
  const { courseId } = useParams();
  const navigate = useNavigate();
  const [course, setCourse] = useState(null);
  const [sections, setSections] = useState([]);
  const [lessonsBySection, setLessonsBySection] = useState({});
  const [selectedLesson, setSelectedLesson] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let ignore = false;
    const load = async () => {
      setLoading(true); setError("");
      try {
        const access = await enrollmentApi.check(courseId);
        if (!access.data?.canAccess) {
          navigate(`/courses/${courseId}`, { replace: true, state: { accessDenied: true } });
          return;
        }
        const [courseRes, sectionRes] = await Promise.all([courseApi.get(courseId), sectionApi.list(courseId)]);
        if (ignore) return;
        setCourse(courseRes.data);
        setSections(sectionRes.data || []);
        const lessonEntries = await Promise.all((sectionRes.data || []).map(async (section) => {
          const result = await lessonApi.list(courseId, section._id);
          return [section._id, result.data || []];
        }));
        if (ignore) return;
        const mapped = Object.fromEntries(lessonEntries);
        setLessonsBySection(mapped);
        const firstLesson = lessonEntries.flatMap(([, lessons]) => lessons)[0];
        if (firstLesson) {
          const section = (sectionRes.data || []).find((item) => String(item._id) === String(firstLesson.section));
          if (section) {
            const detail = await lessonApi.get(courseId, section._id, firstLesson._id);
            if (!ignore) setSelectedLesson(detail.data);
          }
        }
      } catch (err) {
        if (!ignore) setError(getErrorMessage(err, "Không thể tải nội dung khóa học."));
      } finally { if (!ignore) setLoading(false); }
    };
    load();
    return () => { ignore = true; };
  }, [courseId, navigate]);

  const lessonCount = useMemo(() => Object.values(lessonsBySection).reduce((sum, lessons) => sum + lessons.length, 0), [lessonsBySection]);

  const openLesson = async (sectionId, lessonId) => {
    setError("");
    try {
      const result = await lessonApi.get(courseId, sectionId, lessonId);
      setSelectedLesson(result.data);
    } catch (err) { setError(getErrorMessage(err)); }
  };

  if (loading) return <div className="learn-loading">Đang tải nội dung học tập...</div>;
  if (!course) return <div className="learn-page"><Alert>{error || "Không thể mở khóa học."}</Alert><Link className="btn" to="/my-learning">Quay lại khóa học của tôi</Link></div>;

  const embedUrl = selectedLesson?.videoUrl ? getYouTubeEmbedUrl(selectedLesson.videoUrl) : null;

  return (
    <div className="learn-page">
      <header className="learn-header"><div><Link to="/my-learning">← Khóa học của tôi</Link><h1>{course.title}</h1><p>{lessonCount} bài học · {sections.length} chương</p></div><Link className="btn" to={`/courses/${courseId}`}>Thông tin khóa học</Link></header>
      <Alert>{error}</Alert>
      <div className="learn-layout">
        <aside className="learn-curriculum"><div className="learn-curriculum-heading"><strong>Nội dung khóa học</strong><span>{lessonCount} bài</span></div>
          {sections.map((section, index) => <section className="learn-section" key={section._id}>
            <h2>Chương {index + 1}: {section.title}</h2>
            {(lessonsBySection[section._id] || []).map((lesson, lessonIndex) => <button key={lesson._id} className={`learn-lesson-link ${selectedLesson?._id === lesson._id ? "active" : ""}`} onClick={() => openLesson(section._id, lesson._id)}><span className="learn-lesson-number">{lessonIndex + 1}</span><span className="learn-lesson-copy"><strong>{lesson.title}</strong><small>{formatDuration(lesson.durationSeconds)}</small></span></button>)}
            {(lessonsBySection[section._id] || []).length === 0 && <p className="learn-no-lessons">Chưa có bài học.</p>}
          </section>)}
        </aside>
        <main className="learn-content">
          {selectedLesson ? <>
            <div className="learn-player">{selectedLesson.videoUrl && (selectedLesson.videoProvider === "cloudinary" || (!embedUrl && /\.(mp4|mov|webm|m4v)(?:$|\?)/i.test(selectedLesson.videoUrl))) ? <video src={selectedLesson.videoUrl} controls playsInline preload="metadata" /> : embedUrl ? <iframe src={embedUrl} title={selectedLesson.title} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen /> : selectedLesson.videoUrl ? <a href={selectedLesson.videoUrl} target="_blank" rel="noreferrer">Mở video bài học ↗</a> : <div className="learn-no-video">Bài học không có video</div>}</div>
            <div className="learn-lesson-detail"><span className="learn-eyebrow">LESSON CONTENT</span><h2>{selectedLesson.title}</h2>{selectedLesson.content ? <div className="learn-rich-content">{selectedLesson.content.split(/\r?\n/).map((line, index) => line ? <p key={index}>{line}</p> : <br key={index} />)}</div> : <p className="learn-muted">Giảng viên chưa bổ sung nội dung văn bản.</p>}
              {selectedLesson.resources?.length > 0 && <section className="learn-resources"><h3>Tài liệu bài học</h3>{selectedLesson.resources.map((resource) => <a key={resource._id || resource.url} href={resource.url} target="_blank" rel="noreferrer"><span>▧</span><span><strong>{resource.name}</strong><small>{resource.type.toUpperCase()}</small></span><b>↗</b></a>)}</section>}
            </div>
          </> : <div className="learn-empty">Chọn một bài học trong danh sách để bắt đầu.</div>}
        </main>
      </div>
    </div>
  );
}
