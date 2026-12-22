import asyncio
import hashlib
import logging
from collections import OrderedDict
from urllib.parse import urlsplit

import httpx
from fastapi import Depends, FastAPI, File, Form, HTTPException, Response, UploadFile

from . import pronunciation as pron
from . import prompts, vocab
from .auth import current_user
from .config import Settings, get_settings
from .llm import LLMClient, LLMUnavailable
from .schemas import (
    Correction,
    GlossaryItem,
    PlacementRequest,
    PlacementResponse,
    PronunciationResponse,
    ServiceStatus,
    TextCheckRequest,
    TextCheckResponse,
    TextGenerateRequest,
    TextResponse,
    TextSimplifyRequest,
    Transcript,
    TTSRequest,
    TutorRequest,
    TutorResponse,
    UnknownWord,
    WritingRequest,
    WritingResponse,
)

logging.basicConfig(level=logging.INFO)

app = FastAPI(title="Servicio de IA del tutor de inglés", version="0.2.0")

MAX_AUDIO_BYTES = 5 * 1024 * 1024
MAX_CORRECTIONS = 3
TEXT_ATTEMPTS = 3
_LEVELS = {"A1", "A2", "B1", "B2", "C1", "C2"}


def get_llm(settings: Settings = Depends(get_settings)) -> LLMClient:
    return LLMClient(settings)


def get_grader(settings: Settings = Depends(get_settings)) -> LLMClient:
    return LLMClient(settings, role="grader")


def _corrections(raw: object, limit: int) -> list[Correction]:
    out: list[Correction] = []
    if isinstance(raw, list):
        for item in raw:
            if len(out) >= limit:
                break
            try:
                c = Correction.model_validate(item)
            except ValueError:
                continue
            if c.original.strip() and c.original.strip() != c.corrected.strip():
                out.append(c)
    return out


def _level(raw: object, default: str = "A1") -> str:
    value = str(raw or "").strip().upper()[:2]
    return value if value in _LEVELS else default


@app.get("/health")
async def health() -> dict:
    return {"status": "ok"}


async def _reachable(url: str, path: str) -> bool:
    parts = urlsplit(url)
    origin = f"{parts.scheme}://{parts.netloc}"
    try:
        async with httpx.AsyncClient(timeout=3) as client:
            res = await client.get(origin + path)
        return res.status_code < 500
    except httpx.HTTPError:
        return False


@app.get("/v1/status", response_model=ServiceStatus)
async def status(settings: Settings = Depends(get_settings)) -> ServiceStatus:
    """Qué partes de la IA están disponibles, para que la app elija sus alternativas."""

    async def llm_ok(base: str) -> bool:
        return await _reachable(base, urlsplit(base).path.rstrip("/") + "/models")

    async def opt(url: str, path: str) -> bool | None:
        return await _reachable(url, path) if url else None

    async def fallback() -> bool | None:
        return await llm_ok(settings.llm_fallback_base_url) if settings.llm_fallback_base_url else None

    llm, fb, stt, pr, tts = await asyncio.gather(
        llm_ok(settings.llm_base_url),
        fallback(),
        opt(settings.stt_url, "/"),
        opt(settings.pronunciation_url, "/health"),
        opt(settings.tts_url, "/health"),
    )
    return ServiceStatus(llm=llm, llm_fallback=fb, stt=stt, pronunciation=pr, tts=tts)


# ---------- Tutor y escritura ----------


@app.post("/v1/tutor/reply", response_model=TutorResponse)
async def tutor_reply(
    req: TutorRequest,
    _user: str = Depends(current_user),
    llm: LLMClient = Depends(get_llm),
) -> TutorResponse:
    system = prompts.tutor_system(req.level, req.profile, req.goal, req.target_words, req.roleplay)
    messages = [{"role": "system", "content": system}] + [
        {"role": "user" if t.role == "user" else "assistant", "content": t.text} for t in req.history
    ]
    try:
        data = await llm.chat_json(messages)
    except LLMUnavailable as exc:
        raise HTTPException(503, "El tutor no está disponible en este momento.") from exc
    except ValueError:
        # El modelo no devolvió JSON: se usa su texto como respuesta, sin correcciones.
        try:
            text = await llm.chat(messages)
        except LLMUnavailable as exc:
            raise HTTPException(503, "El tutor no está disponible en este momento.") from exc
        return TutorResponse(reply=text.strip())
    reply = str(data.get("reply", "")).strip()
    if not reply:
        raise HTTPException(502, "El tutor no respondió en el formato esperado.")
    return TutorResponse(
        reply=reply,
        corrections=_corrections(data.get("corrections"), MAX_CORRECTIONS),
        goals_met=_goals_met(data.get("goals_met"), len(req.roleplay.goals) if req.roleplay else 0),
    )


