from typing import Annotated

from pydantic import BaseModel, Field, StringConstraints


class ChunkEmbedding(BaseModel):
    chunk_id: str
    values: list[float]


class KnowledgeEmbeddings(BaseModel):
    job_id: str
    source_sha256: str
    model: str
    dimensions: int
    embeddings: list[ChunkEmbedding]


class KnowledgeIndexResult(BaseModel):
    job_id: str
    model: str
    dimensions: int
    chunk_count: int


class KnowledgeSearchRequest(BaseModel):
    query: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]
    top_k: int = Field(default=5, ge=1, le=20)


class KnowledgeSearchMatch(BaseModel):
    chunk_id: str
    course_id: str
    lesson_id: str
    start_seconds: float
    end_seconds: float
    text: str
    cosine_distance: float


class KnowledgeSearchResult(BaseModel):
    job_id: str
    matches: list[KnowledgeSearchMatch]
