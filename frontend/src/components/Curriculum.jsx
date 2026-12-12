
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Pencil,
  Play,
  Plus,
  Trash2,
} from "lucide-react";

import { getErrorMessage } from "../api/client";
import { lessonApi, sectionApi } from "../api/services";
import { formatDuration } from "../utils/constants";
import { getYouTubeId } from "../utils/youtube";
import Alert from "./Alert";
import LessonForm from "./LessonForm";
import LessonModeration from "./LessonModeration";
import "./Curriculum.css";

const moveIds = (items, index, delta) => {
  const ids = items.map((item) => item._id);
  const target = index + delta;

  if (target < 0 || target >= ids.length) return null;

  [ids[index], ids[target]] = [
    ids[target],
    ids[index],
  ];

  return ids;
};

function SectionItem({
  courseId,
  section,
  index,
  total,
  editable,
  reviewing,
  canReview,
  onChanged,
  onError,
  onMove,
}) {
  const [lessons, setLessons] = useState([]);
  const [open, setOpen] = useState(true);
  const [renaming, setRenaming] = useState(false);
  const [title, setTitle] = useState(section.title);
  const [lessonFormFor, setLessonFormFor] = useState(null);
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const reload = () => setReloadKey((value) => value + 1);

  useEffect(() => {
    let cancelled = false;
    let timer;

    const load = async () => {
      try {
        const response = await lessonApi.list(
          courseId,
          section._id
        );

        if (!cancelled) {
          setLessons(response.data || []);
        }
      } catch (error) {
        if (!cancelled) {
          onError(getErrorMessage(error));
        }
      }
      if (!cancelled && reviewing) timer = setTimeout(load, 5000);
    };

    load();

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [courseId, section._id, onError, reloadKey, reviewing]);

  const run = async (action, after = reload) => {
    if (busy) return false;

    setBusy(true);
    onError("");

    try {
      await action();
      after();
      return true;
    } catch (error) {
      onError(getErrorMessage(error));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveTitle = async (event) => {
    event.preventDefault();

    if (!title.trim()) {
      onError("Tên chương không được để trống.");
      return;
    }

    const success = await run(
      () =>
        sectionApi.update(courseId, section._id, {
          title: title.trim(),
        }),
      onChanged
    );

    if (success) setRenaming(false);
  };

  const handleDeleteSection = () => {
    if (
      !window.confirm(
        `Xóa chương "${section.title}" và các bài học bên trong?`
      )
    ) {
      return;
    }

    run(
      () => sectionApi.remove(courseId, section._id),
      onChanged
    );
  };

  const handleSaveLesson = async (lesson, payload) => {
    if (lesson) {
      await lessonApi.update(
        courseId,
        section._id,
        lesson._id,
        payload
      );
    } else {
      await lessonApi.create(
        courseId,
        section._id,
        payload
      );
    }

    setLessonFormFor(null);
    reload();
  };

  return (
    <article className="cgn-curriculum-section">
      <div className="cgn-curriculum-section-head">
        {renaming ? (
          <form
            className="cgn-curriculum-rename"
            onSubmit={saveTitle}
          >
            <input
              aria-label="Tên chương"
              maxLength={180}
              value={title}
              onChange={(event) =>
                setTitle(event.target.value)
              }
            />

            <button
              type="submit"
              className="btn btn-sm btn-primary"
              disabled={busy}
            >
              Lưu
            </button>

            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setRenaming(false);
                setTitle(section.title);
              }}
            >
              Hủy
            </button>
          </form>
        ) : (
          <button
            type="button"
            className="cgn-curriculum-section-title"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
          >
            {open ? (
              <ChevronDown size={19} />
            ) : (
              <ChevronRight size={19} />
            )}

            <span>
              <strong>
                Chương {index + 1}: {section.title}
              </strong>

              <small>{lessons.length} bài học</small>
            </span>
          </button>
        )}

        {editable && !renaming && (
          <div className="cgn-curriculum-actions">
            <button
              type="button"
              title="Đưa chương lên"
              disabled={busy || index === 0}
              onClick={() => onMove(index, -1)}
            >
              <ArrowUp size={15} />
            </button>

            <button
              type="button"
              title="Đưa chương xuống"
              disabled={busy || index === total - 1}
              onClick={() => onMove(index, 1)}
            >
              <ArrowDown size={15} />
            </button>

            <button
              type="button"
              title="Đổi tên chương"
              disabled={busy}
              onClick={() => setRenaming(true)}
            >
              <Pencil size={15} />
            </button>

            <button
              type="button"
              title="Xóa chương"
              className="danger"
              disabled={busy}
              onClick={handleDeleteSection}
            >
              <Trash2 size={15} />
            </button>
          </div>
        )}
      </div>

      {open && (
        <div className="cgn-curriculum-lessons">
          {lessons.map((lesson, lessonIndex) =>
            lessonFormFor === lesson._id ? (
              <div
                className="cgn-curriculum-form"
                key={lesson._id}
              >
                <LessonForm
                  lesson={lesson}
                  onCancel={() => setLessonFormFor(null)}
                  onSubmit={(payload) =>
                    handleSaveLesson(lesson, payload)
                  }
                />
              </div>
            ) : (
              <div
                className="cgn-curriculum-lesson"
                key={lesson._id}
              >
                <span className="cgn-curriculum-lesson-icon">
                  <Play size={15} />
                </span>

                <div className="cgn-curriculum-lesson-info">
                  <strong>
                    {lessonIndex + 1}. {lesson.title}
                  </strong>

                  <small>
                    {formatDuration(lesson.durationSeconds)}

                    {lesson.isPreview &&
                      " · Cho phép xem trước"}

                    {lesson.resources?.length > 0 &&
                      ` · ${lesson.resources.length} tài liệu`}
                  </small>
                  {lesson.videoProvider === "cloudinary" && lesson.videoUrl ? (
                    <a className="badge" href={lesson.videoUrl} target="_blank" rel="noreferrer">Cloudinary</a>
                  ) : getYouTubeId(lesson.videoUrl) ? (
                    <a className="badge" href={lesson.videoUrl} target="_blank" rel="noreferrer">YouTube</a>
                  ) : lesson.videoUrl ? <span className="badge">Video URL</span> : null}
                  <LessonModeration
                    courseId={courseId}
                    sectionId={section._id}
                    lesson={lesson}
                    reviewing={reviewing}
                    canReview={canReview}
                    onChanged={reload}
                  />
                </div>

                <div className="cgn-curriculum-actions">
                  <Link
                    to={`/watch/${courseId}/${section._id}/${lesson._id}`}
                    className="cgn-curriculum-watch"
                    title="Xem bài học"
                  >
                    <Play size={14} />
                    Xem
                  </Link>

                  {editable && (
                    <>
                      <button
                        type="button"
                        title="Đưa bài lên"
                        disabled={busy || lessonIndex === 0}
                        onClick={() =>
                          run(() =>
                            lessonApi.reorder(
                              courseId,
                              section._id,
                              moveIds(lessons, lessonIndex, -1)
                            )
                          )
                        }
                      >
                        <ArrowUp size={14} />
                      </button>

                      <button
                        type="button"
                        title="Đưa bài xuống"
                        disabled={
                          busy ||
                          lessonIndex === lessons.length - 1
                        }
                        onClick={() =>
                          run(() =>
                            lessonApi.reorder(
                              courseId,
                              section._id,
                              moveIds(lessons, lessonIndex, 1)
                            )
                          )
                        }
                      >
                        <ArrowDown size={14} />
                      </button>

                      <button
                        type="button"
                        title="Sửa bài học"
                        disabled={busy}
                        onClick={() =>
                          setLessonFormFor(lesson._id)
                        }
                      >
                        <Pencil size={14} />
                      </button>

                      <button
                        type="button"
                        title="Xóa bài học"
                        className="danger"
                        disabled={busy}
                        onClick={() => {
                          if (
                            window.confirm(
                              `Xóa bài học "${lesson.title}"?`
                            )
                          ) {
                            run(() =>
                              lessonApi.remove(
                                courseId,
                                section._id,
                                lesson._id
                              )
                            );
                          }
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            )
          )}

          {lessons.length === 0 && (
            <div className="cgn-curriculum-empty">
              Chương này chưa có bài học.
            </div>
          )}

          {editable &&
            (lessonFormFor === "new" ? (
              <div className="cgn-curriculum-form">
                <LessonForm
                  onCancel={() => setLessonFormFor(null)}
                  onSubmit={(payload) =>
                    handleSaveLesson(null, payload)
                  }
                />
              </div>
            ) : (
              <button
                type="button"
                className="cgn-curriculum-add-lesson"
                onClick={() => {
                  setLessonFormFor("new");
                  setOpen(true);
                }}
              >
                <Plus size={17} />
                Thêm bài học
              </button>
            ))}
        </div>
      )}
    </article>
  );
}

export default function Curriculum({ courseId, editable, reviewing, canReview }) {
  const [sections, setSections] = useState([]);
  const [newTitle, setNewTitle] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const reload = () =>
    setReloadKey((value) => value + 1);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const response = await sectionApi.list(courseId);

        if (!cancelled) {
          setSections(response.data || []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(getErrorMessage(err));
        }
      }
    };

    load();

    return () => {
      cancelled = true;
    };
  }, [courseId, reloadKey]);

  const handleAdd = async (event) => {
    event.preventDefault();

    if (!newTitle.trim()) {
      setError("Vui lòng nhập tên chương.");
      return;
    }

    setBusy(true);
    setError("");

    try {
      await sectionApi.create(courseId, {
        title: newTitle.trim(),
      });

      setNewTitle("");
      reload();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleMove = async (index, delta) => {
    const ids = moveIds(sections, index, delta);
    if (!ids) return;

    setBusy(true);
    setError("");

    try {
      const response = await sectionApi.reorder(
        courseId,
        ids
      );

      setSections(response.data || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="cgn-curriculum">

      <Alert>{error}</Alert>

      <div className="cgn-curriculum-list">
        {sections.map((section, index) => (
          <SectionItem
            key={section._id}
            courseId={courseId}
            section={section}
            index={index}
            total={sections.length}
            editable={editable}
            reviewing={reviewing}
            canReview={canReview}
            onChanged={reload}
            onError={setError}
            onMove={handleMove}
          />
        ))}
      </div>

      {sections.length === 0 && (
        <div className="cgn-curriculum-empty">
          <BookOpen size={26} />
          <p>Khóa học chưa có chương nào.</p>
        </div>
      )}

      {editable && (
        <form
          className="cgn-curriculum-add-section"
          onSubmit={handleAdd}
        >
          <input
            aria-label="Tên chương mới"
            placeholder="Nhập tên chương mới..."
            maxLength={180}
            value={newTitle}
            onChange={(event) =>
              setNewTitle(event.target.value)
            }
            disabled={busy}
          />

          <button
            type="submit"
            className="btn btn-primary"
            disabled={busy || !newTitle.trim()}
          >
            <Plus size={17} />
            Thêm chương
          </button>
        </form>
      )}
    </div>
  );
}
