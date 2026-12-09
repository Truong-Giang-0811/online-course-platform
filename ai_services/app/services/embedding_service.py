from typing import Annotated

import httpx
from fastapi import HTTPException
from pydantic import Field, FiniteFloat, TypeAdapter

from app.core.config import settings
from app.schemas.embeddings import ChunkEmbedding, KnowledgeEmbeddings
from app.schemas.knowledge import KnowledgeResult


MODEL = "gemini-embedding-2"
DIMENSIONS = 768
MODEL_PATH = f"models/{MODEL}"
EMBEDDING_URL = f"https://generativelanguage.googleapis.com/v1beta/{MODEL_PATH}:embedContent"
embedding_values = TypeAdapter(
    Annotated[list[FiniteFloat], Field(min_length=DIMENSIONS, max_length=DIMENSIONS)]
)


def _gemini_client() -> httpx.AsyncClient:
    key = settings.gemini_api_key
    api_key = key.get_secret_value().strip() if key else ""
    if not api_key:
        raise HTTPException(status_code=503, detail="Cần cấu hình GEMINI_API_KEY để tạo embedding.")
    return httpx.AsyncClient(headers={"x-goog-api-key": api_key}, timeout=30.0)


async def embed_knowledge(knowledge: KnowledgeResult) -> KnowledgeEmbeddings:
    async with _gemini_client() as client:
        embeddings = [
            ChunkEmbedding(
                chunk_id=chunk.chunk_id,
                values=await embed_text(client, f"title: none | text: {chunk.text}"),
            )
            for chunk in knowledge.chunks
        ]

    return KnowledgeEmbeddings(
        job_id=knowledge.job_id,
        source_sha256=knowledge.source_sha256,
        model=MODEL,
        dimensions=DIMENSIONS,
        embeddings=embeddings,
    )


async def embed_query(query: str) -> list[float]:
    async with _gemini_client() as client:
        return await embed_text(client, f"task: search result | query: {query}")


async def embed_text(client: httpx.AsyncClient, formatted_text: str) -> list[float]:
    try:
        response = await client.post(
            EMBEDDING_URL,
            json={
                "model": MODEL_PATH,
                "content": {"parts": [{"text": formatted_text}]},
                "outputDimensionality": DIMENSIONS,
            },
        )
        response.raise_for_status()
        return embedding_values.validate_python(response.json()["embedding"]["values"])
    except httpx.HTTPStatusError as exc:
        code = exc.response.status_code
        if code == 429:
            raise HTTPException(status_code=429, detail="Gemini đã giới hạn lượt gọi embedding. Hãy thử lại sau.") from exc
        raise HTTPException(status_code=502, detail=f"Gemini Embedding trả về HTTP {code}.") from exc
    except httpx.TimeoutException as exc:
        raise HTTPException(status_code=504, detail="Gemini Embedding phản hồi quá thời gian cho phép.") from exc
    except httpx.RequestError as exc:
        raise HTTPException(status_code=502, detail="Không thể kết nối đến Gemini Embedding.") from exc
    except (KeyError, TypeError, ValueError) as exc:
        raise HTTPException(status_code=502, detail="Gemini trả về vector embedding không hợp lệ.") from exc
