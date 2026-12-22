from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuración por variables de entorno (ver .env.example en la raíz y docs/ia.md)."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # PocketBase, para validar la sesión del alumno.
    pb_url: str = "http://pocketbase:8090"

    # Modelo de lenguaje principal (cualquier API compatible con OpenAI: Ollama, llama.cpp, Groq...).
    llm_base_url: str = "http://ollama:11434/v1"
    llm_model: str = "qwen3.5:4b"
    llm_api_key: str = "ollama"
    # "none" apaga el modo de razonamiento de Qwen en Ollama: responde mucho más rápido.
    llm_reasoning_effort: str = "none"

    # Respaldo opcional, misma interfaz. Vacío = sin respaldo.
    llm_fallback_base_url: str = ""
    llm_fallback_model: str = ""
    llm_fallback_api_key: str = ""
    llm_fallback_reasoning_effort: str = "low"

    # Modelo para calificar (prueba de nivel y escritura). Vacío = se usa el principal.
    # Ejemplo: Groq con openai/gpt-oss-120b, o qwen3:8b en Ollama.
    llm_grader_base_url: str = ""
    llm_grader_model: str = ""
    llm_grader_api_key: str = ""
    llm_grader_reasoning_effort: str = "low"

    llm_timeout_seconds: float = 60.0

    # Servicios de voz. Vacío = la función responde 503 y la app usa su alternativa.
    stt_url: str = ""  # whisper.cpp server, ruta /inference
    pronunciation_url: str = ""  # OpenPronounce, ruta /pronunciation
    tts_url: str = ""  # Kokoro-FastAPI, ruta /v1/audio/speech
    tts_model: str = "kokoro"
    tts_voice: str = "af_heart"


@lru_cache
def get_settings() -> Settings:
    return Settings()
