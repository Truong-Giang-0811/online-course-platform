import asyncio
import json
import logging

from datetime import datetime, timezone
from pathlib import Path

import pytesseract

from fastapi import HTTPException
from PIL import Image, ImageOps

from app.core.config import settings
from app.repositories.video_job_repository import VideoJobRepository

logger = logging.getLogger(__name__)


class OcrService:
    """Nhận diện văn bản trong các frame đã trích xuất bằng Tesseract."""

    def __init__(self):
        self.jobs = VideoJobRepository(settings.database_path)

    async def recognize(self, job_id: str) -> dict:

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
        # 2. Validate extracted frames
        # ==========================================

        frames_dir = job.get("frames_dir")

        if not frames_dir:
            raise HTTPException(
                status_code=409,
                detail="Frames have not been extracted",
            )

        frames_path = Path(frames_dir)

        if not frames_path.is_dir():
            raise HTTPException(
                status_code=409,
                detail="Frames directory does not exist",
            )

        files = sorted(frames_path.glob("frame_*.jpg"))

        try:
            frames = json.loads((frames_path / "frames.json").read_text(encoding="utf-8"))
            timestamps = {frame["file_name"]: frame["timestamp_seconds"] for frame in frames}
            if not all(file.name in timestamps for file in files):
                raise ValueError("Incomplete frame timestamps")
        except (OSError, ValueError, KeyError, TypeError) as exc:
            raise HTTPException(status_code=409, detail="Frame timestamps are unavailable; extract frames again.") from exc

        if not files:
            raise HTTPException(
                status_code=409,
                detail="No frame found for OCR",
            )

        # ==========================================
        # 3. Run Tesseract OCR
        # ==========================================

        try:
            items = await asyncio.wait_for(
                asyncio.to_thread(
                    self._run_ocr,
                    files,
                    timestamps,
                ),
                timeout=settings.ocr_timeout_seconds,
            )

        except asyncio.TimeoutError as exc:
            logger.error(
                "OCR timeout for job %s",
                job_id,
            )

            raise HTTPException(
                status_code=504,
                detail="OCR timed out",
            ) from exc

        except Exception as exc:
            logger.exception(
                "Tesseract OCR failed for job %s",
                job_id,
            )

            raise HTTPException(
                status_code=500,
                detail="OCR failed",
            ) from exc

        # ==========================================
        # 4. Build OCR text
        # ==========================================

        ocr_text = "\n".join(
            item["text"]
            for item in items
            if item["text"]
        ).strip()

        frames_count = len(items)

        avg_confidence = None

        if frames_count:
            avg_confidence = round(
                sum(item["confidence"] for item in items)
                / frames_count,
                2,
            )

        # ==========================================
        # 5. Save OCR JSON
        # ==========================================

        settings.ocr_dir.mkdir(
            parents=True,
            exist_ok=True,
        )

        ocr_path = settings.ocr_dir / f"{job_id}.json"

        temp_path = ocr_path.with_name(
            ocr_path.name + ".part"
        )

        ocr_data = {
            "job_id": job_id,
            "engine": "tesseract",
            "language": settings.ocr_language,
            "frames_count": frames_count,
            "avg_confidence": avg_confidence,
            "items": items,
        }

        try:
            with temp_path.open(
                "w",
                encoding="utf-8",
            ) as file:
                json.dump(
                    ocr_data,
                    file,
                    ensure_ascii=False,
                    indent=2,
                )

            temp_path.replace(ocr_path)

        except OSError:
            logger.exception(
                "Cannot save OCR result for job %s",
                job_id,
            )

            raise HTTPException(
                status_code=500,
                detail="Cannot save OCR result",
            )

        # ==========================================
        # 6. Update SQLite
        # ==========================================

        processed_at = datetime.now(
            timezone.utc
        ).isoformat()

        self.jobs.update(
            job_id,
            status="ocr_completed",
            ocr_text=ocr_text,
            ocr_json=str(ocr_path),
            ocr_engine="tesseract",
            ocr_language=settings.ocr_language,
            ocr_frames_count=frames_count,
            ocr_avg_confidence=avg_confidence,
            ocr_processed_at=processed_at,
        )

        # ==========================================
        # 7. Return result
        # ==========================================

        return {
            "success": True,
            "job_id": job_id,
            "status": "ocr_completed",
            "ocr_text": ocr_text,
            "ocr_engine": "tesseract",
            "ocr_language": settings.ocr_language,
            "frames_count": frames_count,
            "avg_confidence": avg_confidence,
            "items": items,
            "ocr_json": str(ocr_path),
            "processed_at": processed_at,
        }

    def _run_ocr(self, files, timestamps) -> list:

        pytesseract.pytesseract.tesseract_cmd = (
            settings.tesseract_cmd
        )

        results = []

        for index, frame in enumerate(files, start=1):

            # Timestamp suy từ tên file theo đúng quy ước
            # trích xuất frame: (index - 1) * frame_interval_seconds.
            timestamp_seconds = timestamps[frame.name]

            try:
                with Image.open(frame) as image:
                    image = ImageOps.exif_transpose(image)
                    image = image.convert("RGB")

                    if settings.ocr_upscale > 1:
                        image = image.resize(
                            (
                                image.width * settings.ocr_upscale,
                                image.height * settings.ocr_upscale,
                            ),
                            Image.LANCZOS,
                        )

                    data = pytesseract.image_to_data(
                        image,
                        lang=settings.ocr_language,
                        config=f"--psm {settings.ocr_psm}",
                        output_type=pytesseract.Output.DICT,
                    )

            except Exception:
                logger.exception(
                    "Cannot OCR frame %s of job",
                    frame.name,
                )
                raise

            text, confidence = self._group_lines(data)

            results.append(
                {
                    "index": index,
                    "timestamp_seconds": timestamp_seconds,
                    "file_name": frame.name,
                    "text": text,
                    "confidence": confidence,
                }
            )

        return results

    def _group_lines(self, data) -> tuple:

        lines = {}

        tokens = len(data.get("text", []))

        for position in range(tokens):

            word = (data["text"][position] or "").strip()

            if not word:
                continue

            try:
                confidence = float(data["conf"][position])
            except (TypeError, ValueError):
                confidence = -1.0

            if confidence < settings.ocr_min_confidence:
                continue

            key = (
                data["block_num"][position],
                data["par_num"][position],
                data["line_num"][position],
            )

            lines.setdefault(key, []).append(
                (word, confidence)
            )

        texts = []
        confidences = []

        for key in sorted(lines):
            words = lines[key]

            texts.append(
                " ".join(word for word, _ in words)
            )

            confidences.extend(
                confidence for _, confidence in words
            )

        if not confidences:
            return "", 0.0

        return (
            "\n".join(texts),
            round(sum(confidences) / len(confidences), 2),
        )


ocr_service = OcrService()
