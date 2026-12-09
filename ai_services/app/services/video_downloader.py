import httpx
from fastapi import HTTPException
from app.core.config import settings
from app.services.video_validator import validate_cloudinary_video_url

class VideoDownloader:
    async def download(self, video_url: str, job_id: str) -> dict:
        ext=validate_cloudinary_video_url(video_url, settings.cloudinary_host)
        folder=settings.videos_dir; folder.mkdir(parents=True, exist_ok=True)
        target=folder/f'{job_id}{ext}'; partial=folder/f'{job_id}{ext}.part'
        total=0; content_type=''
        try:
            timeout=httpx.Timeout(settings.download_timeout_seconds)
            async with httpx.AsyncClient(timeout=timeout, follow_redirects=False, headers={'User-Agent':'OrbitLearn-AI-Service/0.2'}) as client:
                async with client.stream('GET',video_url) as response:
                    if response.is_redirect: raise HTTPException(status_code=422,detail='Cloudinary trả về redirect; URL không được chấp nhận.')
                    if response.status_code != 200: raise HTTPException(status_code=502,detail=f'Không tải được video từ Cloudinary (HTTP {response.status_code}).')
                    content_type=response.headers.get('content-type','').split(';')[0].lower()
                    if not content_type.startswith('video/'): raise HTTPException(status_code=415,detail=f'Nội dung tải về không phải video (Content-Type: {content_type or "unknown"}).')
                    length=response.headers.get('content-length')
                    if length and int(length)>settings.max_video_size_bytes: raise HTTPException(status_code=413,detail=f'Video vượt quá giới hạn {settings.max_video_size_mb} MB.')
                    with partial.open('wb') as out:
                        async for chunk in response.aiter_bytes(1024*1024):
                            total+=len(chunk)
                            if total>settings.max_video_size_bytes: raise HTTPException(status_code=413,detail=f'Video vượt quá giới hạn {settings.max_video_size_mb} MB.')
                            out.write(chunk)
            if total==0: raise HTTPException(status_code=422,detail='Video tải về rỗng.')
            partial.replace(target)
            return {'file_name':target.name,'file_path':str(target.resolve()),'file_size_bytes':total,'content_type':content_type}
        except Exception:
            partial.unlink(missing_ok=True); target.unlink(missing_ok=True); raise
video_downloader=VideoDownloader()
