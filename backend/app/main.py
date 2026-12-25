from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.routers import gesture, health, rooms, translate, tts, ws
from app.services.mediapipe_detector import hand_detector_service


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Warm up MediaPipe HandLandmarker at startup so the first webcam frame has zero cold-start delay.
    hand_detector_service.ensure_initialized()
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.APP_NAME,
        description=(
            "SignBridge AI-Powered Sign Language Communication & WebRTC Video Calling Backend"
        ),
        version="1.0.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(
            dict.fromkeys(
                [
                    *(settings.CORS_ORIGINS or []),
                    "https://sign-bridge-ivory.vercel.app",
                ]
            )
        ),
        allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$|^https://[a-zA-Z0-9.-]+\.vercel\.app$",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(health.router)
    app.include_router(gesture.router)
    app.include_router(translate.router)
    app.include_router(tts.router)
    app.include_router(rooms.router)
    app.include_router(ws.router)

    @app.get("/")
    def root():
        return {
            "service": settings.APP_NAME,
            "status": "running",
            "docs": "/docs",
            "health": "/api/health",
        }

    return app


app = create_app()
