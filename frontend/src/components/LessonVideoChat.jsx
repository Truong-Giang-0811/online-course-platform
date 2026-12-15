import { useEffect, useId, useRef, useState } from "react";
import { Bot, Clock3, Send } from "lucide-react";
import { getErrorMessage } from "../api/client";
import { lessonApi } from "../api/services";
import { formatDuration } from "../utils/constants";
import "./LessonVideoChat.css";

const SOURCE_LABELS = {
  transcript: "Lời giảng",
  ocr: "Chữ trên màn hình",
  vision: "Mô tả hình ảnh",
};
const QUESTION_LIMIT = 1000;
const INDEX_RETRY_COUNT = 8;

function waitForIndex(signal) {
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    const timer = setTimeout(finish, 4000);
    signal.addEventListener("abort", finish, { once: true });
  });
}

export default function LessonVideoChat({ courseId, sectionId, lessonId, onSeek }) {
  const titleId = useId();
  const inputId = useId();
  const request = useRef(null);
  const log = useRef(null);
  const [draft, setDraft] = useState("");
  const [turns, setTurns] = useState([]);
  const [pending, setPending] = useState(null);
  const [indexing, setIndexing] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => () => request.current?.abort(), []);

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [turns, pending]);

  async function ask(event) {
    event.preventDefault();
    const question = draft.trim();
    if (!question || request.current) return;

    const controller = new AbortController();
    request.current = controller;
    setError("");
    setPending(question);
    setDraft("");

    const payload = {
      question,
      previous_questions: turns.filter(({ status }) => status === "answered")
        .slice(-2).map((turn) => turn.question),
    };
    try {
      for (let attempt = 0; attempt <= INDEX_RETRY_COUNT; attempt += 1) {
        controller.signal.throwIfAborted();
        const { data } = await lessonApi.askVideo(courseId, sectionId, lessonId, payload, controller.signal);
        if (controller.signal.aborted) return;
        if (data.status !== "preparing") {
          setTurns((previous) => [...previous, { question, ...data }]);
          return;
        }
        setIndexing(true);
        if (attempt < INDEX_RETRY_COUNT) await waitForIndex(controller.signal);
      }
      setError("Video vẫn đang được lập chỉ mục. Hãy gửi lại câu hỏi sau ít phút.");
      setDraft(question);
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(getErrorMessage(err, "Chưa thể gửi câu hỏi. Hãy thử lại."));
        setDraft(question);
      }
    } finally {
      request.current = null;
      if (!controller.signal.aborted) {
        setPending(null);
        setIndexing(false);
      }
    }
  }

  return (
    <section className="watch-chat" aria-labelledby={titleId}>
      <header className="watch-chat-header">
        <span className="watch-chat-icon"><Bot size={22} aria-hidden="true" /></span>
        <div>
          <h2 id={titleId}>Trợ lý học tập</h2>
          <p>Hỏi về video này và xem lại đoạn được trích dẫn.</p>
        </div>
      </header>

      <div className="watch-chat-log" role="log" aria-label="Cuộc trò chuyện về video" ref={log}>
        {turns.map(({ question, answer, citations }, index) => (
          <div key={index} className="watch-chat-turn">
            <p className="watch-chat-question">{question}</p>
            <div className="watch-chat-answer">
              <p>{answer}</p>
              {citations.length > 0 && (
                <ul className="watch-chat-citations" aria-label="Trích dẫn từ video">
                  {citations.map(({ chunk_id, start_seconds, end_seconds, kind, text }) => {
                    const start = formatDuration(Math.floor(start_seconds));
                    const end = formatDuration(Math.floor(end_seconds));
                    return (
                      <li key={JSON.stringify([chunk_id, start_seconds, end_seconds, kind, text])}>
                        <button type="button" onClick={() => onSeek(start_seconds)} aria-label={`Tua video đến ${start}`}>
                          <Clock3 size={14} aria-hidden="true" />
                          {start === end ? start : `${start} – ${end}`}
                        </button>
                        <div><strong>{SOURCE_LABELS[kind]}</strong><p>{text}</p></div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        ))}
        {pending && (
          <div className="watch-chat-turn">
            <p className="watch-chat-question">{pending}</p>
            <p className="watch-chat-progress">
              {indexing ? "Đang lập chỉ mục nội dung video…" : "Đang tìm đoạn video liên quan…"}
            </p>
          </div>
        )}
      </div>

      {error && <p className="watch-chat-error" role="alert">{error}</p>}
      <form className="watch-chat-form" onSubmit={ask}>
        <label htmlFor={inputId}>Câu hỏi của bạn</label>
        <div>
          <textarea
            id={inputId}
            rows={2}
            maxLength={QUESTION_LIMIT}
            placeholder="Giảng viên đã giải thích khái niệm này như thế nào?"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            disabled={Boolean(pending)}
            required
          />
          <button type="submit" disabled={Boolean(pending) || !draft.trim()}>
            <Send size={16} aria-hidden="true" /> Gửi
          </button>
        </div>
      </form>
    </section>
  );
}
