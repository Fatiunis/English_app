"""Nivel CEFR de cada palabra y cobertura de un texto, con las listas CEFR-J y Octanove.

Fuentes (ver app/data/LICENSE.md):
- CEFR-J Wordlist 1.5, Tono Laboratory, TUFS. Uso libre citando la fuente.
- Octanove Vocabulary Profile C1/C2 1.0, Octanove Labs. CC BY-SA 4.0.

El conteo lo hace este código, no el modelo: así la regla de 95-98 % de palabras
conocidas se cumple de verdad.
"""

import csv
import re
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path

LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"]
_RANK = {lvl: i for i, lvl in enumerate(LEVELS)}
UNLISTED = "unlisted"

DATA = Path(__file__).parent / "data"

# Verbos irregulares y formas comunes que la lematización por sufijos no resuelve.
_IRREGULAR = {
    "am": "be", "is": "be", "are": "be", "was": "be", "were": "be", "been": "be", "being": "be",
    "has": "have", "had": "have", "having": "have",
    "does": "do", "did": "do", "done": "do", "doing": "do",
    "went": "go", "gone": "go", "goes": "go",
    "said": "say", "says": "say", "made": "make", "got": "get", "gotten": "get",
    "knew": "know", "known": "know", "thought": "think", "took": "take", "taken": "take",
    "saw": "see", "seen": "see", "came": "come", "gave": "give", "given": "give",
    "found": "find", "told": "tell", "felt": "feel", "became": "become", "left": "leave",
    "brought": "bring", "began": "begin", "begun": "begin", "kept": "keep", "held": "hold",
    "wrote": "write", "written": "write", "stood": "stand", "heard": "hear", "meant": "mean",
    "met": "meet", "ran": "run", "paid": "pay", "sat": "sit", "spoke": "speak", "spoken": "speak",
    "lay": "lie", "led": "lead", "read": "read", "grew": "grow", "grown": "grow", "lost": "lose",
    "fell": "fall", "fallen": "fall", "sent": "send", "built": "build", "understood": "understand",
    "drew": "draw", "drawn": "draw", "broke": "break", "broken": "break", "spent": "spend",
    "rose": "rise", "risen": "rise", "drove": "drive", "driven": "drive", "bought": "buy",
    "wore": "wear", "worn": "wear", "chose": "choose", "chosen": "choose", "sought": "seek",
    "threw": "throw", "thrown": "throw", "caught": "catch", "dealt": "deal", "won": "win",
    "forgot": "forget", "forgotten": "forget", "sold": "sell", "fought": "fight", "ate": "eat",
    "eaten": "eat", "drank": "drink", "drunk": "drink", "slept": "sleep", "taught": "teach",
    "swam": "swim", "swum": "swim", "sang": "sing", "sung": "sing", "flew": "fly", "flown": "fly",
    "rode": "ride", "ridden": "ride", "woke": "wake", "woken": "wake", "hid": "hide",
    "hidden": "hide", "bit": "bite", "bitten": "bite", "shook": "shake", "shaken": "shake",
    "stole": "steal", "stolen": "steal", "froze": "freeze", "frozen": "freeze", "hung": "hang",
    "fed": "feed", "fled": "flee", "lent": "lend", "lit": "light", "slid": "slide", "struck": "strike",
    "swore": "swear", "sworn": "swear", "tore": "tear", "torn": "tear", "wept": "weep", "wound": "wind",
    "children": "child", "men": "man", "women": "woman", "people": "person", "feet": "foot",
    "teeth": "tooth", "mice": "mouse", "geese": "goose", "lives": "life", "wives": "wife",
    "knives": "knife", "leaves": "leaf", "halves": "half", "shelves": "shelf", "wolves": "wolf",
    "better": "good", "best": "good", "worse": "bad", "worst": "bad", "further": "far",
    "farther": "far", "more": "more", "most": "most", "less": "less", "least": "least",
    "me": "i", "my": "my", "mine": "mine", "him": "he", "her": "her", "us": "we", "them": "they",
    "an": "a", "n't": "not",
}

_CONTRACTIONS = {"can't": ["can", "not"], "won't": ["will", "not"], "shan't": ["shall", "not"]}
_SUFFIX_CLITICS = ("n't", "'s", "'re", "'ll", "'ve", "'d", "'m")

_WORD = re.compile(r"[A-Za-z]+(?:['’][A-Za-z]+)*")


@lru_cache
def word_levels() -> dict[str, str]:
    """Palabra en minúsculas -> nivel más bajo en que aparece."""
    out: dict[str, str] = {}

    def add(head: str, level: str) -> None:
        if level not in _RANK:
            return
        for variant in head.split("/"):
            w = variant.strip().lower()
            if not w:
                continue
            if w not in out or _RANK[level] < _RANK[out[w]]:
                out[w] = level

    for name in ("cefrj-vocabulary-profile-1.5.csv", "octanove-vocabulary-profile-c1c2-1.0.csv"):
        with open(DATA / name, newline="", encoding="utf-8") as f:
            for row in csv.DictReader(f):
                add(row["headword"], row["CEFR"].strip().upper())
    return out


