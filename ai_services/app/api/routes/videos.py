
import secrets
import logging

from fastapi import (
    APIRouter,
    Depends,
    Header,
    HTTPException,
    Response,
    status,
    BackgroundTasks,
)
from fastapi.responses import JSONResponse

from app.core.config import settings
from app.schemas.embeddings import (
    KnowledgeEmbeddings,
    KnowledgeIndexResult,
    KnowledgeSearchRequest,
    KnowledgeSearchResult,
)
from app.schemas.knowledge import KnowledgeResult
from app.schemas.learning_chat import LearningChatAnswer, LearningChatPreparing, LearningChatRequest
from app.schemas.moderation import ModerationResult

from app.schemas.video import (
    AudioExtractionResponse,
    VideoIngestRequest,
    VideoIngestResponse,
    VideoJobResponse,
    VideoMetadataResponse,
    TranscriptionResponse,
    FrameExtractionResponse,
    OcrResponse,
    VisionResult,
)

from app.services.video_ingestion_service import (
    video_ingestion_service,
)

from app.services.audio_extraction_service import (
    audio_extraction_service,
)

from app.services.video_metadata_extraction_service import (
    video_metadata_extraction_service,
)

from app.services.transcription_service import (
    transcription_service,
)

from app.services.frame_extraction_service import (
    frame_extraction_service,
)
from app.services.ocr_service import ocr_service
from app.services import embedding_service, extraction_pipeline, learning_chat_service, moderation_results


router = APIRouter(
    prefix="/videos",
    tags=["Videos"],
)


async def require_service_key(
    x_ai_service_key: str | None = Header(
        default=None,
        alias="X-AI-Service-Key",
    ),
) -> None:
    if not x_ai_service_key or not secrets.compare_digest(
        x_ai_service_key,
        settings.ai_service_api_key,
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="AI Service API key không hợp lệ.",
        )


@router.post("/jobs/{job_id}/extract", dependencies=[Depends(require_service_key)])
async def run_extraction(job_id: str):
    return await extraction_pipeline.extract(job_id)


@router.get("/jobs/{job_id}/extraction", dependencies=[Depends(require_service_key)])
async def get_extraction(job_id: str):
    return extraction_pipeline.get_result(job_id)


@router.post(
    "/jobs/{job_id}/knowledge",
    response_model=KnowledgeResult,
    summary="Tạo knowledge chunks từ kết quả trích xuất video",
    dependencies=[Depends(require_service_key)],
)
async def build_video_knowledge(job_id: str) -> KnowledgeResult:
    return await extraction_pipeline.build_knowledge(job_id)


@router.get(
    "/jobs/{job_id}/knowledge",
    response_model=KnowledgeResult,
    summary="Lấy knowledge chunks của video",
    dependencies=[Depends(require_service_key)],
)
async def get_video_knowledge(job_id: str) -> KnowledgeResult:
    return extraction_pipeline.get_knowledge(job_id)


@router.post(
    "/jobs/{job_id}/embeddings",
    response_model=KnowledgeEmbeddings,
    summary="Tạo embedding cho knowledge chunks bằng Gemini",
    dependencies=[Depends(require_service_key)],
)
async def embed_video_knowledge(job_id: str) -> KnowledgeEmbeddings:
    knowledge = extraction_pipeline.get_knowledge(job_id)
    return await embedding_service.embed_knowledge(knowledge)


@router.post(
    "/jobs/{job_id}/index",
    response_model=KnowledgeIndexResult,
    summary="Lập chỉ mục knowledge chunks trong ChromaDB",
    dependencies=[Depends(require_service_key)],
)
async def index_video_knowledge(job_id: str) -> KnowledgeIndexResult:
    return await extraction_pipeline.index_knowledge(job_id)


@router.post(
    "/jobs/{job_id}/search",
    response_model=KnowledgeSearchResult,
    summary="Tìm kiếm ngữ nghĩa trong video",
    dependencies=[Depends(require_service_key)],
)
async def search_video_knowledge(job_id: str, request: KnowledgeSearchRequest) -> KnowledgeSearchResult:
    return await extraction_pipeline.search_knowledge(job_id, request)


@router.post(
    "/jobs/{job_id}/chat",
    response_model=LearningChatAnswer,
    responses={202: {"model": LearningChatPreparing}},
    summary="Hỏi đáp theo nội dung video bài học",
    dependencies=[Depends(require_service_key)],
)
async def chat_about_video(
    job_id: str, request: LearningChatRequest, background_tasks: BackgroundTasks,
) -> LearningChatAnswer | Response:
    result = await learning_chat_service.answer_question(job_id, request, background_tasks)
    if isinstance(result, LearningChatPreparing):
        return JSONResponse(result.model_dump(mode="json"), status_code=202)
    return result


@router.post(
    "/jobs/{job_id}/moderation",
    response_model=ModerationResult,
    summary="Chạy kiểm duyệt nội dung video và lưu kết quả",
    dependencies=[Depends(require_service_key)],
)
async def moderate_video(job_id: str) -> ModerationResult:
    return await moderation_results.run_moderation(job_id)


@router.get(
    "/jobs/{job_id}/moderation",
    response_model=ModerationResult,
    summary="Đọc kết quả kiểm duyệt đã lưu của video",
    dependencies=[Depends(require_service_key)],
)
async def get_video_moderation(job_id: str) -> ModerationResult:
    return await moderation_results.get_moderation(job_id)


