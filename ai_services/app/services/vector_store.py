from functools import lru_cache
from threading import Lock

from chromadb import PersistentClient
from chromadb.api.types import Where

from app.core.config import settings
from app.schemas.embeddings import KnowledgeEmbeddings, KnowledgeSearchMatch
from app.schemas.knowledge import KnowledgeResult
from app.services.embedding_service import DIMENSIONS, MODEL


_open_lock = Lock()


@lru_cache(maxsize=1)
def _open_collection(path: str):
    client = PersistentClient(path=path)
    collection = client.get_or_create_collection(
        name=f"orbit-learn-{MODEL}-{DIMENSIONS}",
        embedding_function=None,
        configuration={"hnsw": {"space": "cosine"}},
    )
    return collection, client.get_max_batch_size()


def _store():
    path = str((settings.storage_dir / "chroma").resolve())
    with _open_lock:
        return _open_collection(path)


def _index_filter(job_id: str, revision: str) -> Where:
    return {"$and": [{"job_id": job_id}, {"revision": revision}]}


def is_indexed(knowledge: KnowledgeResult, revision: str) -> bool:
    collection, _ = _store()
    indexed = collection.get(where=_index_filter(knowledge.job_id, revision), include=[])
    return set(indexed["ids"]) == {chunk.chunk_id for chunk in knowledge.chunks}


def upsert(knowledge: KnowledgeResult, revision: str, embeddings: KnowledgeEmbeddings) -> None:
    collection, batch_size = _store()
    values_by_id = {item.chunk_id: item.values for item in embeddings.embeddings}
    for start in range(0, len(knowledge.chunks), batch_size):
        chunks = knowledge.chunks[start:start + batch_size]
        collection.upsert(
            ids=[chunk.chunk_id for chunk in chunks],
            embeddings=[values_by_id[chunk.chunk_id] for chunk in chunks],
            documents=[chunk.text for chunk in chunks],
            metadatas=[
                {
                    "job_id": knowledge.job_id,
                    "course_id": chunk.course_id,
                    "lesson_id": chunk.lesson_id,
                    "start_seconds": chunk.start_seconds,
                    "end_seconds": chunk.end_seconds,
                    "revision": revision,
                }
                for chunk in chunks
            ],
        )


def remove_previous(job_id: str, revision: str) -> None:
    collection, _ = _store()
    collection.delete(where={"$and": [{"job_id": job_id}, {"revision": {"$ne": revision}}]})


def search(job_id: str, revision: str, vector: list[float], top_k: int) -> list[KnowledgeSearchMatch]:
    collection, _ = _store()
    results = collection.query(
        query_embeddings=[vector],
        n_results=top_k,
        where=_index_filter(job_id, revision),
        include=["documents", "metadatas", "distances"],
    )
    return [
        KnowledgeSearchMatch(chunk_id=chunk_id, text=text, cosine_distance=distance, **metadata)
        for chunk_id, text, distance, metadata in zip(
            results["ids"][0],
            results["documents"][0],
            results["distances"][0],
            results["metadatas"][0],
            strict=True,
        )
    ]
