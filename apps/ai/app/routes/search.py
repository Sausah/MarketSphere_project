from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.config import get_settings
from app.services.embeddings import DeterministicMockEmbeddingProvider, cosine_similarity

router = APIRouter(prefix="/ai", tags=["AI Search"])


class EmbedRequest(BaseModel):
  text: str = Field(min_length=1, max_length=4000)


class EmbedResponse(BaseModel):
  provider: str
  model: str
  dimension: int
  vector: list[float]


class SearchCandidate(BaseModel):
  productId: str
  title: str
  description: str | None = None
  categoryName: str = ""


class SemanticSearchRequest(BaseModel):
  query: str = Field(min_length=1, max_length=200)
  candidates: list[SearchCandidate] = Field(default_factory=list)
  topK: int = Field(default=10, ge=1, le=50)


class SemanticRankedMatch(BaseModel):
  productId: str
  score: float


class SemanticSearchResponse(BaseModel):
  provider: str
  model: str
  results: list[SemanticRankedMatch]


def _get_provider() -> DeterministicMockEmbeddingProvider:
  settings = get_settings()
  return DeterministicMockEmbeddingProvider(dimension=settings.embedding_dimension)


@router.post(
  "/embeddings",
  response_model=EmbedResponse,
  summary="Generate deterministic text embedding",
)
def generate_embedding(payload: EmbedRequest) -> EmbedResponse:
  settings = get_settings()
  provider = _get_provider()
  vector = provider.embed_text(payload.text)
  return EmbedResponse(
    provider=settings.ai_provider,
    model=provider.model_name,
    dimension=provider.dimension,
    vector=vector,
  )


@router.post(
  "/search/semantic",
  response_model=SemanticSearchResponse,
  summary="Rank catalog candidates by embedding cosine similarity",
)
def semantic_rank(payload: SemanticSearchRequest) -> SemanticSearchResponse:
  settings = get_settings()
  provider = _get_provider()
  query_vec = provider.embed_text(payload.query)

  scored: list[SemanticRankedMatch] = []
  for item in payload.candidates:
    doc_text = f"{item.title} {item.categoryName} {item.description or ''}".strip()
    doc_vec = provider.embed_text(doc_text)
    score = cosine_similarity(query_vec, doc_vec)
    scored.append(SemanticRankedMatch(productId=item.productId, score=score))

  scored.sort(key=lambda r: r.score, reverse=True)
  return SemanticSearchResponse(
    provider=settings.ai_provider,
    model=provider.model_name,
    results=scored[: payload.topK],
  )
