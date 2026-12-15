from fastapi import APIRouter, Depends, HTTPException, Request

from app.api.routes.videos import require_service_key
from app.services.resource_moderation_service import (
    ResourceFileType,
    ResourceModerationResult,
    moderate_resource,
)


router = APIRouter(prefix="/resources", tags=["Resources"])
MAX_RESOURCE_BYTES = 10 * 1024 * 1024


@router.post("/moderation", dependencies=[Depends(require_service_key)])
async def review_resource(request: Request, file_type: ResourceFileType) -> ResourceModerationResult:
    content_type = request.headers.get("content-type", "").partition(";")[0].strip().lower()
    content_encoding = request.headers.get("content-encoding", "identity").strip().lower()
    if content_type != "application/octet-stream" or content_encoding != "identity":
        raise HTTPException(status_code=415, detail="Cần gửi dữ liệu tài liệu ở dạng application/octet-stream.")

    content = bytearray()
    async for chunk in request.stream():
        if len(content) + len(chunk) > MAX_RESOURCE_BYTES:
            raise HTTPException(status_code=413, detail="Tài liệu vượt quá 10 MiB.")
        content.extend(chunk)

    if not content:
        raise HTTPException(status_code=400, detail="Tài liệu không có dữ liệu.")

    return await moderate_resource(file_type, content)