def _goals_met(raw: object, count: int) -> list[int]:
    """Índices válidos y sin repetir, en orden."""
    if not isinstance(raw, list):
        return []
    out: set[int] = set()
    for v in raw:
        try:
            i = int(v)
        except (TypeError, ValueError):
            continue
        if 0 <= i < count and not isinstance(v, bool):
            out.add(i)
    return sorted(out)


@app.post("/v1/writing/feedback", response_model=WritingResponse)
async def writing_feedback(
    req: WritingRequest,
    _user: str = Depends(current_user),
    llm: LLMClient = Depends(get_grader),
) -> WritingResponse:
    messages = [
        {"role": "system", "content": prompts.writing_system(req.level)},
        {"role": "user", "content": req.text},
    ]
    try:
        data = await llm.chat_json(messages, temperature=0.2)
    except LLMUnavailable as exc:
        raise HTTPException(503, "La corrección no está disponible en este momento.") from exc
    except ValueError as exc:
        raise HTTPException(502, "El modelo no respondió en el formato esperado.") from exc
    try:
        score = min(1.0, max(0.0, float(data.get("score", 0))))
    except (TypeError, ValueError):
        score = 0.0
    return WritingResponse(
        corrected_text=str(data.get("corrected_text") or req.text),
        score=score,
        corrections=_corrections(data.get("corrections"), 10),
        comment_es=str(data.get("comment_es", "")),
    )


# ---------- Prueba de nivel ----------


@app.post("/v1/placement/grade", response_model=PlacementResponse)
async def placement_grade(
    req: PlacementRequest,
    _user: str = Depends(current_user),
    llm: LLMClient = Depends(get_grader),
) -> PlacementResponse:
    """Califica una respuesta abierta (escrita o hablada) con la rúbrica MCER.

    Las preguntas cerradas de la prueba las califica la app; esto es solo para las abiertas.
    """
    if len(req.answer.split()) < 3:
        return PlacementResponse(
            level="A1",
            confidence=0.2,
            comment_es="La respuesta es muy corta para calificarla; se toma como A1.",
        )
    messages = [
        {"role": "system", "content": prompts.placement_system(req.skill, req.task)},
        {"role": "user", "content": req.answer},
    ]
    try:
        data = await llm.chat_json(messages, temperature=0.0)
    except LLMUnavailable as exc:
        raise HTTPException(503, "La calificación no está disponible en este momento.") from exc
    except ValueError as exc:
        raise HTTPException(502, "El modelo no respondió en el formato esperado.") from exc

    criteria_raw = data.get("criteria") if isinstance(data.get("criteria"), dict) else {}
    criteria = {str(k): _level(v) for k, v in criteria_raw.items() if _level(v, "") in _LEVELS}
    try:
        confidence = min(1.0, max(0.0, float(data.get("confidence", 0.5))))
    except (TypeError, ValueError):
        confidence = 0.5
    return PlacementResponse(
        level=_level(data.get("level")),
        confidence=confidence,
        criteria=criteria,
        corrections=_corrections(data.get("corrections"), 5),
        comment_es=str(data.get("comment_es", "")),
    )


# ---------- Textos por nivel ----------


def _check(text: str, level: str, known: set[str]) -> vocab.Coverage:
    return vocab.coverage(text, level, known)


@app.post("/v1/text/check", response_model=TextCheckResponse)
async def text_check(req: TextCheckRequest, _user: str = Depends(current_user)) -> TextCheckResponse:
    """Cuenta qué porcentaje del texto ya conoce el alumno (sin IA)."""
    try:
        cov = _check(req.text, req.level, set(req.known_words))
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    return TextCheckResponse(
        coverage=cov.coverage,
        total_words=cov.total_words,
        unknown=[UnknownWord(**u) for u in cov.unknown],
        by_level=cov.by_level,
    )


async def _leveled_text(
    llm: LLMClient,
    system_for_avoid,
    user_message: str,
    level: str,
    known: set[str],
    min_coverage: float,
) -> TextResponse:
    """Pide el texto, cuenta las palabras y lo vuelve a pedir evitando las difíciles."""
    avoid: list[str] = []
    best: TextResponse | None = None
    for attempt in range(1, TEXT_ATTEMPTS + 1):
        messages = [
            {"role": "system", "content": system_for_avoid(avoid)},
            {"role": "user", "content": user_message},
        ]
        try:
            data = await llm.chat_json(messages, temperature=0.7)
        except LLMUnavailable as exc:
            if best:
                break
            raise HTTPException(503, "La IA no está disponible en este momento.") from exc
        except ValueError:
            continue
        text = str(data.get("text", "")).strip()
        if not text:
            continue
        glossary = []
        for g in data.get("glossary") or []:
            if isinstance(g, dict) and g.get("word"):
                glossary.append(GlossaryItem(word=str(g["word"]), meaning_es=str(g.get("meaning_es", ""))))
        # Las palabras del glosario y las palabras objetivo se enseñan: cuentan como conocidas.
        taught = known | {vocab.lemma_and_level(g.word)[0] for g in glossary[:6]}
        cov = _check(text, level, taught)
        result = TextResponse(
            title=str(data.get("title", "")),
            text=text,
            glossary=glossary,
            coverage=cov.coverage,
            unknown=[UnknownWord(**u) for u in cov.unknown],
            attempts=attempt,
            meets_target=cov.coverage >= min_coverage,
        )
        if best is None or result.coverage > best.coverage:
            best = result
        if result.meets_target:
            break
        avoid = sorted({*avoid, *(u["lemma"] for u in cov.unknown)})[:40]
    if best is None:
        raise HTTPException(502, "El modelo no respondió en el formato esperado.")
    best.attempts = attempt
    return best


