from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import AliasChoices, Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "OrbitLearn AI Service"
    app_version: str = "0.2.0"
    app_env: str = "development"
    api_v1_prefix: str = "/api/v1"

    cors_origins: str = (
        "http://localhost:5173,http://127.0.0.1:5173"
    )

    ai_service_api_key: str = "change-this-development-key"

    # Video ingestion
    storage_dir: Path = Path("storage")
    max_video_size_mb: int = 100
    download_timeout_seconds: int = 300
    cloudinary_host: str = "res.cloudinary.com"

    # FFmpeg / FFprobe
    ffmpeg_binary: str = "ffmpeg"
    ffprobe_binary: str = "ffprobe"
    ffprobe_timeout_seconds: int = 120

    # Audio extraction
    audio_sample_rate: int = 16000
    audio_channels: int = 1
    audio_extraction_timeout_seconds: int = 1800

    # Whisper transcription
    whisper_model: str = "small"
    whisper_device: str = "cpu"
    whisper_compute_type: str = "int8"
    whisper_language: str = "en"
    transcription_timeout_seconds: int = 3600

    # Frame extraction
    frame_interval_seconds: int = 5
    max_frames_per_job: int = 200
    frame_width: int = 640
    frame_quality: int = 3
    frame_extraction_timeout_seconds: int = 1800

    # OCR (Tesseract)
    ocr_enabled: bool = True
    tesseract_cmd: str = "tesseract"
    ocr_language: str = "vie+eng"
    ocr_psm: int = 3
    ocr_min_confidence: float = 50.0
    ocr_upscale: int = 2
    ocr_timeout_seconds: int = 1800

    # Vision
    vision_provider: Literal["openrouter", "gemini"] = "openrouter"
    openrouter_api_key: SecretStr | None = None
    openrouter_model: str = "particle-ai/particle-1:free"
    gemini_api_key: SecretStr | None = Field(
        default=None,
        validation_alias=AliasChoices("GEMINI_API_KEY", "GOOGLE_API_KEY"),
    )
    gemini_model: str = "gemini-3.1-flash-lite"
    vision_timeout_seconds: float = Field(default=45.0, gt=0)

    # Knowledge engineering
    knowledge_window_seconds: int = Field(default=15, gt=0)
    knowledge_max_chunk_chars: int = Field(default=1500, ge=100)

    # Moderation
    moderation_model: str = "gemini-3.1-flash-lite"
    moderation_timeout_seconds: float = Field(default=45.0, gt=0)

    # Learning assistant
    learning_chat_model: str = "gemini-3.1-flash-lite"
    learning_chat_timeout_seconds: float = Field(default=40.0, gt=0)
    learning_chat_max_cosine_distance: float = Field(default=0.65, ge=0, le=2)


    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    @property
    def cors_origin_list(self):
        return [
            x.strip()
            for x in self.cors_origins.split(",")
            if x.strip()
        ]

    @property
    def max_video_size_bytes(self):
        return self.max_video_size_mb * 1024 * 1024

    @property
    def videos_dir(self):
        return self.storage_dir / "videos"

    @property
    def database_path(self):
        return self.storage_dir / "jobs.sqlite3"

    @property
    def audios_dir(self):
        return self.storage_dir / "audios"

    @property
    def transcripts_dir(self):
        return self.storage_dir / "transcripts"

    @property
    def frames_dir(self):
        return self.storage_dir / "frames"
    
    @property
    def ocr_dir(self):
        return self.storage_dir / "ocr"



@lru_cache
def get_settings():
    return Settings()


settings = get_settings()
