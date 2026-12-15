from fastapi import APIRouter
from app.api.routes.health import router as health_router
from app.api.routes.resources import router as resources_router
from app.api.routes.videos import router as videos_router

api_router = APIRouter()
api_router.include_router(health_router)
api_router.include_router(videos_router)
api_router.include_router(resources_router)
