import { AlertCircle, CheckCircle2, RotateCcw } from "lucide-react";
import { formatDuration } from "../utils/constants";

export default function VideoProgressNotice({ resumedAt, isCompleted, saveError, retry }) {
  return <>
    {resumedAt > 0 && !isCompleted && <div className="tracked-resume-notice"><RotateCcw size={17} /> Tiếp tục từ <strong>{formatDuration(Math.floor(resumedAt))}</strong></div>}
    {isCompleted && <div className="tracked-complete-notice"><CheckCircle2 size={20} /><strong>Đã hoàn thành bài học!</strong></div>}
    {saveError && <div className="tracked-save-error" role="alert"><AlertCircle size={17} /><span>{saveError}</span><button type="button" className="btn btn-sm" onClick={retry}>Kiểm tra lại</button></div>}
  </>;
}
