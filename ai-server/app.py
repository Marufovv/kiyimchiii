from __future__ import annotations

import json
import os
import platform
import secrets
import shutil
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated

from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.responses import FileResponse
from PIL import Image

from catvton_engine import CatVTONEngine
from mock_engine import generate_mock

ROOT = Path(__file__).resolve().parent
OUTPUT_DIR = Path(os.getenv("AI_OUTPUT_DIR", ROOT / "outputs")).resolve()
TEMP_DIR = Path(os.getenv("AI_TEMP_DIR", ROOT / "temp")).resolve()
LIBRARY_DIR = Path(os.getenv("MODEL_LIBRARY_DIR", ROOT / "model-library")).resolve()
PUBLIC_ASSETS_DIR = Path(os.getenv("PUBLIC_ASSETS_DIR", ROOT.parent / "public" / "assets")).resolve()
JOBS_PATH = Path(os.getenv("AI_JOBS_PATH", ROOT / "data" / "jobs.jsonl")).resolve()
AI_MODE = os.getenv("AI_MODE", "mock").strip().lower()
AI_TOKEN = os.getenv("AI_SERVER_TOKEN", "change-me-local-token")
MAX_UPLOAD_MB = int(os.getenv("AI_MAX_UPLOAD_MB", "12"))
ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp"}

for directory in (OUTPUT_DIR, TEMP_DIR, LIBRARY_DIR, JOBS_PATH.parent):
    directory.mkdir(parents=True, exist_ok=True)

app = FastAPI(title="Kiyimchi Local AI Server", version="1.1.0")
engine = CatVTONEngine()
queue_lock = threading.Lock()
active_jobs = 0
job_counter = 0


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def append_job(entry: dict) -> None:
    with JOBS_PATH.open("a", encoding="utf-8") as handle:
        handle.write(json.dumps(entry, ensure_ascii=False) + "\n")


def authenticate(authorization: str | None) -> None:
    expected = f"Bearer {AI_TOKEN}"
    if not authorization or not secrets.compare_digest(authorization, expected):
        raise HTTPException(status_code=401, detail="AI server token noto‘g‘ri")


def safe_id(value: str) -> str:
    return "".join(ch for ch in value.lower() if ch.isalnum() or ch in {"-", "_"})[:50] or "default"


def model_library_candidates(model_id: str, pose_id: str, studio_id: str) -> list[Path]:
    model_id, pose_id, studio_id = map(safe_id, (model_id, pose_id, studio_id))
    return [
        LIBRARY_DIR / f"{model_id}__{pose_id}__{studio_id}.jpg",
        LIBRARY_DIR / f"{model_id}__{pose_id}__{studio_id}.png",
        LIBRARY_DIR / f"{model_id}__{pose_id}.jpg",
        LIBRARY_DIR / f"{model_id}__{pose_id}.png",
        LIBRARY_DIR / f"{model_id}.jpg",
        LIBRARY_DIR / f"{model_id}.png",
        PUBLIC_ASSETS_DIR / "preview.jpg",
    ]


def find_person_image(model_id: str, pose_id: str, studio_id: str) -> Path:
    for candidate in model_library_candidates(model_id, pose_id, studio_id):
        if candidate.exists():
            return candidate
    raise HTTPException(status_code=503, detail="Model kutubxonasida mos to‘liq gavdali surat topilmadi")


def find_model_thumbnail(model_id: str) -> Path:
    mapping = {"malika": "model-1.jpg", "sofiya": "model-2.jpg", "zarina": "model-3.jpg", "amira": "model-4.jpg"}
    candidate = PUBLIC_ASSETS_DIR / mapping.get(safe_id(model_id), "model-1.jpg")
    return candidate if candidate.exists() else find_person_image(model_id, "front", "beige")


def find_studio_image(studio_id: str) -> Path | None:
    mapping = {
        "white": "studio-white.jpg",
        "beige": "studio-beige.jpg",
        "boutique": "studio-boutique.jpg",
        "loft": "studio-loft.jpg",
        "gray": "studio-gray.jpg",
    }
    filename = mapping.get(safe_id(studio_id))
    candidate = PUBLIC_ASSETS_DIR / filename if filename else None
    return candidate if candidate and candidate.exists() else None


async def save_upload(upload: UploadFile, destination: Path) -> None:
    if upload.content_type not in ALLOWED_TYPES:
        raise HTTPException(status_code=400, detail="Faqat JPG, PNG yoki WEBP rasm qabul qilinadi")
    total = 0
    with destination.open("wb") as handle:
        while chunk := await upload.read(1024 * 1024):
            total += len(chunk)
            if total > MAX_UPLOAD_MB * 1024 * 1024:
                destination.unlink(missing_ok=True)
                raise HTTPException(status_code=413, detail=f"Rasm {MAX_UPLOAD_MB} MB dan katta")
            handle.write(chunk)
    try:
        with Image.open(destination) as image:
            image.verify()
    except Exception as exc:
        destination.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail="Yuklangan fayl haqiqiy rasm emas") from exc


