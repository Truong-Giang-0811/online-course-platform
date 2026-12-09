import asyncio
from datetime import datetime, timezone
from pathlib import Path

from fastapi import HTTPException

from app.agents.moderation_graph import moderation_graph
from app.core.config import settings
from app.schemas.moderation import ModerationResult
from app.services import extraction_pipeline


def _result_path(job_id: str) -> Path:
    return settings.storage_dir / "moderation" / f"{job_id}.json"


async def run_moderation(job_id: str) -> ModerationResult:
    async with extraction_pipeline.job_lock(job_id):
        state = await moderation_graph.ainvoke({"job_id": job_id})
        result = ModerationResult(
            **state["decision"].model_dump(),
            model=settings.moderation_model,
            knowledge_sha256=extraction_pipeline.knowledge_revision(state["knowledge"]),
            moderated_at=datetime.now(timezone.utc),
        )
        extraction_pipeline.save_result(_result_path(job_id), result.model_dump(mode="json"))
        return result


async def get_moderation(job_id: str) -> ModerationResult:
    async with extraction_pipeline.job_lock(job_id):
        knowledge = await asyncio.to_thread(extraction_pipeline.get_knowledge, job_id)
        try:
            result = ModerationResult.model_validate_json(_result_path(job_id).read_text(encoding="utf-8"))
        except FileNotFoundError as exc:
            raise HTTPException(status_code=404, detail="Job chưa có kết quả kiểm duyệt.") from exc
        except ValueError as exc:
            raise HTTPException(status_code=409, detail="Kết quả kiểm duyệt đã lưu không hợp lệ. Hãy chạy kiểm duyệt lại.") from exc

        if result.job_id != job_id or result.knowledge_sha256 != extraction_pipeline.knowledge_revision(knowledge):
            raise HTTPException(status_code=409, detail="Dữ liệu bài giảng đã thay đổi. Hãy chạy kiểm duyệt lại.")
        return result
