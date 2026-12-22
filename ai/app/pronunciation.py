"""Convierte la respuesta de OpenPronounce en un formato fijo para la app, con consejos
en español ligados a los tipos de error PRON_* de la lista cerrada."""

from .taxonomy import ERROR_TYPES

_SHORT_LONG = {("i", "ɪ"), ("u", "ʊ"), ("ɑ", "ʌ"), ("æ", "ɛ"), ("ɔ", "ɑ")}
_TH = {"θ", "ð"}
_TH_SUBS = {"t", "d", "s", "z", "f", "v", "t̪", "d̪"}
_BV = {"b", "v", "β"}

TIPS_ES = {
    "PRON_VOWEL_LENGTH": "Cuida la vocal: en inglés hay vocales largas (sheep) y cortas (ship) que cambian la palabra.",
    "PRON_B_V": "La v se dice con los dientes de arriba sobre el labio de abajo; la b, juntando los labios.",
    "PRON_TH": "Para la th, pon la punta de la lengua entre los dientes y sopla suave.",
    "PRON_EPENTHETIC_E": "No digas una 'e' antes de la s: empieza directo con el sonido sss (s-tudent).",
    "PRON_STRESS_RHYTHM": "Marca más la sílaba fuerte y deja las demás cortas, como un ritmo.",
    "PRON_ED_ENDING": "La terminación -ed suena /t/, /d/ o /ɪd/; casi nunca se dice 'ed' completo.",
}


def _base(phone: str | None) -> str:
    return (phone or "").replace("ː", "").replace("ˈ", "").replace("ˌ", "").strip()


def classify_word(word: str, phones: list[dict]) -> str:
    """Elige el tipo PRON_* más probable para una palabra mal pronunciada."""
    w = word.lower().strip(".,!?;:\"'")
    for p in phones:
        if (p.get("expected") or "") == (p.get("heard") or ""):
            continue
        exp, heard = _base(p.get("expected")), _base(p.get("heard"))
        if exp == heard and exp:
            return "PRON_VOWEL_LENGTH"  # solo cambió la duración (iː -> i)
        if exp in _TH and heard in _TH_SUBS:
            return "PRON_TH"
        if {exp, heard} <= _BV and exp != heard:
            return "PRON_B_V"
        if (exp, heard) in _SHORT_LONG or (heard, exp) in _SHORT_LONG:
            return "PRON_VOWEL_LENGTH"
    if len(w) > 2 and w[0] == "s" and w[1] not in "aeiouy":
        first = _base(phones[0].get("heard")) if phones else ""
        if first in {"e", "ɛ", "ə"} or not phones or not phones[0].get("expected"):
            return "PRON_EPENTHETIC_E"
    if w.endswith("ed") and phones and _base(phones[-1].get("expected")) != _base(phones[-1].get("heard")):
        return "PRON_ED_ENDING"
    return "PRON_STRESS_RHYTHM"


def normalize(raw: dict) -> dict:
    """Respuesta de POST /pronunciation de OpenPronounce -> formato de la app."""
    scores = raw.get("scores") or {}
    diff = raw.get("differences") or {}
    words_in = diff.get("words") or diff.get("errors") or []

    words = []
    tips: dict[str, dict] = {}
    for w in words_in:
        bad = bool(w.get("mispronounced") or w.get("missing"))
        entry = {
            "word": w.get("word", ""),
            "ok": not bad,
            "missing": bool(w.get("missing")),
            "expected_ipa": w.get("expected"),
            "heard_ipa": w.get("actual") or w.get("heard"),
        }
        if bad and not entry["missing"]:
            kind = classify_word(entry["word"], w.get("phones") or [])
            entry["type"] = kind
            tip = tips.setdefault(kind, {"type": kind, "name_es": ERROR_TYPES[kind].name_es, "tip_es": TIPS_ES[kind], "words": []})
            tip["words"].append(entry["word"])
        words.append(entry)

    def num(key: str) -> float | None:
        value = scores.get(key)
        return round(float(value), 1) if isinstance(value, (int, float)) else None

    total = raw.get("score")
    return {
        "score": round(float(total), 1) if isinstance(total, (int, float)) else num("total"),
        "scores": {"accuracy": num("accuracy"), "fluency": num("fluency"), "prosody": num("prosodic")},
        "reliable": bool(raw.get("reliable", True)),
        "reasons": list(raw.get("reasons") or []),
        "heard": str(raw.get("transcribe") or ""),
        "words": words,
        "tips": list(tips.values()),
    }
