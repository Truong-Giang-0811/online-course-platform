import uuid
from fastapi import HTTPException
from app.core.config import settings
from app.repositories.video_job_repository import VideoJobRepository
from app.services.video_downloader import video_downloader

class VideoIngestionService:
    def __init__(self): self.jobs=VideoJobRepository(settings.database_path)
    async def ingest(self, *, course_id, lesson_id, video_url, public_id=None):
        job_id=str(uuid.uuid4())
        self.jobs.create({'job_id':job_id,'course_id':course_id,'lesson_id':lesson_id,'status':'downloading','original_url':video_url,'public_id':public_id})
        try:
            result=await video_downloader.download(video_url,job_id)
            self.jobs.update(job_id,status='downloaded',**result)
            return self.get_job(job_id)
        except Exception as exc:
            self.jobs.update(job_id,status='failed',error_message=str(getattr(exc,'detail',str(exc)))[:1000])
            raise
    def get_job(self,job_id):
        job=self.jobs.get(job_id)
        if not job: raise HTTPException(status_code=404,detail='Không tìm thấy video ingestion job.')
        return job
video_ingestion_service=VideoIngestionService()
