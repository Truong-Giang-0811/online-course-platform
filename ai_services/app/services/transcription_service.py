
import asyncio
import json
import logging

from datetime import datetime, timezone
from pathlib import Path

import whisper

from fastapi import HTTPException

from app.core.config import settings
from app.repositories.video_job_repository import VideoJobRepository


logger = logging.getLogger(__name__)


class TranscriptionService:

    def __init__(self):
        self.jobs = VideoJobRepository(
            settings.database_path
        )

    async def transcribe(self, job_id: str):

        # ==========================================
        # 1. Find video job
        # ==========================================

        job = self.jobs.get(job_id)

        if not job:
            raise HTTPException(
                status_code=404,
                detail="Video job not found",
            )

        # ==========================================
        # 2. Validate extracted audio
        # ==========================================

        audio_path = job.get("audio_file_path")

        if not audio_path:
            raise HTTPException(
                status_code=409,
                detail="Audio has not been extracted",
            )

        audio_file = Path(audio_path)

        if not audio_file.is_file():
            raise HTTPException(
                status_code=409,
                detail="Audio file does not exist",
            )

        # ==========================================
        # 3. Run Whisper transcription
        # ==========================================

        try:
            result = await asyncio.wait_for(
                asyncio.to_thread(
                    self._run_whisper,
                    str(audio_file),
                ),
                timeout=settings.transcription_timeout_seconds,
            )

        except asyncio.TimeoutError as exc:
            logger.error(
                "Transcription timeout for job %s",
                job_id,
            )

            raise HTTPException(
                status_code=504,
                detail="Transcription timed out",
            ) from exc

        except Exception as exc:
            logger.exception(
                "Whisper transcription failed for job %s",
                job_id,
            )

            raise HTTPException(
                status_code=500,
                detail="Transcription failed",
            ) from exc

        # ==========================================
        # 4. Extract transcript and segments
        # ==========================================

        transcript_text = result.get(
            "text",
            "",
        ).strip()

        segments = []

        for segment in result.get("segments", []):
            segments.append(
                {
                    "start": float(segment["start"]),
                    "end": float(segment["end"]),
                    "text": segment["text"].strip(),
                }
            )

        transcript_language = result.get(
            "language",
            settings.whisper_language,
        )

        # ==========================================
        # 5. Save transcript JSON
        # ==========================================

        settings.transcripts_dir.mkdir(
            parents=True,
            exist_ok=True,
        )

        transcript_path = (
            settings.transcripts_dir / f"{job_id}.json"
        )

        temp_path = transcript_path.with_name(
            transcript_path.name + ".part"
        )

        transcript_data = {
            "job_id": job_id,
            "model": settings.whisper_model,
            "language": transcript_language,
            "text": transcript_text,
            "segments": segments,
        }

        try:
            with temp_path.open(
                "w",
                encoding="utf-8",
            ) as file:
                json.dump(
                    transcript_data,
                    file,
                    ensure_ascii=False,
                    indent=2,
                )

            temp_path.replace(transcript_path)

        except OSError as exc:
            logger.exception(
                "Cannot save transcript for job %s",
                job_id,
            )

            raise HTTPException(
                status_code=500,
                detail="Cannot save transcript",
            ) from exc

        # ==========================================
        # 6. Update SQLite
        # ==========================================

        transcribed_at = datetime.now(
            timezone.utc
        ).isoformat()

        self.jobs.update(
            job_id,
            status="transcribed",
            transcript_text=transcript_text,
            transcript_json=str(transcript_path),
            transcript_model=settings.whisper_model,
            transcript_language=transcript_language,
            transcribed_at=transcribed_at,
        )

        # ==========================================
        # 7. Return result
        # ==========================================

        return {
            "success": True,
            "job_id": job_id,
            "status": "transcribed",
            "transcript_text": transcript_text,
            "transcript_model": settings.whisper_model,
            "transcript_language": transcript_language,
            "segments": segments,
            "transcribed_at": transcribed_at,
        }

    def _run_whisper(self, audio_path: str):

        model = whisper.load_model(
            settings.whisper_model,
            device=settings.whisper_device,
        )

        result = model.transcribe(
            audio_path,
            language=settings.whisper_language,
            fp16=settings.whisper_device != "cpu",
        )

        return result


transcription_service = TranscriptionService()
