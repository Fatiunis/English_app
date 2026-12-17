"""Cliente para cualquier modelo con API compatible con OpenAI, con respaldo automático."""

import json
import logging
import re
from dataclasses import dataclass

import httpx

from .config import Settings

log = logging.getLogger(__name__)


@dataclass
class Provider:
    base_url: str
    model: str
    api_key: str


class LLMUnavailable(Exception):
    pass


class LLMClient:
    def __init__(self, settings: Settings, transport: httpx.AsyncBaseTransport | None = None):
        self.providers = [Provider(settings.llm_base_url, settings.llm_model, settings.llm_api_key)]
        if settings.llm_fallback_base_url and settings.llm_fallback_model:
            self.providers.append(
                Provider(
                    settings.llm_fallback_base_url,
                    settings.llm_fallback_model,
                    settings.llm_fallback_api_key,
                )
            )
        self.timeout = settings.llm_timeout_seconds
        self.transport = transport

    async def chat(self, messages: list[dict], *, json_mode: bool = False) -> str:
        last_error: Exception | None = None
        for p in self.providers:
            body: dict = {"model": p.model, "messages": messages, "temperature": 0.4}
            if json_mode:
                body["response_format"] = {"type": "json_object"}
            try:
                async with httpx.AsyncClient(timeout=self.timeout, transport=self.transport) as client:
                    res = await client.post(
                        f"{p.base_url.rstrip('/')}/chat/completions",
                        headers={"Authorization": f"Bearer {p.api_key}"},
                        json=body,
                    )
                res.raise_for_status()
                return res.json()["choices"][0]["message"]["content"]
            except (httpx.HTTPError, KeyError, IndexError, ValueError) as exc:
                log.warning("Proveedor %s falló: %s", p.base_url, exc)
                last_error = exc
        raise LLMUnavailable(str(last_error))

    async def chat_json(self, messages: list[dict]) -> dict:
        """Pide una respuesta JSON; tolera texto alrededor o bloques ```json."""
        raw = await self.chat(messages, json_mode=True)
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
        value = json.loads(text[start : end + 1])
    if not isinstance(value, dict):
        raise ValueError("La respuesta del modelo no es un objeto JSON.")
    return value