@app.post("/v1/text/generate", response_model=TextResponse)
async def text_generate(
    req: TextGenerateRequest,
    _user: str = Depends(current_user),
    llm: LLMClient = Depends(get_llm),
) -> TextResponse:
    """Historia, diálogo o artículo al nivel del alumno, con 95-98 % de palabras conocidas."""
    known = {w.lower() for w in req.known_words} | {w.lower() for w in req.target_words}
    return await _leveled_text(
        llm,
        lambda avoid: prompts.text_system(req.level, req.kind, req.words, avoid, req.target_words),
        f"Topic: {req.topic}",
        req.level,
        known,
        req.min_coverage,
    )


@app.post("/v1/text/simplify", response_model=TextResponse)
async def text_simplify(
    req: TextSimplifyRequest,
    _user: str = Depends(current_user),
    llm: LLMClient = Depends(get_llm),
) -> TextResponse:
    """Adapta un texto real al nivel del alumno."""
    known = {w.lower() for w in req.known_words}
    return await _leveled_text(
        llm,
        lambda avoid: prompts.simplify_system(req.level, avoid),
        req.text,
        req.level,
        known,
        req.min_coverage,
    )


# ---------- Voz ----------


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
                data={"response_format": "json", "temperature": "0.0"},
            )
            res.raise_for_status()
        except httpx.HTTPError as exc:
            raise HTTPException(503, "La transcripción falló.") from exc
    return Transcript(text=str(res.json().get("text", "")).strip())


@app.post("/v1/speech/pronunciation", response_model=PronunciationResponse)
async def pronunciation(
    audio: UploadFile = File(...),
    expected_text: str = Form(..., min_length=1, max_length=500),
    _user: str = Depends(current_user),
    settings: Settings = Depends(get_settings),
) -> PronunciationResponse:
    """Califica cómo leyó el alumno una frase conocida (ejercicios de 'repite' y pares mínimos)."""
    if not settings.pronunciation_url:
        raise HTTPException(503, "La evaluación de pronunciación no está configurada.")
    content = await _read_audio(audio)
    async with httpx.AsyncClient(timeout=90) as client:
        try:
            res = await client.post(
                settings.pronunciation_url,
                files={"file": (audio.filename or "audio.wav", content, audio.content_type or "audio/wav")},
                data={"expected_text": expected_text, "lang": "en"},
            )
            res.raise_for_status()
            raw = res.json()
        except (httpx.HTTPError, ValueError) as exc:
            raise HTTPException(503, "La evaluación de pronunciación falló.") from exc
    return PronunciationResponse.model_validate(pron.normalize(raw))


_TTS_CACHE: OrderedDict[str, tuple[bytes, str]] = OrderedDict()
_TTS_CACHE_MAX = 300
_MEDIA = {"mp3": "audio/mpeg", "wav": "audio/wav", "opus": "audio/ogg"}


@app.post("/v1/speech/tts")
async def tts(
    req: TTSRequest,
    _user: str = Depends(current_user),
    settings: Settings = Depends(get_settings),
) -> Response:
    """Voz del tutor en el servidor (Kokoro). En el celular, la app puede usar Kokoro sin internet."""
    if not settings.tts_url:
        raise HTTPException(503, "La voz del servidor no está configurada; usa la voz del teléfono.")
    voice = req.voice or settings.tts_voice
    key = hashlib.sha256(f"{voice}|{req.speed}|{req.format}|{req.text}".encode()).hexdigest()
    if key in _TTS_CACHE:
        _TTS_CACHE.move_to_end(key)
        audio, media = _TTS_CACHE[key]
        return Response(audio, media_type=media)
    async with httpx.AsyncClient(timeout=60) as client:
        try:
            res = await client.post(
                settings.tts_url,
                json={
                    "model": settings.tts_model,
                    "input": req.text,
                    "voice": voice,
                    "speed": req.speed,
                    "response_format": req.format,
                },
            )
            res.raise_for_status()
        except httpx.HTTPError as exc:
            raise HTTPException(503, "La voz del servidor falló.") from exc
    media = _MEDIA[req.format]
    _TTS_CACHE[key] = (res.content, media)
    if len(_TTS_CACHE) > _TTS_CACHE_MAX:
        _TTS_CACHE.popitem(last=False)
    return Response(res.content, media_type=media)
