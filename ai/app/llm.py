"""Cliente para cualquier modelo con API compatible con OpenAI, con respaldo automático."""

import json
import logging
import re
import time
from dataclasses import dataclass

import httpx

from .config import Settings

log = logging.getLogger(__name__)


@dataclass
class Provider:
    base_url: str
    model: str
    api_key: str
    reasoning_effort: str = ""


class LLMUnavailable(Exception):
    pass


def providers_for(settings: Settings, role: str = "tutor") -> list[Provider]:
    """Orden de proveedores. Para calificar ("grader") va primero el modelo calificador, si hay."""
    main = Provider(settings.llm_base_url, settings.llm_model, settings.llm_api_key, settings.llm_reasoning_effort)
    out = [main]
    if settings.llm_fallback_base_url and settings.llm_fallback_model:
        out.append(
            Provider(
                settings.llm_fallback_base_url,
                settings.llm_fallback_model,
                settings.llm_fallback_api_key,
                settings.llm_fallback_reasoning_effort,
            )
        )
    if role == "grader" and settings.llm_grader_base_url and settings.llm_grader_model:
        out.insert(
            0,
            Provider(
                settings.llm_grader_base_url,
                settings.llm_grader_model,
                settings.llm_grader_api_key,
                settings.llm_grader_reasoning_effort,
            ),
        )
    return out


class LLMClient:
    def __init__(
        self,
        settings: Settings,
        transport: httpx.AsyncBaseTransport | None = None,
        role: str = "tutor",
    ):
        self.providers = providers_for(settings, role)
        self.timeout = settings.llm_timeout_seconds
        self.transport = transport
        self.last_provider: str = ""
        self.last_seconds: float = 0.0

    async def chat(self, messages: list[dict], *, json_mode: bool = False, temperature: float = 0.4) -> str:
        last_error: Exception | None = None
        for p in self.providers:
            body: dict = {"model": p.model, "messages": messages, "temperature": temperature}
            if json_mode:
                body["response_format"] = {"type": "json_object"}
            if p.reasoning_effort:
                body["reasoning_effort"] = p.reasoning_effort
            started = time.monotonic()
            try:
                async with httpx.AsyncClient(timeout=self.timeout, transport=self.transport) as client:
                    res = await client.post(
                        f"{p.base_url.rstrip('/')}/chat/completions",
                        headers={"Authorization": f"Bearer {p.api_key}"},
                        json=body,
                    )
                res.raise_for_status()
                content = res.json()["choices"][0]["message"]["content"]
                if not isinstance(content, str):
                    raise ValueError("Respuesta vacía del modelo.")
                self.last_provider = p.model
                self.last_seconds = time.monotonic() - started
                return content
            except (httpx.HTTPError, KeyError, IndexError, ValueError, TypeError) as exc:
                log.warning("Proveedor %s (%s) falló: %s", p.base_url, p.model, exc)
                last_error = exc
        raise LLMUnavailable(str(last_error))

    async def chat_json(self, messages: list[dict], *, temperature: float = 0.4) -> dict:
        """Pide una respuesta JSON; tolera texto alrededor o bloques ```json."""
        raw = await self.chat(messages, json_mode=True, temperature=temperature)
        return parse_json_loose(raw)


_THINK = re.compile(r"<think>.*?</think>", re.DOTALL)


def parse_json_loose(raw: str) -> dict:
    text = _THINK.sub("", raw).strip()
    if text.startswith("```"):
        text = text.strip("`")
        text = text.removeprefix("json").strip()
    try:
        value = json.loads(text)
    except json.JSONDecodeError:
        start, end = text.find("{"), text.rfind("}")
        if start == -1 or end <= start:
            raise ValueError("La respuesta del modelo no es JSON.")
        try:
            value = json.loads(text[start : end + 1])
        except json.JSONDecodeError as exc:
            raise ValueError("La respuesta del modelo no es JSON.") from exc
    if not isinstance(value, dict):
        raise ValueError("La respuesta del modelo no es un objeto JSON.")
    return value
