from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.logging_config import configure_logging
from app.routes.assistant import router as assistant_router
from app.routes.health import router as health_router
from app.routes.search import router as search_router

settings = get_settings()
logger = configure_logging(settings.log_level)


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    logger.info("Starting MarketSphere AI service (provider=%s)", settings.ai_provider)
    yield
    logger.info("Shutting down MarketSphere AI service")


def create_app() -> FastAPI:
    app = FastAPI(
        title="MarketSphere AI Service",
        version="0.1.0",
        description=(
            "FastAPI AI and semantic retrieval service for MarketSphere. "
            "Supports deterministic mock providers and human-in-the-loop approval gates."
        ),
        lifespan=lifespan,
    )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled error on %s %s", request.method, request.url.path)
        return JSONResponse(
            status_code=500,
            content={
                "error": {
                    "code": "INTERNAL_ERROR",
                    "message": "An unexpected internal error occurred",
                }
            },
        )

    app.include_router(health_router)
    app.include_router(search_router)
    app.include_router(assistant_router)
    return app


app = create_app()
