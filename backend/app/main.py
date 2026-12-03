from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.firebase_client import init_firebase
from app.routers import admin, appointments, auth, patients, prescriptions


def create_app(*, init_firebase_on_startup: bool = True) -> FastAPI:
    settings = get_settings()

    @asynccontextmanager
    async def _lifespan(app_instance: FastAPI):
        if init_firebase_on_startup:
            init_firebase()
        yield

    app = FastAPI(
        title=settings.app_name,
        version="1.0.0",
        description="Healthcare Role-Based Access Control (RBAC) API powered by Firebase Auth, Cloud Firestore & Firebase Admin SDK.",
        lifespan=_lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(auth.router)
    app.include_router(admin.router)
    app.include_router(patients.router)
    app.include_router(prescriptions.router)
    app.include_router(appointments.router)

    @app.get("/api/health", tags=["Health"])
    def healthcheck():
        return {
            "status": "ok",
            "service": settings.app_name,
            "firebaseEmulatorMode": settings.firebase_use_emulator,
            "projectId": settings.firebase_project_id,
        }

    return app


app = create_app()