def _candidates(w: str) -> list[str]:
    c = [w]
    if w in _IRREGULAR:
        c.append(_IRREGULAR[w])
    if w.endswith("ies") and len(w) > 4:
        c.append(w[:-3] + "y")
    if w.endswith("es") and len(w) > 3:
        c.append(w[:-2])
    if w.endswith("s") and len(w) > 2:
        c.append(w[:-1])
    if w.endswith("ied") and len(w) > 4:
        c.append(w[:-3] + "y")
    if w.endswith("ed") and len(w) > 3:
        base = w[:-2]
        c += [base, w[:-1]]
        if len(base) > 2 and base[-1] == base[-2]:
            c.append(base[:-1])
    if w.endswith("ing") and len(w) > 4:
        base = w[:-3]
        c += [base, base + "e"]
        if len(base) > 2 and base[-1] == base[-2]:
            c.append(base[:-1])
        if base.endswith("y"):
            c.append(base[:-1] + "ie")
    for suf in ("est", "er"):
        if w.endswith(suf) and len(w) > len(suf) + 2:
            base = w[: -len(suf)]
            c += [base, base + "e"]
            if base.endswith("i"):
                c.append(base[:-1] + "y")
            if len(base) > 2 and base[-1] == base[-2]:
                c.append(base[:-1])
    if w.endswith("ly") and len(w) > 4:
        c.append(w[:-2])
        if w.endswith("ily"):
            c.append(w[:-3] + "y")
    return c


def lemma_and_level(word: str) -> tuple[str, str]:
    """Busca la forma base de la palabra en las listas. Devuelve (lema, nivel o 'unlisted')."""
    w = word.lower().replace("’", "'")
    table = word_levels()
    best: tuple[str, str] | None = None
    for cand in _candidates(w):
        lvl = table.get(cand)
        if lvl and (best is None or _RANK[lvl] < _RANK[best[1]]):
            best = (cand, lvl)
            if cand == w:
                break
    return best or (w, UNLISTED)


def _split_clitics(token: str) -> list[str]:
    t = token.lower().replace("’", "'")
    if t in _CONTRACTIONS:
        return _CONTRACTIONS[t]
    for suf in _SUFFIX_CLITICS:
        if t.endswith(suf) and len(t) > len(suf):
            base = t[: -len(suf)]
            # 's y 'd son ambiguos; la palabra base es la que cuenta.
            return [base] if suf in ("'s", "'d") else [base, suf]
    return [t]


def base_level(level: str) -> str:
    """'A1.2' -> 'A1'."""
    lvl = level.split(".")[0].upper()
    if lvl not in _RANK:
        raise ValueError(f"Nivel desconocido: {level}")
    return lvl


@dataclass
class Coverage:
    total_words: int = 0
    known_words: int = 0
    coverage: float = 1.0
    unknown: list[dict] = field(default_factory=list)  # [{word, lemma, level}]
    by_level: dict[str, int] = field(default_factory=dict)


def coverage(text: str, level: str, known: set[str] | None = None) -> Coverage:
    """Porcentaje de palabras del texto que el alumno ya debería conocer.

    Cuenta como conocidas las de su nivel o menor, más las que la app sabe que aprendió
    (`known`, en forma base). Se ignoran números, nombres propios y siglas que no están en la lista.
    """
    student = _RANK[base_level(level)]
    known_set = {k.lower() for k in (known or set())}
    result = Coverage(by_level={lvl: 0 for lvl in LEVELS + [UNLISTED]})
    seen_unknown: set[str] = set()

    for m in _WORD.finditer(text):
        token = m.group(0)
        capitalized = token[0].isupper() and token.lower() != "i"
        if capitalized and lemma_and_level(token)[1] == UNLISTED:
            # Nombres propios y siglas (María, London, USA) no cuentan; 'Monday' sí, está en la lista.
            continue
        for part in _split_clitics(token):
            if part in _SUFFIX_CLITICS:
                part = {"n't": "not", "'re": "be", "'ll": "will", "'ve": "have", "'m": "be"}[part]
            lemma, lvl = lemma_and_level(part)
            result.total_words += 1
            result.by_level[lvl] += 1
            ok = lemma in known_set or part in known_set or (lvl != UNLISTED and _RANK[lvl] <= student)
            if ok:
                result.known_words += 1
            elif lemma not in seen_unknown:
                seen_unknown.add(lemma)
                result.unknown.append({"word": token, "lemma": lemma, "level": lvl})
    if result.total_words:
        result.coverage = round(result.known_words / result.total_words, 4)
    return result
