import asyncio
import json
from hashlib import sha256
from pathlib import Path
from tempfile import NamedTemporaryFile
from weakref import WeakValueDictionary

from fastapi import HTTPException
from pydantic import TypeAdapter, ValidationError

from app.schemas.embeddings import KnowledgeIndexResult, KnowledgeSearchRequest, KnowledgeSearchResult
from app.schemas.knowledge import KnowledgeResult
from app.schemas.video import FrameInfo, VisionResult
from app.services import embedding_service, knowledge_service, vector_store, vision_service
from app.services.video_ingestion_service import video_ingestion_service
from app.services.video_metadata_extraction_service import video_metadata_extraction_service
from app.services.audio_extraction_service import audio_extraction_service
from app.services.frame_extraction_service import frame_extraction_service
from app.services.transcription_service import transcription_service
from app.services.ocr_service import ocr_service


_frames_schema = TypeAdapter(list[FrameInfo])
_job_locks: WeakValueDictionary[str, asyncio.Lock] = WeakValueDictionary()


def job_lock(job_id: str) -> asyncio.Lock:
    lock = _job_locks.get(job_id)
    if lock is None:
        lock = asyncio.Lock()
        _job_locks[job_id] = lock
    return lock


async def extract(job_id: str, *, reuse_completed: bool = False) -> dict:
    async with job_lock(job_id):
        if reuse_completed:
            job = video_ingestion_service.get_job(job_id)
            if job["status"] == "extraction_completed" and _result_path(job).is_file():
                return get_result(job_id)
        return await _extract(job_id)


async def _extract(job_id: str) -> dict:
    jobs = video_ingestion_service.jobs
    job = video_ingestion_service.get_job(job_id)
    step = "metadata"
    try:
        metadata = await asyncio.to_thread(video_metadata_extraction_service.extract_for_job, job_id)
        step = "audio"
        await audio_extraction_service.extract(job_id)
        step = "transcription"
        transcript = await transcription_service.transcribe(job_id)
        step = "frames"
        frames = await frame_extraction_service.extract(job_id)
        step = "ocr"
        ocr = await ocr_service.recognize(job_id)
        result = {
            "job_id": job_id,
            "course_id": job["course_id"],
            "lesson_id": job["lesson_id"],
            "metadata": metadata["metadata"],
            "transcript": transcript,
            "frames": frames["frames"],
            "ocr": ocr,
        }
        target = _result_path(job)
        save_result(target, result)
        step = "vision"
        await _add_vision(target, result)
        jobs.update(job_id, status="extraction_completed", error_message=None)
        return result
    except Exception as exc:
        jobs.update(job_id, status="extraction_failed", error_message=f"{step}: {getattr(exc, 'detail', str(exc))}"[:1000])
        raise


def get_result(job_id: str) -> dict:
    return _read_result(_completed_result_path(job_id))


def _completed_result_path(job_id: str) -> Path:
    job = video_ingestion_service.get_job(job_id)
    if job["status"] != "extraction_completed" or not job.get("file_path"):
        raise HTTPException(status_code=409, detail="Extraction is not completed.")
    return _result_path(job)


async def build_knowledge(job_id: str) -> KnowledgeResult:
    async with job_lock(job_id):
        source = _completed_result_path(job_id)
        try:
            extraction = _read_result(source)
            knowledge = knowledge_service.build(extraction)
            if knowledge.job_id != job_id:
                raise ValueError("Extraction job ID does not match the requested job")
        except ValueError as exc:
            raise HTTPException(status_code=409, detail="Dữ liệu trích xuất không hợp lệ để tạo knowledge chunks.") from exc

        save_result(_knowledge_path(source), knowledge.model_dump(mode="json"))
        return knowledge


def get_knowledge(job_id: str) -> KnowledgeResult:
    source = _completed_result_path(job_id)
    target = _knowledge_path(source)
    if not target.is_file():
        raise HTTPException(status_code=404, detail="Job chưa có knowledge chunks.")
    try:
        knowledge = KnowledgeResult.model_validate(_read_result(target))
        if knowledge.job_id != job_id or knowledge.source_sha256 != knowledge_service.source_fingerprint(_read_result(source)):
            raise ValueError("Knowledge chunks do not match the current extraction")
    except ValueError as exc:
        raise HTTPException(status_code=409, detail="Cần tạo lại knowledge chunks từ dữ liệu trích xuất hiện tại.") from exc
    return knowledge


