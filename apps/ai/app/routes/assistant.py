from typing import Any, Literal

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.config import get_settings
from app.services.assistant_graph import run_assistant_workflow

router = APIRouter(prefix="/ai/assistant", tags=["AI Assistant"])


class AssistantRunRequest(BaseModel):
  prompt: str = Field(min_length=2, max_length=1000)
  orderId: str | None = None


class AssistantRunResponse(BaseModel):
  provider: str
  threadId: str
  intent: str
  status: Literal["COMPLETED", "AWAITING_HUMAN_APPROVAL"]
  reply: str
  requiresHumanApproval: bool
  proposedAction: dict[str, Any] | None = None


class AssistantResumeRequest(BaseModel):
  threadId: str
  approved: bool
  reviewerId: str
  reviewNote: str | None = None


class AssistantResumeResponse(BaseModel):
  threadId: str
  decision: Literal["APPROVED", "REJECTED"]
  reviewerId: str
  message: str


@router.post("/run", response_model=AssistantRunResponse, summary="Execute LangGraph AI workflow")
def run_assistant(payload: AssistantRunRequest) -> AssistantRunResponse:
  settings = get_settings()
  result = run_assistant_workflow(prompt=payload.prompt, order_id=payload.orderId)
  return AssistantRunResponse(
    provider=settings.ai_provider,
    threadId=result["thread_id"],
    intent=result["intent"],
    status=result["status"],
    reply=result["reply"],
    requiresHumanApproval=result["requires_human_approval"],
    proposedAction=result["proposed_action"],
  )


@router.post(
  "/resume",
  response_model=AssistantResumeResponse,
  summary="Record human approval or rejection for a paused assistant thread",
)
def resume_assistant(payload: AssistantResumeRequest) -> AssistantResumeResponse:
  decision: Literal["APPROVED", "REJECTED"] = "APPROVED" if payload.approved else "REJECTED"
  return AssistantResumeResponse(
    threadId=payload.threadId,
    decision=decision,
    reviewerId=payload.reviewerId,
    message=f"Thread {payload.threadId} finalized as {decision} by {payload.reviewerId}.",
  )
