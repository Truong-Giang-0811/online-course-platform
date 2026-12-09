import json
import shutil
import subprocess
from fractions import Fraction
from pathlib import Path
from typing import Any

from fastapi import HTTPException

from app.core.config import settings


class VideoMetadataService:
    """Extract technical media metadata from a locally stored video using FFprobe."""

    def __init__(self, ffprobe_binary: str | None = None, timeout_seconds: int | None = None):
        self.ffprobe_binary = ffprobe_binary or settings.ffprobe_binary
        self.timeout_seconds = timeout_seconds or settings.ffprobe_timeout_seconds

    @staticmethod
    def _parse_frame_rate(value: str | None) -> float | None:
        if not value or value in {"0/0", "N/A"}:
            return None
        try:
            rate = float(Fraction(value))
            return round(rate, 3) if rate > 0 else None
        except (ValueError, ZeroDivisionError):
            return None

    @staticmethod
    def _parse_number(value: Any) -> float | None:
        if value in (None, "", "N/A"):
            return None
        try:
            number = float(value)
            return round(number, 3) if number >= 0 else None
        except (TypeError, ValueError):
            return None

    def extract(self, file_path: str | Path) -> dict[str, Any]:
        path = Path(file_path)
        if not path.is_file():
            raise HTTPException(status_code=409, detail="Không tìm thấy file video đã tải về. Hãy kiểm tra lại ingestion job.")

        executable = shutil.which(self.ffprobe_binary)
        if executable is None:
            raise HTTPException(status_code=503, detail="Không tìm thấy FFprobe. Hãy cài FFmpeg và kiểm tra biến môi trường PATH.")

        command = [
            executable,
            "-v", "error",
            "-show_format",
            "-show_streams",
            "-of", "json",
            str(path.resolve()),
        ]

        try:
            completed = subprocess.run(
                command,
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=self.timeout_seconds,
                check=False,
            )
        except subprocess.TimeoutExpired as exc:
            raise HTTPException(status_code=504, detail="FFprobe xử lý video quá thời gian cho phép.") from exc
        except OSError as exc:
            raise HTTPException(status_code=503, detail=f"Không thể khởi chạy FFprobe: {exc}") from exc

        if completed.returncode != 0:
            detail = completed.stderr.strip() or "FFprobe không thể phân tích file video."
            raise HTTPException(status_code=422, detail=detail[:1000])

        try:
            probe_data = json.loads(completed.stdout)
        except json.JSONDecodeError as exc:
            raise HTTPException(status_code=502, detail="FFprobe trả về dữ liệu JSON không hợp lệ.") from exc

        streams = probe_data.get("streams") or []
        video_stream = next((item for item in streams if item.get("codec_type") == "video"), None)
        audio_stream = next((item for item in streams if item.get("codec_type") == "audio"), None)
        if video_stream is None:
            raise HTTPException(status_code=422, detail="File không chứa luồng video hợp lệ.")

        format_data = probe_data.get("format") or {}
        duration = self._parse_number(format_data.get("duration"))
        if duration is None:
            duration = self._parse_number(video_stream.get("duration"))

        frame_rate = self._parse_frame_rate(video_stream.get("avg_frame_rate"))
        if frame_rate is None:
            frame_rate = self._parse_frame_rate(video_stream.get("r_frame_rate"))

        return {
            "duration_seconds": duration,
            "width": video_stream.get("width"),
            "height": video_stream.get("height"),
            "fps": frame_rate,
            "video_codec": video_stream.get("codec_name"),
            "audio_codec": audio_stream.get("codec_name") if audio_stream else None,
            "format_name": format_data.get("format_name"),
            "file_size_bytes": path.stat().st_size,
        }


video_metadata_service = VideoMetadataService()
