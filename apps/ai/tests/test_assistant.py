from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_read_only_query_completes_without_human_approval() -> None:
  response = client.post(
    "/ai/assistant/run",
    json={"prompt": "What headphones do you recommend for studio mixing?"},
  )
  assert response.status_code == 200
  body = response.json()
  assert body["status"] == "COMPLETED"
  assert body["requiresHumanApproval"] is False
  assert body["proposedAction"] is None


def test_consequential_refund_pauses_for_human_approval() -> None:
  response = client.post(
    "/ai/assistant/run",
    json={"prompt": "Please issue a full refund for order ord_123", "orderId": "ord_123"},
  )
  assert response.status_code == 200
  body = response.json()
  assert body["status"] == "AWAITING_HUMAN_APPROVAL"
  assert body["requiresHumanApproval"] is True
  assert body["proposedAction"]["actionType"] == "REFUND_ORDER"
  assert body["proposedAction"]["targetId"] == "ord_123"
  assert body["proposedAction"]["riskLevel"] == "HIGH"

  resume = client.post(
    "/ai/assistant/resume",
    json={
      "threadId": body["threadId"],
      "approved": True,
      "reviewerId": "adm_1",
      "reviewNote": "Verified damaged shipment",
    },
  )
  assert resume.status_code == 200
  assert resume.json()["decision"] == "APPROVED"
