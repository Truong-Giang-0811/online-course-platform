import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from uuid import uuid4

import chromadb
import httpx
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.core.config import settings
from app.main import app
from app.services import embedding_service, extraction_pipeline, vector_store
from app.services.video_ingestion_service import video_ingestion_service


class LearningChatTest(unittest.TestCase):
    def test_indexes_old_extractions_and_grounds_answers_in_the_selected_video(self):
        storage = Path(self.enterContext(TemporaryDirectory()))
        collection = chromadb.EphemeralClient().create_collection(
            name=f"learning-chat-test-{uuid4()}",
            embedding_function=None,
            configuration={"hnsw": {"space": "cosine"}},
        )
        self.enterContext(patch.object(vector_store, "_store", return_value=(collection, 100)))
        self.enterContext(patch.object(settings, "gemini_api_key", SecretStr("test-gemini-key")))
        self.enterContext(patch.object(settings, "ai_service_api_key", "test-service-key"))
        jobs = {}
        for job_id, text in {"left": "Lãi kép tính lãi trên cả vốn và lãi đã tích lũy.", "right": "Luật Ohm liên hệ dòng điện và điện áp."}.items():
            jobs[job_id] = {
                "job_id": job_id,
                "course_id": "course",
                "lesson_id": job_id,
                "status": "extraction_completed",
                "file_path": str(storage / "videos" / f"{job_id}.mp4"),
            }
            extraction_pipeline.save_result(storage / "extractions" / f"{job_id}.json", {
                "job_id": job_id,
                "course_id": "course",
                "lesson_id": job_id,
                "transcript": {"segments": [{"start": 12.5, "end": 16.0, "text": text}]},
                "ocr": {"items": []},
            })
        self.enterContext(patch.object(video_ingestion_service, "get_job", side_effect=jobs.__getitem__))

        prompts = []
        embedding_calls = []

        def gemini(request):
            body = json.loads(request.content)
            if request.url.path.endswith(":embedContent"):
                text = body["content"]["parts"][0]["text"]
                embedding_calls.append(text)
                first_value = -1.0 if "Ngoài chủ đề" in text else 1.0
                return httpx.Response(200, json={
                    "embedding": {"values": [first_value] + [0.0] * (embedding_service.DIMENSIONS - 1)},
                })

            prompt = json.loads(body["contents"][0]["parts"][0]["text"])
            prompts.append(prompt)
            quote = "vốn và lãi đã tích lũy" if prompt["question"] != "Trích dẫn sai" else "nội dung bịa đặt"
            answer = {"answer": "Lãi được cộng dồn vào vốn.", "citations": [{"source_id": 1, "quote": quote}]}
            return httpx.Response(200, json={"candidates": [{"finishReason": "STOP", "content": {
                "parts": [{"text": json.dumps(answer)}],
            }}]})

        http_client = httpx.AsyncClient
        self.enterContext(patch.object(httpx, "AsyncClient", side_effect=lambda **kwargs: http_client(
            **kwargs, transport=httpx.MockTransport(gemini),
        )))
        client = self.enterContext(TestClient(app))
        headers = {"X-AI-Service-Key": "test-service-key"}
        left = "/api/v1/videos/jobs/left/chat"
        self.assertEqual(client.post(left, json={"question": "Lãi kép là gì?"}).status_code, 401)
        for path in (left, "/api/v1/videos/jobs/right/chat"):
            response = client.post(path, headers=headers, json={"question": "Nội dung bài học?"})
            self.assertEqual(response.status_code, 202, response.text)
            self.assertEqual(response.json(), {"status": "preparing"})
        self.assertEqual(len(embedding_calls), 2)
        self.assertEqual(prompts, [])

        response = client.post(left, headers=headers, json={
            "question": "Nó tính như thế nào?", "previous_questions": ["Lãi kép là gì?"],
        })
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["status"], "answered")
        self.assertEqual(response.json()["citations"], [{
            "chunk_id": "left:0001", "kind": "transcript", "text": "vốn và lãi đã tích lũy",
            "start_seconds": 12.5, "end_seconds": 16.0,
        }])
        self.assertEqual(prompts[0]["previous_questions"], ["Lãi kép là gì?"])
        self.assertEqual(len(prompts[0]["sources"]), 1)
        self.assertIn("Lãi kép", prompts[0]["sources"][0]["text"])

        for question in ("Ngoài chủ đề", "Trích dẫn sai"):
            response = client.post(left, headers=headers, json={"question": question})
            self.assertEqual(response.json()["status"], "insufficient_context")
            self.assertEqual(response.json()["citations"], [])
        self.assertEqual([prompt["question"] for prompt in prompts], ["Nó tính như thế nào?", "Trích dẫn sai"])