def knowledge_revision(knowledge: KnowledgeResult) -> str:
    return sha256(knowledge.model_dump_json().encode("utf-8")).hexdigest()


async def index_knowledge(job_id: str) -> KnowledgeIndexResult:
    async with job_lock(job_id):
        knowledge = get_knowledge(job_id)
        revision = knowledge_revision(knowledge)
        if not await asyncio.to_thread(vector_store.is_indexed, knowledge, revision):
            embeddings = await embedding_service.embed_knowledge(knowledge)
            await asyncio.to_thread(vector_store.upsert, knowledge, revision, embeddings)
        await asyncio.to_thread(vector_store.remove_previous, job_id, revision)

    return KnowledgeIndexResult(
        job_id=job_id,
        model=embedding_service.MODEL,
        dimensions=embedding_service.DIMENSIONS,
        chunk_count=len(knowledge.chunks),
    )


async def search_knowledge(job_id: str, request: KnowledgeSearchRequest) -> KnowledgeSearchResult:
    async with job_lock(job_id):
        knowledge = get_knowledge(job_id)
        if not knowledge.chunks:
            return KnowledgeSearchResult(job_id=job_id, matches=[])

        revision = knowledge_revision(knowledge)
        if not await asyncio.to_thread(vector_store.is_indexed, knowledge, revision):
            raise HTTPException(status_code=409, detail="Cần lập chỉ mục các knowledge chunks hiện tại trước khi tìm kiếm.")

        return await search_index(knowledge, revision, request)


async def search_index(
    knowledge: KnowledgeResult, revision: str, request: KnowledgeSearchRequest,
) -> KnowledgeSearchResult:
    vector = await embedding_service.embed_query(request.query)
    matches = await asyncio.to_thread(
        vector_store.search, knowledge.job_id, revision, vector, min(request.top_k, len(knowledge.chunks)),
    )
    return KnowledgeSearchResult(job_id=knowledge.job_id, matches=matches)


def _knowledge_path(extraction_path: Path) -> Path:
    return extraction_path.parent.parent / "knowledge" / extraction_path.name


async def analyze_vision(job_id: str) -> VisionResult:
    async with job_lock(job_id):
        job = video_ingestion_service.get_job(job_id)
        if not job.get("file_path"):
            raise HTTPException(status_code=409, detail="Video job chưa có dữ liệu trích xuất.")
        target = _result_path(job)
        return await _add_vision(target, _read_result(target))


async def _add_vision(target: Path, result: dict) -> VisionResult:
    try:
        frames = _frames_schema.validate_python(result.get("frames"))
        if not frames:
            raise ValueError("Empty frame list")
    except ValueError as exc:
        raise HTTPException(status_code=409, detail="Kết quả trích xuất chưa có danh sách khung hình hợp lệ.") from exc

    previous = None
    if "vision" in result:
        try:
            previous = VisionResult.model_validate(result["vision"])
        except ValidationError:
            pass

    analysis = await vision_service.analyze(frames, previous)
    vision = analysis.model_dump(mode="json")
    if vision != result.get("vision"):
        result["vision"] = vision
        save_result(target, result)
    return analysis


def _result_path(job: dict) -> Path:
    storage = Path(job["file_path"]).parent.parent
    return storage / "extractions" / f"{job['job_id']}.json"


def _read_result(target: Path) -> dict:
    if not target.is_file():
        raise HTTPException(status_code=404, detail="Extraction result not found.")
    return json.loads(target.read_text(encoding="utf-8"))


def save_result(target: Path, result: dict) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with NamedTemporaryFile(mode="w", encoding="utf-8", dir=target.parent, suffix=".part", delete=False) as file:
            temporary = Path(file.name)
            json.dump(result, file, ensure_ascii=False, indent=2)
        temporary.replace(target)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)
