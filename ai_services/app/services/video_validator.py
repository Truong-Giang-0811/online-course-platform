from urllib.parse import urlparse
from fastapi import HTTPException, status
ALLOWED_VIDEO_EXTENSIONS={'.mp4','.mov','.webm','.m4v','.mkv'}
def validate_cloudinary_video_url(video_url: str, expected_host: str) -> str:
    parsed=urlparse(video_url)
    if parsed.scheme != 'https':
        raise HTTPException(status_code=422, detail='Video URL phải sử dụng HTTPS.')
    if parsed.hostname != expected_host:
        raise HTTPException(status_code=422, detail=f'Chỉ chấp nhận video từ {expected_host}.')
    parts=[p for p in parsed.path.split('/') if p]
    if len(parts)<4 or parts[1:3] != ['video','upload']:
        raise HTTPException(status_code=422, detail='URL không đúng định dạng Cloudinary video delivery.')
    name=parts[-1]
    ext='.'+name.rsplit('.',1)[-1].lower() if '.' in name else ''
    if ext not in ALLOWED_VIDEO_EXTENSIONS:
        raise HTTPException(status_code=422, detail='Định dạng video không được hỗ trợ.')
    return ext
