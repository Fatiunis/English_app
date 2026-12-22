import json

import httpx
import pytest
import respx
from fastapi.testclient import TestClient

from app.auth import current_user
from app.config import Settings, get_settings
from app.llm import parse_json_loose
from app.main import app

PRIMARY = "http://primary.test/v1"
FALLBACK = "http://fallback.test/v1"


def settings(**kw) -> Settings:
    base = dict(
        pb_url="http://pb.test",
        llm_base_url=PRIMARY,
        llm_model="m1",
        llm_fallback_base_url="",
        llm_fallback_model="",
        stt_url="",
        pronunciation_url="",
    )
    base.update(kw)
    return Settings(**base)


@pytest.fixture
def client():
    app.dependency_overrides[current_user] = lambda: "user123"
    app.dependency_overrides[get_settings] = lambda: settings()
    yield TestClient(app)
    app.dependency_overrides.clear()


def llm_answer(content: str) -> httpx.Response:
    return httpx.Response(200, json={"choices": [{"message": {"content": content}}]})


TUTOR_BODY = {"level": "A2", "history": [{"role": "user", "text": "Yesterday I go to the beach"}]}


def test_health(client):
    assert client.get("/health").json() == {"status": "ok"}


@respx.mock
def test_tutor_returns_reply_and_corrections(client):
    payload = {
        "reply": "Nice! What did you do at the beach?",
        "corrections": [
            {
                "original": "I go",
                "corrected": "I went",
                "explanation_es": "Para el pasado se usa 'went'.",
                "tag": "verb-tense",
            }
        ],
    }
    route = respx.post(f"{PRIMARY}/chat/completions").mock(return_value=llm_answer(json.dumps(payload)))
    res = client.post("/v1/tutor/reply", json=TUTOR_BODY)
    assert res.status_code == 200
    body = res.json()
    assert body["reply"].startswith("Nice!")
    # Las etiquetas libres se traducen a la lista cerrada.
    assert body["corrections"][0]["tag"] == "GRAM_TENSE_CHOICE"
    assert body["corrections"][0]["area"] == "grammar"
    sent = json.loads(route.calls[0].request.content)
    assert sent["model"] == "m1"
    assert "A2" in sent["messages"][0]["content"]


@respx.mock
def test_tutor_uses_fallback_when_primary_fails(client):
    app.dependency_overrides[get_settings] = lambda: settings(
        llm_fallback_base_url=FALLBACK, llm_fallback_model="m2"
    )
    respx.post(f"{PRIMARY}/chat/completions").mock(return_value=httpx.Response(500))
    respx.post(f"{FALLBACK}/chat/completions").mock(
        return_value=llm_answer('{"reply": "Hi from fallback", "corrections": []}')
    )
    res = client.post("/v1/tutor/reply", json=TUTOR_BODY)
    assert res.status_code == 200
    assert res.json()["reply"] == "Hi from fallback"


@respx.mock
def test_tutor_503_when_all_providers_fail(client):
    respx.post(f"{PRIMARY}/chat/completions").mock(side_effect=httpx.ConnectError("down"))
    res = client.post("/v1/tutor/reply", json=TUTOR_BODY)
    assert res.status_code == 503


@respx.mock
def test_tutor_tolerates_plain_text(client):
    respx.post(f"{PRIMARY}/chat/completions").mock(return_value=llm_answer("Great, tell me more!"))
    res = client.post("/v1/tutor/reply", json=TUTOR_BODY)
    assert res.status_code == 200
    assert res.json() == {"reply": "Great, tell me more!", "corrections": [], "goals_met": []}


@respx.mock
def test_writing_feedback_clamps_score(client):
    respx.post(f"{PRIMARY}/chat/completions").mock(
        return_value=llm_answer(
            '```json\n{"corrected_text": "I went home.", "score": 7, "corrections": [], "comment_es": "Bien"}\n```'
        )
    )
    res = client.post("/v1/writing/feedback", json={"level": "A1", "text": "I go home."})
    assert res.status_code == 200
    assert res.json()["score"] == 1.0


def test_speech_503_when_not_configured(client):
    res = client.post("/v1/speech/transcribe", files={"audio": ("a.wav", b"RIFF", "audio/wav")})
    assert res.status_code == 503


@respx.mock
def test_speech_forwards_to_whisper(client):
    app.dependency_overrides[get_settings] = lambda: settings(stt_url="http://whisper.test/inference")
    respx.post("http://whisper.test/inference").mock(
        return_value=httpx.Response(200, json={"text": " hello world "})
    )
    res = client.post("/v1/speech/transcribe", files={"audio": ("a.wav", b"RIFF....", "audio/wav")})
    assert res.json() == {"text": "hello world"}


def test_requires_session():
    app.dependency_overrides.clear()
    app.dependency_overrides[get_settings] = lambda: settings()
    res = TestClient(app).post("/v1/tutor/reply", json=TUTOR_BODY)
    app.dependency_overrides.clear()
    assert res.status_code == 401


@respx.mock
def test_session_checked_against_pocketbase():
    app.dependency_overrides.clear()
    app.dependency_overrides[get_settings] = lambda: settings()
    respx.post("http://pb.test/api/collections/users/auth-refresh").mock(return_value=httpx.Response(401))
    res = TestClient(app).post(
        "/v1/tutor/reply", json=TUTOR_BODY, headers={"Authorization": "bad-token"}
    )
    app.dependency_overrides.clear()
    assert res.status_code == 401


def test_parse_json_loose_strips_thinking():
    assert parse_json_loose('<think>hmm</think>\n{"a": 1}') == {"a": 1}
    assert parse_json_loose('Sure! {"a": 2} hope it helps') == {"a": 2}
