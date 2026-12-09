import json
from datetime import datetime, timezone
from pathlib import Path
from fastapi import HTTPException

from app.core.config import settings
from app.repositories.video_job_repository import VideoJobRepository
from app.services.video_metadata_service import video_metadata_service


class VideoMetadataExtractionService:
    def __init__(self):
        self.jobs = VideoJobRepository(settings.database_path)

    def extract_for_job(self, job_id: str) -> dict:
        job = self.jobs.get(job_id)
        if not job:
            raise HTTPException(status_code=404, detail='Không tìm thấy video ingestion job.')
        source = Path(job.get('file_path') or '')
        if not job.get('file_path') or not source.is_file():
            raise HTTPException(status_code=409, detail='File video không tồn tại hoặc chưa được tải về. Hãy hoàn tất Phase 2 trước.')

        metadata = video_metadata_service.extract(source)
        extracted_at = datetime.now(timezone.utc).isoformat()
        self.jobs.update(
            job_id,
            status='metadata_extracted',
            metadata_json=json.dumps(metadata, ensure_ascii=False),
            metadata_extracted_at=extracted_at,
            error_message=None,
        )
        return {'job_id': job_id, 'status': 'metadata_extracted', 'metadata': metadata}


video_metadata_extraction_service = VideoMetadataExtractionService()
