import asyncio
import logging
import shutil
import uuid
import json
import re
from datetime import datetime, timezone
from pathlib import Path

from fastapi import HTTPException

from app.core.config import settings
from app.repositories.video_job_repository import VideoJobRepository

logger = logging.getLogger(__name__)


class FrameExtractionService:
    """Extract representative frames from an ingested local video."""

    def __init__(self):
        self.jobs = VideoJobRepository(settings.database_path)

    async def extract(self, job_id: str) -> dict:
        job = self.jobs.get(job_id)

        if not job:
            raise HTTPException(
                status_code=404,
                detail="Không tìm thấy video ingestion job.",
            )

        source = Path(job.get("file_path") or "")

        # Chỉ cần video còn tồn tại.
        # Không kiểm tra status vì status chỉ biểu diễn bước gần nhất.
        if not source.is_file():
            raise HTTPException(
                status_code=409,
                detail="File video không còn tồn tại.",
            )

        settings.frames_dir.mkdir(parents=True, exist_ok=True)

        # A new directory prevents files from a previous extraction being reused.
        output_dir = settings.frames_dir / f"{job_id}-{uuid.uuid4().hex}"
        output_dir.mkdir(parents=True, exist_ok=True)

        command = [
            settings.ffmpeg_binary,
            "-hide_banner",
            "-nostdin",
            "-y",
            "-i",
            str(source),
            "-vf",
            (
                f"setpts=PTS-STARTPTS,select='isnan(prev_selected_t)+gte(t-prev_selected_t,{settings.frame_interval_seconds})',"
                f"scale={settings.frame_width}:-2,showinfo"
            ),
            "-fps_mode", "vfr",
            "-q:v",
            str(settings.frame_quality),
            "-frames:v",
            str(settings.max_frames_per_job),
            str(output_dir / "frame_%05d.jpg"),
        ]

        try:
            process = await asyncio.create_subprocess_exec(
                *command,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
            )

            try:
                stdout, stderr = await asyncio.wait_for(
                    process.communicate(),
                    timeout=settings.frame_extraction_timeout_seconds,
                )

            except asyncio.TimeoutError:
                process.kill()
                await process.communicate()

                shutil.rmtree(output_dir, ignore_errors=True)

                raise HTTPException(
                    status_code=504,
                    detail="FFmpeg trích xuất frame quá thời gian cho phép.",
                )

            if process.returncode != 0:
                shutil.rmtree(output_dir, ignore_errors=True)

                message = stderr.decode(errors="replace")[-2000:]

                raise HTTPException(
                    status_code=422,
                    detail=(
                        "Không thể trích xuất frame từ video. "
                        + message
                    ),
                )

            files = sorted(output_dir.glob("frame_*.jpg"))
            files = files[: settings.max_frames_per_job]
            timestamps = [float(value) for value in re.findall(r"\bn:\s*\d+\s+pts:\s*[-\d]+\s+pts_time:([\d.]+)", stderr.decode(errors="replace"))]
            if not files or len(timestamps) != len(files):
                raise HTTPException(status_code=422, detail="Không thể xác định timestamp cho các frame.")

            frames = []

            for index, frame in enumerate(files, start=1):
                frames.append(
                    {
                        "index": index,
                        "timestamp_seconds": timestamps[index - 1],
                        "file_name": frame.name,
                        "file_path": str(frame.resolve()),
                        "width": None,
                        "height": None,
                    }
                )

            extracted_at = datetime.now(timezone.utc).isoformat()
            (output_dir / "frames.json").write_text(json.dumps(frames, ensure_ascii=False, indent=2), encoding="utf-8")

            self.jobs.update(
                job_id,
                status="frames_extracted",
                frames_dir=str(output_dir.resolve()),
                frames_count=len(frames),
                frame_interval_seconds=settings.frame_interval_seconds,
                frames_extracted_at=extracted_at,
            )

            logger.info(
                "Extracted %s frames for job %s",
                len(frames),
                job_id,
            )

            return {
                "success": True,
                "job_id": job_id,
                "status": "frames_extracted",
                "frames_dir": str(output_dir.resolve()),
                "frames_count": len(frames),
                "frames": frames,
                "frames_extracted_at": extracted_at,
            }

        except HTTPException:
            raise

        except FileNotFoundError:
            shutil.rmtree(output_dir, ignore_errors=True)

            raise HTTPException(
                status_code=500,
                detail=f"Không tìm thấy FFmpeg executable: {settings.ffmpeg_binary}",
            )

        except Exception as exc:
            shutil.rmtree(output_dir, ignore_errors=True)

            logger.exception("Frame extraction failed")

            raise HTTPException(
                status_code=500,
                detail=f"Lỗi trích xuất frame: {str(exc)}",
            )


frame_extraction_service = FrameExtractionService()
