"""Pruebas de las funciones del tutor: lista de errores, prueba de nivel, textos por nivel y voz."""

import json

import httpx
import pytest
import respx
from fastapi.testclient import TestClient

from app import main as main_mod
from app import pronunciation, prompts, taxonomy, vocab
from app.auth import current_user
from app.config import get_settings
from app.main import app

from .test_api import PRIMARY, llm_answer, settings

GRADER = "http://grader.test/v1"


@pytest.fixture
def client():
    app.dependency_overrides[current_user] = lambda: "user123"
    app.dependency_overrides[get_settings] = lambda: settings()
    main_mod._TTS_CACHE.clear()
    yield TestClient(app)
    app.dependency_overrides.clear()


def use(**kw):
    app.dependency_overrides[get_settings] = lambda: settings(**kw)


# ---------- Lista de errores ----------


def test_taxonomy_has_the_21_ids_of_the_method():
    assert len(taxonomy.ERROR_TYPES) == 21
    assert {e.area for e in taxonomy.ERROR_TYPES.values()} == {"pronunciation", "grammar", "vocabulary", "spelling"}


@pytest.mark.parametrize(
    "raw,expected",
    [
        ("GRAM_ARTICLE", "GRAM_ARTICLE"),
        ("gram_article", "GRAM_ARTICLE"),
        ("false-friend", "VOC_FALSE_FRIEND"),
        ("Verb Tense", "GRAM_TENSE_CHOICE"),
        ("VOC_SOMETHING_NEW", "VOC_WRONG_WORD"),
        ("SPELL_TYPO", "SPELL_ORTHOGRAPHY"),
        ("", "GRAM_OTHER"),
        (None, "GRAM_OTHER"),
        ("nonsense", "GRAM_OTHER"),
    ],
)
def test_normalize_tag(raw, expected):
    assert taxonomy.normalize_tag(raw) == expected


def test_tutor_prompt_follows_the_method():
    a1 = prompts.tutor_system("A1.2", {"frequent_errors": ["GRAM_SUBJECT_OMISSION"], "interests": ["fútbol"]})
    assert "A1.2" in a1 and "Spanish" in a1
    assert "GRAM_AUX_QUESTION_NEG" in a1 and "PRON_TH" not in a1
    assert "missing subject" in a1 and "fútbol" in a1
    b2 = prompts.tutor_system("B2", None, goal="talk about travel", target_words=["luggage"])
    assert "Never use Spanish" in b2 and "luggage" in b2 and "travel" in b2


@respx.mock
def test_tutor_sends_goal_and_limits_corrections(client):
    corrections = [{"original": f"x{i}", "corrected": f"y{i}", "tag": "GRAM_OTHER"} for i in range(6)]
    corrections.append({"original": "same", "corrected": "same", "tag": "GRAM_OTHER"})
    route = respx.post(f"{PRIMARY}/chat/completions").mock(
        return_value=llm_answer(json.dumps({"reply": "Ok!", "corrections": corrections}))
    )
    res = client.post(
        "/v1/tutor/reply",
        json={
            "level": "A2.1",
            "history": [{"role": "user", "text": "hi"}],
            "goal": "order food",
            "target_words": ["menu"],
        },
    )
    assert res.status_code == 200
    assert len(res.json()["corrections"]) == 3
    sent = json.loads(route.calls[0].request.content)
    assert "order food" in sent["messages"][0]["content"]
    assert sent["reasoning_effort"] == "none"
    assert sent["response_format"] == {"type": "json_object"}


def test_tutor_rejects_unknown_level(client):
    res = client.post("/v1/tutor/reply", json={"level": "D1", "history": [{"role": "user", "text": "hi"}]})
    assert res.status_code == 422


@respx.mock
def test_tutor_empty_reply_is_502(client):
    respx.post(f"{PRIMARY}/chat/completions").mock(return_value=llm_answer('{"reply": "", "corrections": []}'))
    res = client.post("/v1/tutor/reply", json={"level": "A1", "history": [{"role": "user", "text": "hi"}]})
    assert res.status_code == 502


# ---------- Calificador y prueba de nivel ----------