@router.post(
    "/jobs/{job_id}/moderation/start",
    status_code=status.HTTP_202_ACCEPTED,
    summary="Xếp hàng trích xuất và kiểm duyệt video",
    dependencies=[Depends(require_service_key)],
)
async def start_video_moderation(job_id: str, background_tasks: BackgroundTasks):
    jobs = video_ingestion_service.jobs
    job = video_ingestion_service.get_job(job_id)
    current_status = job["moderation_status"]
    if not job.get("file_path"):
        raise HTTPException(status_code=409, detail="Job chưa có video để kiểm duyệt.")
    if current_status in {"queued", "processing"}:
        return {"job_id": job_id, "status": current_status}

    if job["status"] == "extraction_completed":
        try:
            await moderation_results.get_moderation(job_id)
        except HTTPException as exc:
            if exc.status_code not in {404, 409}:
                raise
        else:
            return {"job_id": job_id, "status": "completed"}

    if jobs.queue_moderation(job_id, current_status):
        background_tasks.add_task(moderation_results.run_moderation_pipeline, job_id)
        return {"job_id": job_id, "status": "queued"}
    return {"job_id": job_id, "status": video_ingestion_service.get_job(job_id)["moderation_status"]}


@router.post(
    "/jobs/{job_id}/vision",
    response_model=VisionResult,
    summary="Phân tích khung hình bài giảng bằng Vision",
    dependencies=[Depends(require_service_key)],
)
async def analyze_video_vision(job_id: str) -> VisionResult:
    return await extraction_pipeline.analyze_vision(job_id)


async def _run_extraction_background(job_id: str):
    try:
        await extraction_pipeline.extract(job_id, reuse_completed=True)
    except Exception:
        logging.exception("Video extraction failed for job %s", job_id)


@router.post("/jobs/{job_id}/start", status_code=202, dependencies=[Depends(require_service_key)])
async def start_extraction(job_id: str, background_tasks: BackgroundTasks):
    job = video_ingestion_service.get_job(job_id)
    if not video_ingestion_service.jobs.queue_extraction(job_id):
        raise HTTPException(status_code=409, detail="Job is not ready for extraction.")
    background_tasks.add_task(_run_extraction_background, job_id)
    return {"job_id": job_id, "status": "extraction_queued"}


@router.post(
    "/ingest",
    response_model=VideoIngestResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Tiếp nhận video từ Cloudinary",
    dependencies=[Depends(require_service_key)],
)
async def ingest_video(
    payload: VideoIngestRequest,
) -> VideoIngestResponse:

    job = await video_ingestion_service.ingest(
        course_id=payload.course_id,
        lesson_id=payload.lesson_id,
        video_url=str(payload.video_url),
        public_id=payload.public_id,
    )

    return VideoIngestResponse(
        job_id=job["job_id"],
        course_id=job["course_id"],
        lesson_id=job["lesson_id"],
        status=job["status"],
        original_url=job["original_url"],
        file_name=job["file_name"],
        file_size_bytes=job["file_size_bytes"],
        content_type=job["content_type"],
    )


@router.get(
    "/jobs/{job_id}",
    response_model=VideoJobResponse,
    summary="Lấy trạng thái ingestion job",
    dependencies=[Depends(require_service_key)],
)
async def get_video_job(
    job_id: str,
) -> VideoJobResponse:

    return VideoJobResponse(
        **video_ingestion_service.get_job(job_id)
    )


@router.post(
    "/jobs/{job_id}/audio",
    response_model=AudioExtractionResponse,
    summary="Trích xuất âm thanh từ video đã ingestion",
    dependencies=[Depends(require_service_key)],
)
async def extract_video_audio(
    job_id: str,
) -> AudioExtractionResponse:

    result = await audio_extraction_service.extract(job_id)

    return AudioExtractionResponse(**result)


@router.post(
    "/jobs/{job_id}/metadata",
    response_model=VideoMetadataResponse,
    summary="Trích xuất thông số kỹ thuật từ video",
    dependencies=[Depends(require_service_key)],
)
async def extract_video_metadata(
    job_id: str,
) -> VideoMetadataResponse:

    result = video_metadata_extraction_service.extract_for_job(
        job_id
    )

    return VideoMetadataResponse(**result)

@router.post(
    "/jobs/{job_id}/frames",
    response_model=FrameExtractionResponse,
    summary="Trích xuất frame từ video đã ingestion",
    dependencies=[Depends(require_service_key)],
)
async def extract_video_frames(job_id: str) -> FrameExtractionResponse:
    result = await frame_extraction_service.extract(job_id)
    return FrameExtractionResponse(**result)


# ==========================================
# Phase 3.3 - Whisper Transcription
# ==========================================

@router.post(
    "/jobs/{job_id}/transcribe",
    response_model=TranscriptionResponse,
    summary="Chuyển đổi âm thanh thành văn bản bằng Whisper",
    dependencies=[Depends(require_service_key)],
)
async def transcribe_video(
    job_id: str,
) -> TranscriptionResponse:

    result = await transcription_service.transcribe(job_id)

    return TranscriptionResponse(**result)
@router.post(
    "/jobs/{job_id}/ocr",
    response_model=OcrResponse,
    summary="Nhận diện văn bản trong frame bằng OCR",
    dependencies=[Depends(require_service_key)],
)
async def recognize_video_text(job_id: str) -> OcrResponse:
    result = await ocr_service.recognize(job_id)
    return OcrResponse(**result)

