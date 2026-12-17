import hashlib
import math
import re
from typing import Protocol

_TOKEN_RE = re.compile(r"[a-z0-9]{2,}")

# Lightweight synonym expansion so mock semantic vectors capture e-commerce intent
# beyond exact string equality without requiring an external LLM API.
_SYNONYM_GROUPS: dict[str, tuple[str, ...]] = {
  "headphone": ("audio", "sound", "music", "wireless"),
  "headphones": ("audio", "sound", "music", "wireless"),
  "earbuds": ("audio", "sound", "wireless"),
  "microphone": ("audio", "recording", "studio"),
  "dac": ("audio", "amp", "sound"),
  "keyboard": ("typing", "mechanical", "peripheral"),
  "mouse": ("gaming", "wireless", "peripheral"),
  "skillet": ("kitchen", "cookware", "pan"),
  "pan": ("kitchen", "cookware", "skillet"),
  "lamp": ("lighting", "desk", "brass"),
}


class EmbeddingProvider(Protocol):
  @property
  def model_name(self) -> str: ...

  @property
  def dimension(self) -> int: ...

  def embed_text(self, text: str) -> list[float]: ...


def tokenize(text: str) -> list[str]:
  raw_tokens = _TOKEN_RE.findall(text.lower())
  expanded: list[str] = []
  for token in raw_tokens:
    expanded.append(token)
    if token in _SYNONYM_GROUPS:
      expanded.extend(_SYNONYM_GROUPS[token])
  return expanded


class DeterministicMockEmbeddingProvider:
  """Deterministic unit-norm vector encoder for reproducible tests and local dev."""

  def __init__(self, dimension: int = 1536, model_name: str = "mock-sha256-v1") -> None:
    self._dimension = dimension
    self._model_name = model_name

  @property
  def model_name(self) -> str:
    return self._model_name

  @property
  def dimension(self) -> int:
    return self._dimension

  def embed_text(self, text: str) -> list[float]:
    vector = [0.0] * self._dimension
    tokens = tokenize(text)
    if not tokens:
      return vector

    for token in tokens:
      digest = hashlib.sha256(token.encode("utf-8")).digest()
      idx_a = int.from_bytes(digest[0:4], "big") % self._dimension
      idx_b = int.from_bytes(digest[4:8], "big") % self._dimension
      sign_a = 1.0 if digest[8] % 2 == 0 else -1.0
      sign_b = 1.0 if digest[9] % 2 == 0 else -1.0
      vector[idx_a] += sign_a * 1.0
      vector[idx_b] += sign_b * 0.5

    norm = math.sqrt(sum(v * v for v in vector))
    if norm == 0.0:
      return vector
    return [round(v / norm, 6) for v in vector]


def cosine_similarity(a: list[float], b: list[float]) -> float:
  if len(a) != len(b) or not a:
    return 0.0
  dot = sum(x * y for x, y in zip(a, b, strict=True))
  norm_a = math.sqrt(sum(x * x for x in a))
  norm_b = math.sqrt(sum(y * y for y in b))
  if norm_a == 0.0 or norm_b == 0.0:
    return 0.0
  similarity = dot / (norm_a * norm_b)
  return max(0.0, min(1.0, round(similarity, 6)))
