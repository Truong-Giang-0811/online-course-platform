import os
import subprocess
import sys
from pathlib import Path


def main() -> int:
    service_dir = Path(__file__).resolve().parent
    python_path = Path("Scripts/python.exe" if os.name == "nt" else "bin/python")
    python = next(
        (
            executable
            for env_dir in ("venv", ".venv")
            if (executable := service_dir / env_dir / python_path).is_file()
        ),
        Path(sys.executable),
    )

    env = os.environ.copy()
    ffmpeg_bin = Path("C:/ffmpeg/bin")
    if os.name == "nt" and (ffmpeg_bin / "ffmpeg.exe").is_file():
        env["PATH"] = os.pathsep.join(filter(None, (env.get("PATH"), str(ffmpeg_bin))))

    try:
        # On Windows, a single Uvicorn process supports asyncio subprocesses.
        return subprocess.run(
            [
                str(python), "-m", "uvicorn", "app.main:app",
                "--host", "127.0.0.1", "--port", "8000", "--loop", "asyncio",
            ],
            cwd=service_dir,
            env=env,
        ).returncode
    except KeyboardInterrupt:
        return 130


if __name__ == "__main__":
    raise SystemExit(main())
else:
    from app.main import app as app
