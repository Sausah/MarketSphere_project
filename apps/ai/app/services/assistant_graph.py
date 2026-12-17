from typing import Any, Literal, TypedDict
from uuid import uuid4

from langgraph.graph import END, START, StateGraph


class AssistantState(TypedDict):
  thread_id: str
  prompt: str
  order_id: str | None
  intent: str
  requires_human_approval: bool
  status: Literal["COMPLETED", "AWAITING_HUMAN_APPROVAL"]
  reply: str
  proposed_action: dict[str, Any] | None


def _detect_consequential_action(prompt: str) -> tuple[str, str] | None:
  lower = prompt.lower()
  if "refund" in lower:
    return ("consequential_refund", "REFUND_ORDER")
  if "cancel" in lower:
    return ("consequential_cancellation", "CANCEL_ORDER")
  if "stock" in lower or "inventory" in lower:
    return ("consequential_inventory", "ADJUST_INVENTORY")
  if "suspend" in lower or "payout" in lower:
    return ("consequential_governance", "ADMIN_GOVERNANCE_ACTION")
  return None


def classify_intent(state: AssistantState) -> dict[str, Any]:
  detected = _detect_consequential_action(state["prompt"])
  if detected is not None:
    intent, _ = detected
    return {"intent": intent, "requires_human_approval": True}
  return {"intent": "read_only_catalog_qa", "requires_human_approval": False}


def route_after_classification(
  state: AssistantState,
) -> Literal["propose_consequential_action", "generate_advisory_response"]:
  if state["requires_human_approval"]:
    return "propose_consequential_action"
  return "generate_advisory_response"


def generate_advisory_response(state: AssistantState) -> dict[str, Any]:
  return {
    "status": "COMPLETED",
    "requires_human_approval": False,
    "proposed_action": None,
    "reply": (
      "Advisory guidance (read-only): Browse verified sellers on /catalog, "
      "enable AI Semantic Search for intent matching, and review verified buyer ratings "
      "before checkout."
    ),
  }


def propose_consequential_action(state: AssistantState) -> dict[str, Any]:
  detected = _detect_consequential_action(state["prompt"])
  action_type = detected[1] if detected else "CONSEQUENTIAL_OPERATION"
  target_id = state.get("order_id")

  return {
    "status": "AWAITING_HUMAN_APPROVAL",
    "requires_human_approval": True,
    "proposed_action": {
      "actionType": action_type,
      "targetId": target_id,
      "rationale": f"AI agent classified prompt as consequential ({action_type}).",
      "riskLevel": "HIGH",
      "parameters": {"prompt": state["prompt"], "orderId": target_id},
    },
    "reply": (
      f"Proposed {action_type} requires explicit human approval before execution. "
      "An administrator must approve or reject this proposal."
    ),
  }


def build_assistant_graph():
  builder = StateGraph(AssistantState)
  builder.add_node("classify_intent", classify_intent)
  builder.add_node("generate_advisory_response", generate_advisory_response)
  builder.add_node("propose_consequential_action", propose_consequential_action)

  builder.add_edge(START, "classify_intent")
  builder.add_conditional_edges(
    "classify_intent",
    route_after_classification,
    {
      "propose_consequential_action": "propose_consequential_action",
      "generate_advisory_response": "generate_advisory_response",
    },
  )
  builder.add_edge("generate_advisory_response", END)
  builder.add_edge("propose_consequential_action", END)
  return builder.compile()


_COMPILED_GRAPH = build_assistant_graph()


def run_assistant_workflow(prompt: str, order_id: str | None = None) -> AssistantState:
  initial_state: AssistantState = {
    "thread_id": f"thr_{uuid4().hex[:12]}",
    "prompt": prompt,
    "order_id": order_id,
    "intent": "",
    "requires_human_approval": False,
    "status": "COMPLETED",
    "reply": "",
    "proposed_action": None,
  }
  return _COMPILED_GRAPH.invoke(initial_state)
