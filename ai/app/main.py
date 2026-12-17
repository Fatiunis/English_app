import logging

import httpx
from fastapi import Depends, FastAPI, File, Form, HTTPException, UploadFile

from . import prompts
from .auth import current_user
from .config import Settings, get_settings
from .llm import LLMClient, LLMUnavailable
from .schemas import (
    Correction,
    Transcript,
    TutorRequest,
    TutorResponse,
    WritingRequest,
    WritingResponse,
)

logging.basicConfig(level=logging.INFO)

app = FastAPI(title="Servicio de IA del tutor de inglés", version="0.1.0")

MAX_AUDIO_BYTES = 5 * 1024 * 1024


def get_llm(settings: Settings = Depends(get_settings)) -> LLMClient:
    return LLMClient(settings)


def _corrections(raw: object) -> list[Correction]:
    out: list[Correction] = []
    if isinstance(raw, list):
        for item in raw[:5]:
            try:
                out.append(Correction.model_validate(item))
            except ValueError:
                continue
    return out


@app.get("/health")
async def health() -> dict:
    return {"status": "ok"}


@app.post("/v1/tutor/reply", response_model=TutorResponse)
async def tutor_reply(
    req: TutorRequest,
    _user: str = Depends(current_user),
    llm: LLMClient = Depends(get_llm),
) -> TutorResponse:
    system = prompts.TUTOR_SYSTEM.format(
        level=req.level,
        level_guide=prompts.LEVEL_GUIDE[req.level],
        profile=prompts.profile_text(req.profile),
    )
    messages = [{"role": "system", "content": system}] + [
        {"role": "user" if t.role == "user" else "assistant", "content": t.text} for t in req.history
    ]
    try:
        data = await llm.chat_json(messages)
    except LLMUnavailable as exc:
        raise HTTPException(503, "El tutor no está disponible en este momento.") from exc
    except ValueError:
        # El modelo no devolvió JSON: se usa su texto como respuesta, sin correcciones.
        text = await llm.chat(messages)
        return TutorResponse(reply=text.strip())
    return TutorResponse(reply=str(data.get("reply", "")).strip(), corrections=_corrections(data.get("corrections")))


@app.post("/v1/writing/feedback", response_model=WritingResponse)
async def writing_feedback(
    req: WritingRequest,
    _user: str = Depends(current_user),
    llm: LLMClient = Depends(get_llm),
) -> WritingResponse:
    messages = [
        {"role": "system", "content": prompts.WRITING_SYSTEM.format(level=req.level)},
        {"role": "user", "content": req.text},
    ]
    try:
        data = await llm.chat_json(messages)
    except LLMUnavailable as exc:
        raise HTTPException(503, "La corrección no está disponible en este momento.") from exc
    except ValueError as exc:
        raise HTTPException(502, "El modelo no respondió en el formato esperado.") from exc
    try:
        score = min(1.0, max(0.0, float(data.get("score", 0))))
    except (TypeError, ValueError):
        score = 0.0
    return WritingResponse(
        corrected_text=str(data.get("corrected_text", req.text)),
        score=score,
        corrections=_corrections(data.get("corrections")),
        comment_es=str(data.get("comment_es", "")),
    )


async def _read_audio(audio: UploadFile) -> bytes:
    content = await audio.read(MAX_AUDIO_BYTES + 1)
    if len(content) > MAX_AUDIO_BYTES:
        raise HTTPException(413, "El audio es demasiado largo.")
    if not content:
        raise HTTPException(400, "El audio está vacío.")
    return content


@app.post("/v1/speech/transcribe", response_model=Transcript)
async def transcribe(
    audio: UploadFile = File(...),
    _user: str = Depends(current_user),
    settings: Settings = Depends(get_settings),
) -> Transcript:
    if not settings.stt_url:
        raise HTTPException(503, "La transcripción no está configurada; usa el reconocimiento del teléfono.")
    content = await _read_audio(audio)
    async with httpx.AsyncClient(timeout=60) as client:
        try:
            res = await client.post(
                settings.stt_url,
                files={"file": (audio.filename or "audio.wav", content, audio.content_type or "audio/wav")},
                data={"language": "en", "response_format": "json"},
            )
            res.raise_for_status()
        except httpx.HTTPError as exc:
            raise HTTPException(503, "La transcripción falló.") from exc
    return Transcript(text=str(res.json().get("text", "")).strip())


@app.post("/v1/speech/pronunciation")
async def pronunciation(
    audio: UploadFile = File(...),
    expected_text: str = Form(..., max_length=500),
    _user: str = Depends(current_user),
    settings: Settings = Depends(get_settings),
) -> dict:
    """Evalúa la pronunciación. El formato de respuesta lo fija el servicio elegido por el hilo de IA."""
    if not settings.pronunciation_url:
        raise HTTPException(503, "La evaluación de pronunciación no está configurada.")
    content = await _read_audio(audio)
    async with httpx.AsyncClient(timeout=60) as client:
        try:
            res = await client.post(
                settings.pronunciation_url,
                files={"audio": (audio.filename or "audio.wav", content, audio.content_type or "audio/wav")},
                data={"text": expected_text},
            )
            res.raise_for_status()
        except httpx.HTTPError as exc:
            raise HTTPException(503, "La evaluación de pronunciación falló.") from exc
    return res.json()