@respx.mock
def test_writing_uses_grader_first(client):
    use(llm_grader_base_url=GRADER, llm_grader_model="big")
    grader = respx.post(f"{GRADER}/chat/completions").mock(
        return_value=llm_answer('{"corrected_text": "I am 30.", "score": 0.5, "corrections": [], "comment_es": "Bien"}')
    )
    primary = respx.post(f"{PRIMARY}/chat/completions")
    res = client.post("/v1/writing/feedback", json={"level": "A1", "text": "I have 30 years."})
    assert res.status_code == 200
    assert grader.called and not primary.called
    assert json.loads(grader.calls[0].request.content)["model"] == "big"


@respx.mock
def test_grader_falls_back_to_primary(client):
    use(llm_grader_base_url=GRADER, llm_grader_model="big")
    respx.post(f"{GRADER}/chat/completions").mock(return_value=httpx.Response(429))
    respx.post(f"{PRIMARY}/chat/completions").mock(
        return_value=llm_answer('{"corrected_text": "Hi.", "score": 0.9, "corrections": []}')
    )
    res = client.post("/v1/writing/feedback", json={"level": "A1", "text": "Hi."})
    assert res.status_code == 200 and res.json()["score"] == 0.9


@respx.mock
def test_placement_grade_normalizes_levels(client):
    respx.post(f"{PRIMARY}/chat/completions").mock(
        return_value=llm_answer(
            json.dumps(
                {
                    "level": "b1+",
                    "confidence": 3,
                    "criteria": {"range": "B1", "accuracy": "a2", "coherence": "Z9", "task": "B1"},
                    "corrections": [{"original": "I have 30 years", "corrected": "I am 30", "tag": "calque"}],
                    "comment_es": "Buen trabajo",
                }
            )
        )
    )
    res = client.post(
        "/v1/placement/grade",
        json={"skill": "writing", "task": "Describe your family.", "answer": "My family is big and I have 30 years."},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["level"] == "B1"
    assert body["confidence"] == 1.0
    assert body["criteria"] == {"range": "B1", "accuracy": "A2", "task": "B1"}
    assert body["corrections"][0]["tag"] == "VOC_LITERAL_TRANSLATION"


def test_placement_too_short_answer_is_a1_without_llm(client):
    res = client.post("/v1/placement/grade", json={"skill": "speaking", "task": "Talk about you.", "answer": "Hello"})
    assert res.status_code == 200
    assert res.json()["level"] == "A1" and res.json()["confidence"] < 0.5


def test_placement_prompt_has_speaking_fluency():
    assert '"fluency"' in prompts.placement_system("speaking", "Talk about your day")
    assert '"task"' in prompts.placement_system("writing", "Write an email")


# ---------- Vocabulario y textos por nivel ----------


@pytest.mark.parametrize(
    "word,lemma,level",
    [
        ("went", "go", "A1"),
        ("children", "child", "A1"),
        ("studying", "study", "A1"),
        ("happier", "happy", "A1"),
        ("stopped", "stop", "A1"),
        ("reluctantly", "reluctantly", "C1"),
        ("qwzx", "qwzx", "unlisted"),
    ],
)
def test_lemma_and_level(word, lemma, level):
    assert vocab.lemma_and_level(word) == (lemma, level)


def test_coverage_ignores_names_and_counts_known_words():
    text = "Yesterday Maria went to London with her children. She didn't buy a souvenir."
    a1 = vocab.coverage(text, "A1")
    lemmas = {u["lemma"] for u in a1.unknown}
    assert "maria" not in lemmas and "london" not in lemmas
    assert "souvenir" in lemmas
    assert 0.8 < a1.coverage < 1
    learned = vocab.coverage(text, "A1", {"souvenir"})
    assert "souvenir" not in {u["lemma"] for u in learned.unknown}
    assert learned.coverage > a1.coverage


def test_coverage_rejects_bad_level():
    with pytest.raises(ValueError):
        vocab.coverage("hi", "Z1")


def test_text_check_endpoint(client):
    res = client.post("/v1/text/check", json={"level": "A1.1", "text": "I like dogs. They are reluctant."})
    assert res.status_code == 200
    body = res.json()
    assert body["total_words"] == 6
    assert [u["lemma"] for u in body["unknown"]] == ["reluctant"]


@respx.mock
def test_text_generate_retries_until_coverage(client):
    hard = {"title": "T", "text": "The ubiquitous ephemeral cat sleeps.", "glossary": []}
    easy = {"title": "T", "text": "The big cat sleeps in the sun.", "glossary": [{"word": "sun", "meaning_es": "sol"}]}
    route = respx.post(f"{PRIMARY}/chat/completions").mock(
        side_effect=[llm_answer(json.dumps(hard)), llm_answer(json.dumps(easy))]
    )
    res = client.post("/v1/text/generate", json={"level": "A1", "topic": "a cat", "words": 40})
    assert res.status_code == 200
    body = res.json()
    assert body["text"].startswith("The big cat")
    assert body["attempts"] == 2 and body["meets_target"] and body["coverage"] == 1.0
    second_prompt = json.loads(route.calls[1].request.content)["messages"][0]["content"]
    assert "ubiquitous" in second_prompt and "ephemeral" in second_prompt


@respx.mock
def test_text_generate_returns_best_attempt_when_target_not_met(client):
    texts = [
        "The ubiquitous ephemeral cat sleeps.",
        "The ubiquitous cat sleeps all day long.",
        "Ubiquitous ephemeral serendipity.",
    ]
    respx.post(f"{PRIMARY}/chat/completions").mock(
        side_effect=[llm_answer(json.dumps({"text": t})) for t in texts]
    )
    res = client.post("/v1/text/generate", json={"level": "A1", "topic": "a cat"})
    body = res.json()
    assert body["text"] == texts[1]
    assert body["attempts"] == 3 and not body["meets_target"]


@respx.mock
def test_text_simplify(client):
    respx.post(f"{PRIMARY}/chat/completions").mock(
        return_value=llm_answer(json.dumps({"title": "News", "text": "Many people like the new park."}))
    )
    res = client.post("/v1/text/simplify", json={"level": "A2", "text": "Numerous residents appreciate the park."})
    assert res.status_code == 200 and res.json()["meets_target"]


# ---------- Voz ----------

OPENPRONOUNCE_SAMPLE = {
    "score": 72.4,
    "scores": {"total": 72.4, "accuracy": 70, "fluency": 80.2, "prosodic": 65},
    "transcribe": "i think the ship is big",
    "reliable": True,
    "reasons": [],
    "differences": {
        "words": [
            {"word": "I", "mispronounced": False, "expected": "aɪ", "actual": "aɪ", "phones": []},
            {
                "word": "think",
                "mispronounced": True,
                "expected": "θɪŋk",
                "actual": "tɪŋk",
                "phones": [{"expected": "θ", "heard": "t"}, {"expected": "ɪ", "heard": "ɪ"}],
            },
            {
                "word": "sheep",
                "mispronounced": True,
                "expected": "ʃiːp",
                "actual": "ʃɪp",
                "phones": [{"expected": "ʃ", "heard": "ʃ"}, {"expected": "iː", "heard": "ɪ"}],
            },
            {
                "word": "very",
                "mispronounced": True,
                "expected": "vɛɹi",
                "actual": "bɛɹi",
                "phones": [{"expected": "v", "heard": "b"}],
            },
            {"word": "big", "missing": True, "mispronounced": True, "expected": "bɪɡ", "phones": []},
        ]
    },
}


def test_pronunciation_normalize_maps_spanish_speaker_errors():
    out = pronunciation.normalize(OPENPRONOUNCE_SAMPLE)
    assert out["score"] == 72.4
    assert out["scores"] == {"accuracy": 70.0, "fluency": 80.2, "prosody": 65.0}
    types = {w["word"]: w.get("type") for w in out["words"]}
    assert types["think"] == "PRON_TH"
    assert types["sheep"] == "PRON_VOWEL_LENGTH"
    assert types["very"] == "PRON_B_V"
    assert out["words"][-1]["missing"] and out["words"][0]["ok"]
    assert {t["type"] for t in out["tips"]} == {"PRON_TH", "PRON_VOWEL_LENGTH", "PRON_B_V"}
    assert all(t["tip_es"] for t in out["tips"])


@pytest.mark.parametrize(
    "word,phones,expected",
    [
        ("student", [{"expected": "s", "heard": "ɛ"}], "PRON_EPENTHETIC_E"),
        ("worked", [{"expected": "w", "heard": "w"}, {"expected": "t", "heard": "ɪd"}], "PRON_ED_ENDING"),
        ("banana", [{"expected": "ə", "heard": "a"}], "PRON_STRESS_RHYTHM"),
        ("seat", [{"expected": "iː", "heard": "i"}], "PRON_VOWEL_LENGTH"),
    ],
)
def test_classify_word(word, phones, expected):
    assert pronunciation.classify_word(word, phones) == expected


@respx.mock
def test_pronunciation_endpoint_calls_openpronounce(client):
    use(pronunciation_url="http://pron.test/pronunciation")
    route = respx.post("http://pron.test/pronunciation").mock(
        return_value=httpx.Response(200, json=OPENPRONOUNCE_SAMPLE)
    )
    res = client.post(
        "/v1/speech/pronunciation",
        files={"audio": ("a.wav", b"RIFF....", "audio/wav")},
        data={"expected_text": "I think the sheep is very big"},
    )
    assert res.status_code == 200
    assert res.json()["tips"]
    body = route.calls[0].request.content
    assert b'name="expected_text"' in body and b'name="file"' in body and b'name="lang"' in body


def test_pronunciation_503_when_not_configured(client):
    res = client.post(
        "/v1/speech/pronunciation",
        files={"audio": ("a.wav", b"RIFF", "audio/wav")},
        data={"expected_text": "hello"},
    )
    assert res.status_code == 503


def test_audio_too_big_is_413(client):
    use(stt_url="http://whisper.test/inference")
    big = b"0" * (main_mod.MAX_AUDIO_BYTES + 1)
    res = client.post("/v1/speech/transcribe", files={"audio": ("a.wav", big, "audio/wav")})
    assert res.status_code == 413


@respx.mock
def test_tts_proxies_kokoro_and_caches(client):
    use(tts_url="http://kokoro.test/v1/audio/speech")
    route = respx.post("http://kokoro.test/v1/audio/speech").mock(
        return_value=httpx.Response(200, content=b"ID3audio", headers={"content-type": "audio/mpeg"})
    )
    body = {"text": "Hello, how are you?", "speed": 0.8}
    first = client.post("/v1/speech/tts", json=body)
    second = client.post("/v1/speech/tts", json=body)
    assert first.status_code == 200 and first.content == b"ID3audio"
    assert first.headers["content-type"] == "audio/mpeg"
    assert second.content == b"ID3audio" and route.call_count == 1
    sent = json.loads(route.calls[0].request.content)
    assert sent == {"model": "kokoro", "input": "Hello, how are you?", "voice": "af_heart", "speed": 0.8, "response_format": "mp3"}


def test_tts_validates_speed(client):
    use(tts_url="http://kokoro.test/v1/audio/speech")
    assert client.post("/v1/speech/tts", json={"text": "hi", "speed": 3}).status_code == 422


def test_tts_503_when_not_configured(client):
    assert client.post("/v1/speech/tts", json={"text": "hi"}).status_code == 503


@respx.mock
def test_status_reports_each_service(client):
    use(tts_url="http://kokoro.test/v1/audio/speech", stt_url="http://whisper.test/inference")
    respx.get(f"{PRIMARY}/models").mock(return_value=httpx.Response(200, json={"data": []}))
    respx.get("http://kokoro.test/health").mock(return_value=httpx.Response(200))
    respx.get("http://whisper.test/").mock(side_effect=httpx.ConnectError("down"))
    res = client.get("/v1/status")
    assert res.json() == {"llm": True, "llm_fallback": None, "stt": False, "pronunciation": None, "tts": True}


# ---------- Script de evaluación ----------


@respx.mock
def test_eval_script_scores_cases():
    import asyncio

    from app.llm import LLMClient
    from scripts import evaluar_tutor as ev

    cases = ev.load_cases()
    assert len(cases) >= 20 and all(set(c) >= {"id", "level", "text", "expected"} for c in cases)

    answers = iter(
        [
            '{"reply": "You went!", "corrections": [{"original": "go", "corrected": "went", "tag": "GRAM_TENSE_CHOICE"}]}',
            '{"reply": "Nice!", "corrections": [{"original": "a", "corrected": "b", "tag": "GRAM_ARTICLE"}]}',
        ]
    )
    respx.post(f"{PRIMARY}/chat/completions").mock(side_effect=lambda req: llm_answer(next(answers)))
    llm = LLMClient(settings())
    good = asyncio.run(ev.run_case(llm, cases[0]))
    false_alarm = asyncio.run(ev.run_case(llm, {"id": "ok", "level": "A2", "text": "Fine.", "expected": []}))
    assert good["hit"] and good["json"]
    assert not false_alarm["hit"]
    md = ev.report("m1", [good, false_alarm], [{"level": "A1", "seconds": 1.0, "coverage": 0.97, "unknown": []}])
    assert "Etiqueta esperada encontrada: 1/1" in md and "sin falsas alarmas: 0/1" in md


@respx.mock
def test_generar_audios_skips_existing(tmp_path):
    from scripts.generar_audios import generate

    (tmp_path / "b.mp3").write_bytes(b"old")
    route = respx.post("http://kokoro.test/speech").mock(return_value=httpx.Response(200, content=b"new"))
    items = [{"id": "a", "text": "Hi", "speed": 0.8}, {"id": "b", "text": "Bye"}]
    with httpx.Client() as c:
        made, skipped = generate(items, tmp_path, "http://kokoro.test/speech", "af_heart", 1.0, "mp3", c)
    assert (made, skipped) == (1, 1)
    assert (tmp_path / "a.mp3").read_bytes() == b"new"
    assert json.loads(route.calls[0].request.content)["speed"] == 0.8
    with pytest.raises(ValueError), httpx.Client() as c:
        generate([{"id": "../x", "text": "no"}], tmp_path, "http://kokoro.test/speech", "af_heart", 1.0, "mp3", c)


# ---------- Juegos de rol ----------

ROLEPLAY = {
    "persona": "You are Helen, a friendly waitress at a diner in Chicago. Keep answers short.",
    "scenario": "Estás en un restaurante y quieres pedir comida.",
    "goals": ["Saludar", "Pedir una bebida", "Pedir la cuenta"],
}


def test_roleplay_prompt_has_persona_and_numbered_goals():
    from app.schemas import Roleplay

    text = prompts.tutor_system("A2", None, roleplay=Roleplay(**ROLEPLAY))
    assert "Helen" in text and "restaurante" in text
    assert "0. Saludar" in text and "2. Pedir la cuenta" in text
    assert '"goals_met"' in text and "private English tutor" not in text
    no_goals = prompts.tutor_system("A2", None, roleplay=Roleplay(persona="You are Kim.", scenario="Una tienda."))
    assert "Kim" in no_goals and "goals_met" not in no_goals
    assert "goals_met" not in prompts.tutor_system("A2", None)


@respx.mock
def test_roleplay_returns_valid_goals_met(client):
    route = respx.post(f"{PRIMARY}/chat/completions").mock(
        return_value=llm_answer(
            '{"reply": "Hi hon, what can I get you?", "corrections": [], "goals_met": [0, 1, 1, 7, -1, "x", true]}'
        )
    )
    res = client.post(
        "/v1/tutor/reply",
        json={"level": "A2", "history": [{"role": "user", "text": "Hello! A coffee please"}], "roleplay": ROLEPLAY},
    )
    assert res.status_code == 200
    assert res.json()["goals_met"] == [0, 1]
    assert "Helen" in json.loads(route.calls[0].request.content)["messages"][0]["content"]


@respx.mock
def test_without_roleplay_goals_met_is_empty(client):
    respx.post(f"{PRIMARY}/chat/completions").mock(
        return_value=llm_answer('{"reply": "Hi", "corrections": [], "goals_met": [0]}')
    )
    res = client.post("/v1/tutor/reply", json={"level": "A1", "history": [{"role": "user", "text": "hi"}]})
    assert res.json()["goals_met"] == []


def test_roleplay_limits_goals(client):
    bad = dict(ROLEPLAY, goals=[f"g{i}" for i in range(7)])
    res = client.post("/v1/tutor/reply", json={"level": "A1", "history": [{"role": "user", "text": "hi"}], "roleplay": bad})
    assert res.status_code == 422
