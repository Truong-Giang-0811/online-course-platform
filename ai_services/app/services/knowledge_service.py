import hashlib
import json
import textwrap
import unicodedata
from collections.abc import Iterable, Iterator
from itertools import groupby

from pydantic import BaseModel

from app.core.config import settings
from app.schemas.knowledge import KnowledgeChunk, KnowledgeResult, KnowledgeSource
from app.schemas.video import OcrFrameItem, TranscriptSegment, VisionResult


SOURCE_LABELS = {
    "transcript": "Lời giảng",
    "ocr": "Chữ trên màn hình",
    "vision": "Mô tả hình ảnh",
}


class _Transcript(BaseModel):
    segments: list[TranscriptSegment]


class _Ocr(BaseModel):
    items: list[OcrFrameItem]


class _Extraction(BaseModel):
    job_id: str
    course_id: str
    lesson_id: str
    transcript: _Transcript
    ocr: _Ocr
    vision: VisionResult | None = None


def source_fingerprint(extraction: dict) -> str:
    serialized = json.dumps(extraction, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(serialized.encode("utf-8")).hexdigest()


def build(extraction: dict) -> KnowledgeResult:
    data = _Extraction.model_validate(extraction)
    window_seconds = settings.knowledge_window_seconds
    max_chunk_chars = settings.knowledge_max_chunk_chars
    grouped_sources = groupby(
        _extract_sources(data),
        key=lambda source: int(source.start_seconds // window_seconds),
    )
    chunks = []
    for _, window in grouped_sources:
        for sources in _split_window(window, max_chunk_chars):
            chunks.append(KnowledgeChunk(
                chunk_id=f"{data.job_id}:{len(chunks) + 1:04d}",
                job_id=data.job_id,
                course_id=data.course_id,
                lesson_id=data.lesson_id,
                start_seconds=sources[0].start_seconds,
                end_seconds=max(source.end_seconds for source in sources),
                text=_render_text(sources),
                sources=sources,
            ))

    return KnowledgeResult(
        job_id=data.job_id,
        course_id=data.course_id,
        lesson_id=data.lesson_id,
        source_sha256=source_fingerprint(extraction),
        window_seconds=window_seconds,
        max_chunk_chars=max_chunk_chars,
        vision_status=data.vision.status if data.vision else None,
        chunk_count=len(chunks),
        chunks=chunks,
    )


def _extract_sources(data: _Extraction) -> list[KnowledgeSource]:
    sources = []
    for segment in data.transcript.segments:
        if segment.end < segment.start:
            raise ValueError("Transcript segment ends before it starts")
        sources.append(KnowledgeSource(
            kind="transcript", start_seconds=segment.start, end_seconds=segment.end,
            text=_normalize(segment.text),
        ))
    for item in data.ocr.items:
        sources.append(KnowledgeSource(
            kind="ocr", start_seconds=item.timestamp_seconds, end_seconds=item.timestamp_seconds,
            text=_normalize(item.text),
        ))
    if data.vision:
        for item in data.vision.items:
            sources.append(KnowledgeSource(
                kind="vision", start_seconds=item.timestamp_seconds, end_seconds=item.timestamp_seconds,
                text=_normalize(item.description),
            ))
    return sorted(
        (source for source in sources if source.text),
        key=lambda source: source.start_seconds,
    )


def _normalize(text: str) -> str:
    lines = unicodedata.normalize("NFC", text).splitlines()
    return "\n".join(line.rstrip() for line in lines if line.strip())


def _split_window(window: Iterable[KnowledgeSource], max_chars: int) -> Iterator[list[KnowledgeSource]]:
    seen_ocr_lines = set()
    pending = []
    for source in window:
        text = source.text
        if source.kind == "ocr":
            unique_lines = []
            for line in text.splitlines():
                normalized_line = " ".join(line.split())
                if normalized_line not in seen_ocr_lines:
                    seen_ocr_lines.add(normalized_line)
                    unique_lines.append(line)
            text = "\n".join(unique_lines)
        if not text:
            continue

        max_source_chars = max_chars - len(SOURCE_LABELS[source.kind]) - 1
        fragments = [text]
        if len(text) > max_source_chars:
            fragments = [
                fragment
                for line in text.splitlines()
                for fragment in textwrap.wrap(line, width=max_source_chars, break_on_hyphens=False)
            ]

        for fragment in fragments:
            part = source.model_copy(update={"text": fragment})
            if pending and len(_render_text([*pending, part])) > max_chars:
                yield pending
                pending = []
            pending.append(part)
    if pending:
        yield pending


def _render_text(sources: list[KnowledgeSource]) -> str:
    sections = {kind: [] for kind in SOURCE_LABELS}
    for source in sources:
        sections[source.kind].append(source.text)
    return "\n\n".join(
        "\n".join([SOURCE_LABELS[kind], *texts])
        for kind, texts in sections.items() if texts
    )
