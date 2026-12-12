
from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, StringConstraints


class VideoIngestRequest(BaseModel):
    course_id: str = Field(min_length=1, max_length=128)
    lesson_id: str = Field(min_length=1, max_length=128)
    video_url: HttpUrl
    public_id: str | None = Field(default=None, max_length=512)


class VideoIngestResponse(BaseModel):
    success: bool = True
    job_id: str
    course_id: str
    lesson_id: str
    status: Literal["downloaded"]
    original_url: str
    file_name: str
    file_size_bytes: int
    content_type: str


class VideoJobResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    job_id: str
    course_id: str
    lesson_id: str
    status: str
    original_url: str
    file_name: str | None = None
    file_size_bytes: int | None = None
    content_type: str | None = None
    error_message: str | None = None
    moderation_status: Literal["queued", "processing", "completed", "failed"] | None = None
    moderation_error: str | None = None
    metadata_json: str | None = None
    metadata_extracted_at: datetime | None = None
    created_at: datetime
    updated_at: datetime


class AudioExtractionResponse(BaseModel):
    success: bool = True
    job_id: str
    status: Literal["audio_extracted"]
    audio_file_name: str
    audio_file_path: str
    audio_file_size_bytes: int
    audio_format: str
    audio_codec: str
    audio_sample_rate: int
    audio_channels: int
    audio_extracted_at: datetime


class VideoMetadata(BaseModel):
    duration_seconds: float | None = None
    width: int | None = None
    height: int | None = None
    fps: float | None = None
    video_codec: str | None = None
    audio_codec: str | None = None
    format_name: str | None = None
    file_size_bytes: int | None = None


class VideoMetadataResponse(BaseModel):
    success: bool = True
    job_id: str
    status: Literal["metadata_extracted"]
    metadata: VideoMetadata


# ==========================================
# Phase 3.3 - Transcription
# ==========================================

class TranscriptSegment(BaseModel):
    start: float
    end: float
    text: str


class TranscriptionResponse(BaseModel):
    success: bool = True
    job_id: str
    status: Literal["transcribed"]

    transcript_text: str
    transcript_model: str
    transcript_language: str

    segments: list[TranscriptSegment]

    transcribed_at: datetime

class FrameInfo(BaseModel):
    index: int
    timestamp_seconds: float
    file_name: str
    file_path: str
    width: int | None = None
    height: int | None = None


class FrameExtractionResponse(BaseModel):
    success: bool = True

    job_id: str
    status: Literal["frames_extracted"]

    frames_dir: str
    frames_count: int

    frames: list[FrameInfo]

    frames_extracted_at: datetime

class OcrFrameItem(BaseModel):
    index: int
    timestamp_seconds: float
    file_name: str
    text: str
    confidence: float | None = None


class OcrResponse(BaseModel):
    success: bool = True
    job_id: str
    status: Literal["ocr_completed"]
    ocr_text: str
    ocr_engine: str
    ocr_language: str
    frames_count: int
    avg_confidence: float | None = None
    items: list[OcrFrameItem]
    ocr_json: str
    processed_at: datetime


class VisionDescription(BaseModel):
    description: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]


class VisionFrameItem(VisionDescription):
    index: int
    timestamp_seconds: float
    file_name: str
    model: str | None = None


class VisionResult(BaseModel):
    model: str
    status: Literal["completed", "partial", "failed", "skipped"]
    frames_count: int
    items: list[VisionFrameItem]
    error: str | None = None
