
import contextlib
import sqlite3

from datetime import datetime, timezone
from pathlib import Path


class VideoJobRepository:
    """SQLite job store; persists ingestion and media processing state."""

    def __init__(self, database_path: Path):
        self.database_path = database_path
        self.database_path.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        with self._connect() as db:
            db.execute(
                """
                CREATE TABLE IF NOT EXISTS video_jobs (
                    job_id TEXT PRIMARY KEY,
                    course_id TEXT NOT NULL,
                    lesson_id TEXT NOT NULL,
                    status TEXT NOT NULL,
                    original_url TEXT NOT NULL,
                    public_id TEXT,
                    file_name TEXT,
                    file_path TEXT,
                    file_size_bytes INTEGER,
                    content_type TEXT,
                    error_message TEXT,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )

            existing = {
                row[1]
                for row in db.execute(
                    "PRAGMA table_info(video_jobs)"
                ).fetchall()
            }

            migrations = {
                # Audio extraction
                "audio_file_name": "TEXT",
                "audio_file_path": "TEXT",
                "audio_file_size_bytes": "INTEGER",
                "audio_format": "TEXT",
                "audio_codec": "TEXT",
                "audio_sample_rate": "INTEGER",
                "audio_channels": "INTEGER",
                "audio_extracted_at": "TEXT",

                # Video metadata
                "metadata_json": "TEXT",
                "metadata_extracted_at": "TEXT",

                # Transcription
                "transcript_text": "TEXT",
                "transcript_json": "TEXT",
                "transcript_model": "TEXT",
                "transcript_language": "TEXT",
                "transcribed_at": "TEXT",

                # Frame extraction
                "frames_dir": "TEXT",
                "frames_count": "INTEGER",
                "frame_interval_seconds": "INTEGER",
                "frames_extracted_at": "TEXT",

                # OCR
                "ocr_text": "TEXT",
                "ocr_json": "TEXT",
                "ocr_engine": "TEXT",
                "ocr_language": "TEXT",
                "ocr_frames_count": "INTEGER",
                "ocr_avg_confidence": "REAL",
                "ocr_processed_at": "TEXT",

                "moderation_status": "TEXT",
                "moderation_error": "TEXT",
            }

            for name, sql_type in migrations.items():
                if name not in existing:
                    db.execute(
                        f"ALTER TABLE video_jobs ADD COLUMN {name} {sql_type}"
                    )

    @contextlib.contextmanager
    def _connect(self):
        db = sqlite3.connect(
            self.database_path,
            timeout=30,
        )

        db.row_factory = sqlite3.Row

        try:
            yield db
            db.commit()
        finally:
            db.close()

    def create(self, job):
        now = datetime.now(timezone.utc).isoformat()

        with self._connect() as db:
            db.execute(
                """
                INSERT INTO video_jobs(
                    job_id,
                    course_id,
                    lesson_id,
                    status,
                    original_url,
                    public_id,
                    created_at,
                    updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    job["job_id"],
                    job["course_id"],
                    job["lesson_id"],
                    job["status"],
                    job["original_url"],
                    job.get("public_id"),
                    now,
                    now,
                ),
            )

    def update(self, job_id, **fields):
        allowed = {
            # Ingestion
            "status",
            "file_name",
            "file_path",
            "file_size_bytes",
            "content_type",
            "error_message",

            # Audio extraction
            "audio_file_name",
            "audio_file_path",
            "audio_file_size_bytes",
            "audio_format",
            "audio_codec",
            "audio_sample_rate",
            "audio_channels",
            "audio_extracted_at",

            # Video metadata
            "metadata_json",
            "metadata_extracted_at",

            # Transcription
            "transcript_text",
            "transcript_json",
            "transcript_model",
            "transcript_language",
            "transcribed_at",

            # Frame extraction
            "frames_dir",
            "frames_count",
            "frame_interval_seconds",
            "frames_extracted_at",

            # OCR
            "ocr_text",
            "ocr_json",
            "ocr_engine",
            "ocr_language",
            "ocr_frames_count",
            "ocr_avg_confidence",
            "ocr_processed_at",

            "moderation_status",
            "moderation_error",
        }

        values = {
            key: value
            for key, value in fields.items()
            if key in allowed
        }

        if not values:
            return

        values["updated_at"] = datetime.now(
            timezone.utc
        ).isoformat()

        sql = ", ".join(
            f"{key} = ?"
            for key in values
        )

        with self._connect() as db:
            db.execute(
                f"UPDATE video_jobs SET {sql} WHERE job_id = ?",
                (*values.values(), job_id),
            )

    def get(self, job_id):
        with self._connect() as db:
            row = db.execute(
                """
                SELECT *
                FROM video_jobs
                WHERE job_id = ?
                """,
                (job_id,),
            ).fetchone()

        return dict(row) if row else None

    def queue_extraction(self, job_id):
        with self._connect() as db:
            cursor = db.execute(
                """
                UPDATE video_jobs SET status = ?, updated_at = ?
                WHERE job_id = ? AND status = ?
                  AND COALESCE(moderation_status, '') NOT IN ('queued', 'processing')
                """,
                ("extraction_queued", datetime.now(timezone.utc).isoformat(), job_id, "downloaded"),
            )
            return cursor.rowcount == 1

    def queue_moderation(self, job_id, previous_status):
        with self._connect() as db:
            cursor = db.execute(
                """
                UPDATE video_jobs
                SET moderation_status = 'queued', moderation_error = NULL, updated_at = ?
                WHERE job_id = ? AND moderation_status IS ?
                """,
                (datetime.now(timezone.utc).isoformat(), job_id, previous_status),
            )
            return cursor.rowcount == 1
