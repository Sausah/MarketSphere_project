from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_embeddings_are_deterministic_and_1536_dim() -> None:
  first = client.post("/ai/embeddings", json={"text": "Wireless Studio Headphones"})
  second = client.post("/ai/embeddings", json={"text": "Wireless Studio Headphones"})

  assert first.status_code == 200
  assert second.status_code == 200
  body_a = first.json()
  body_b = second.json()

  assert body_a["provider"] == "mock"
  assert body_a["dimension"] == 1536
  assert len(body_a["vector"]) == 1536
  assert body_a["vector"] == body_b["vector"]


def test_semantic_search_ranks_related_products_higher() -> None:
  response = client.post(
    "/ai/search/semantic",
    json={
      "query": "wireless audio listening",
      "topK": 2,
      "candidates": [
        {
          "productId": "prod_cookware",
          "title": "Cast Iron Skillet",
          "categoryName": "Kitchen",
          "description": "Heavy frying pan for stovetop cooking",
        },
        {
          "productId": "prod_audio",
          "title": "Studio Headphones",
          "categoryName": "Electronics",
          "description": "Over-ear wireless headphones with crisp sound",
        },
      ],
    },
  )

  assert response.status_code == 200
  results = response.json()["results"]
  assert len(results) == 2
  assert results[0]["productId"] == "prod_audio"
  assert results[0]["score"] > results[1]["score"]
