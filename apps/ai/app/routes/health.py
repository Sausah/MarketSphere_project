import time
from datetime import UTC, datetime

from fastapi import APIRouter
from pydantic import BaseModel

from app.config import get_settings

router = APIRouter(tags=["System"])
_START_TIME = time.monotonic()


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str
    environment: str
    timestamp: str
    uptimeSeconds: float


class ReadinessResponse(HealthResponse):
    provider: str
    humanApprovalRequired: bool
    checks: dict[str, dict[str, str]]


@router.get("/health", response_model=HealthResponse, summary="Liveness probe")
def health() -> HealthResponse:
    settings = get_settings()
    return HealthResponse(
        status="ok",
        service="marketsphere-ai",
        version="0.1.0",
        environment=settings.app_env,
        timestamp=datetime.now(UTC).isoformat(),
        uptimeSeconds=round(time.monotonic() - _START_TIME, 3),
    )


@router.get("/ready", response_model=ReadinessResponse, summary="Readiness probe")
def ready() -> ReadinessResponse:
    settings = get_settings()
    return ReadinessResponse(
        status="ok",
        service="marketsphere-ai",
        version="0.1.0",
        environment=settings.app_env,
        timestamp=datetime.now(UTC).isoformat(),
        uptimeSeconds=round(time.monotonic() - _START_TIME, 3),
        provider=settings.ai_provider,
        humanApprovalRequired=settings.ai_require_human_approval,
        checks={
            "provider": {
                "status": "up",
                "mode": settings.ai_provider,
            }
        },
    )
