import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_router
from app.core.config import settings
from app.db.database import initialize_database

logger = logging.getLogger("codesentra")


@asynccontextmanager
async def lifespan(_: FastAPI):
    if settings.jwt_secret == "development-only-change-this-secret":
        logger.warning("JWT_SECRET is using the development placeholder. Set a strong random secret for non-local use.")
    initialize_database()
    settings.archive_dir.mkdir(parents=True, exist_ok=True)
    yield


app = FastAPI(title=settings.app_name, version=settings.app_version, lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)
app.include_router(api_router)
