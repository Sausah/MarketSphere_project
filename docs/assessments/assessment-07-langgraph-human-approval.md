# Assessment 07: LangGraph AI Assistant & Human-in-the-Loop Approval Gate

## Overview

Assessment 07 implements a LangGraph `StateGraph` AI assistant workflow (`apps/ai`), persisted human-in-the-loop approval gates (`AiActionProposal` in PostgreSQL + Express API), graceful degradation when the AI service is offline, and an interactive Assistant & Approval Queue UI (`apps/web`).

## LangGraph Workflow (`apps/ai/app/services/assistant_graph.py`)

- `classify_intent`: Routes prompts between `read_only_catalog_qa` and consequential actions (`REFUND_ORDER`, `CANCEL_ORDER`, `ADJUST_INVENTORY`, `ADMIN_GOVERNANCE_ACTION`).
- `generate_advisory_response`: Completes non-consequential queries immediately (`status: "COMPLETED"`).
- `propose_consequential_action`: Halts execution and returns `requiresHumanApproval: true` (`status: "AWAITING_HUMAN_APPROVAL"`) with structured risk metadata.

## Human Approval & Graceful Degradation (`apps/api`)

1. **No Autonomous Mutations**: Consequential prompts never execute mutations automatically; they persist an `AiActionProposal` in `PENDING_APPROVAL` status.
2. **Admin Approval Gate**: `POST /api/v1/admin/assistant/proposals/:proposalId/decision` requires `ADMIN` role, runs inside `db.transaction(...)`, blocks duplicate decisions (`409 Conflict`), and notifies `/ai/assistant/resume`.
3. **Graceful Degradation**: If `apps/ai` is unreachable, `AssistantService` applies a deterministic fallback classifier that still enforces `PENDING_APPROVAL` for consequential requests (`degraded: true`).

## Endpoints

| Method | Path                                                     | Auth / Role                      | Purpose                                        |
| ------ | -------------------------------------------------------- | -------------------------------- | ---------------------------------------------- |
| `POST` | `/ai/assistant/run`                                      | Internal AI service              | Execute LangGraph `StateGraph`                 |
| `POST` | `/ai/assistant/resume`                                   | Internal AI service              | Finalize paused thread decision                |
| `POST` | `/api/v1/assistant/ask`                                  | Authenticated                    | Query assistant / queue consequential proposal |
| `GET`  | `/api/v1/assistant/proposals`                            | Authenticated (`ADMIN` sees all) | List queued AI action proposals                |
| `POST` | `/api/v1/admin/assistant/proposals/:proposalId/decision` | `ADMIN`                          | Approve or reject proposal                     |