def library_stats() -> dict:
    files = [p for p in LIBRARY_DIR.iterdir() if p.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}]
    return {"count": len(files), "directory": str(LIBRARY_DIR), "sample": [p.name for p in sorted(files)[:20]]}


@app.get("/health")
def health() -> dict:
    gpu = False
    gpu_name = None
    if AI_MODE == "catvton":
        try:
            import torch
            gpu = bool(torch.cuda.is_available())
            gpu_name = torch.cuda.get_device_name(0) if gpu else None
        except Exception:
            pass
    return {
        "ok": True,
        "mode": AI_MODE,
        "ready": AI_MODE == "mock" or (gpu and Path(engine.repo_dir).exists()),
        "modelLoaded": engine.loaded,
        "gpu": gpu,
        "gpuName": gpu_name,
        "platform": platform.platform(),
        "activeJobs": active_jobs,
        "totalJobsSinceStart": job_counter,
        "library": library_stats(),
        "license": "CatVTON: CC BY-NC-SA 4.0, non-commercial testing only",
        "time": utc_now(),
    }


@app.get("/admin/jobs")
def jobs(authorization: Annotated[str | None, Header()] = None, limit: int = 100) -> dict:
    authenticate(authorization)
    if not JOBS_PATH.exists():
        return {"jobs": []}
    lines = JOBS_PATH.read_text(encoding="utf-8").splitlines()[-max(1, min(limit, 500)):]
    parsed = []
    for line in reversed(lines):
        try:
            parsed.append(json.loads(line))
        except json.JSONDecodeError:
            continue
    return {"jobs": parsed}


@app.post("/v1/tryon")
async def tryon(
    garment: Annotated[UploadFile, File()],
    model_id: Annotated[str, Form()] = "malika",
    model_name: Annotated[str, Form()] = "Malika",
    pose_id: Annotated[str, Form()] = "front",
    pose_name: Annotated[str, Form()] = "To‘g‘ri turish",
    studio_id: Annotated[str, Form()] = "beige",
    studio_name: Annotated[str, Form()] = "Bej premium studio",
    category: Annotated[str, Form()] = "Ko‘ylak",
    seed: Annotated[int, Form()] = 555,
    authorization: Annotated[str | None, Header()] = None,
):
    global active_jobs, job_counter
    authenticate(authorization)
    job_id = secrets.token_hex(8)
    suffix = Path(garment.filename or "garment.jpg").suffix.lower()
    if suffix not in {".jpg", ".jpeg", ".png", ".webp"}:
        suffix = ".jpg"
    input_path = TEMP_DIR / f"{job_id}-garment{suffix}"
    output_path = OUTPUT_DIR / f"{job_id}.jpg"
    started = time.monotonic()
    person_path = find_person_image(model_id, pose_id, studio_id)
    studio_path = find_studio_image(studio_id)
    await save_upload(garment, input_path)
    with queue_lock:
        active_jobs += 1
        job_counter += 1
    append_job({
        "id": job_id, "status": "processing", "mode": AI_MODE, "createdAt": utc_now(),
        "model": model_name, "pose": pose_name, "studio": studio_name, "category": category,
        "personSource": person_path.name,
    })
    try:
        if AI_MODE == "catvton":
            engine.generate(person_path, input_path, output_path, category, seed)
            provider = "catvton-local"
        else:
            demo_person = find_model_thumbnail(model_id)
            generate_mock(demo_person, input_path, studio_path, output_path, model_name, pose_name, studio_name)
            provider = "local-demo"
        elapsed = round(time.monotonic() - started, 2)
        append_job({
            "id": job_id, "status": "completed", "provider": provider, "createdAt": utc_now(),
            "durationSeconds": elapsed, "model": model_name, "pose": pose_name, "studio": studio_name,
        })
        return FileResponse(
            output_path,
            media_type="image/jpeg",
            filename=f"kiyimchi-{job_id}.jpg",
            headers={
                "X-Kiyimchi-Provider": provider,
                "X-Kiyimchi-Job": job_id,
                "X-Kiyimchi-Duration": str(elapsed),
                "X-Kiyimchi-Person-Source": person_path.name,
            },
        )
    except Exception as exc:
        append_job({"id": job_id, "status": "failed", "createdAt": utc_now(), "error": str(exc)[:800]})
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    finally:
        input_path.unlink(missing_ok=True)
        with queue_lock:
            active_jobs = max(0, active_jobs - 1)
