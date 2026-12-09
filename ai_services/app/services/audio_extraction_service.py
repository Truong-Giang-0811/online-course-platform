import asyncio
import shutil
from datetime import datetime, timezone
from pathlib import Path

from fastapi import HTTPException

from app.core.config import settings
from app.repositories.video_job_repository import VideoJobRepository

class AudioExtractionService:
    """Extract a Whisper-friendly WAV track from an ingested local video."""
    def __init__(self):
        self.jobs = VideoJobRepository(settings.database_path)

    async def extract(self, job_id: str) -> dict:
        job = self.jobs.get(job_id)
        if not job:
            raise HTTPException(status_code=404, detail="Không tìm thấy video ingestion job.")
        source = Path(job.get("file_path") or "")
        if not job.get("file_path") or not source.is_file():
            raise HTTPException(status_code=409, detail="Video chưa được tải về hoặc file video không còn tồn tại.")

        settings.audios_dir.mkdir(parents=True, exist_ok=True)
        target = settings.audios_dir / f"{job_id}.wav"
        partial = settings.audios_dir / f"{job_id}.wav.part"
        command = [
            settings.ffmpeg_binary, "-hide_banner", "-nostdin", "-y",
            "-i", str(source), "-map", "0:a:0", "-vn",
            "-ac", str(settings.audio_channels), "-ar", str(settings.audio_sample_rate),
            "-c:a", "pcm_s16le", "-f", "wav", str(partial)
        ]
        try:
            process = await asyncio.create_subprocess_exec(
                *command, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE
            )
            try:
                stdout, stderr = await asyncio.wait_for(
                    process.communicate(), timeout=settings.audio_extraction_timeout_seconds
                )
            except asyncio.TimeoutError:
                process.kill()
                await process.communicate()
                raise HTTPException(status_code=504, detail="FFmpeg xử lý âm thanh quá thời gian cho phép.")
            if process.returncode != 0:
                message = stderr.decode(errors="replace")[-2000:]
                raise HTTPException(status_code=422, detail=(
                    "Không thể trích xuất âm thanh. Video có thể không chứa audio stream hoặc bị lỗi. " + message
                ))
            if not partial.is_file() or partial.stat().st_size <= 44:
                raise HTTPException(status_code=422, detail="File âm thanh đầu ra rỗng hoặc không hợp lệ.")
            partial.replace(target)
            result = {
                "audio_file_name": target.name,
                "audio_file_path": str(target.resolve()),
                "audio_file_size_bytes": target.stat().st_size,
                "audio_format": "wav",
                "audio_codec": "pcm_s16le",
                "audio_sample_rate": settings.audio_sample_rate,
                "audio_channels": settings.audio_channels,
                "audio_extracted_at": datetime.now(timezone.utc).isoformat(),
                "status": "audio_extracted",
            }
            self.jobs.update(job_id, **result)
            return {"job_id": job_id, **result}
        except HTTPException:
            partial.unlink(missing_ok=True)
            raise
        except FileNotFoundError:
            partial.unlink(missing_ok=True)
            raise HTTPException(status_code=500, detail=f"Không tìm thấy FFmpeg executable: {settings.ffmpeg_binary}")
        except Exception as exc:
            partial.unlink(missing_ok=True)
            raise HTTPException(status_code=500, detail=f"Lỗi trích xuất âm thanh: {str(exc)}")

audio_extraction_service = AudioExtractionService()
