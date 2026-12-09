from typing import Literal

from pydantic import BaseModel, Field


KnowledgeSourceKind = Literal["transcript", "ocr", "vision"]


class KnowledgeSource(BaseModel):
    kind: KnowledgeSourceKind
    start_seconds: float = Field(ge=0, allow_inf_nan=False)
    end_seconds: float = Field(ge=0, allow_inf_nan=False)
    text: str


class KnowledgeChunk(BaseModel):
    chunk_id: str
    job_id: str
    course_id: str
    lesson_id: str
    start_seconds: float
    end_seconds: float
    text: str
    sources: list[KnowledgeSource]


class KnowledgeResult(BaseModel):
    job_id: str
    course_id: str
    lesson_id: str
    source_sha256: str
    window_seconds: int
    max_chunk_chars: int
    vision_status: Literal["completed", "partial", "failed", "skipped"] | None
    chunk_count: int
    chunks: list[KnowledgeChunk]
