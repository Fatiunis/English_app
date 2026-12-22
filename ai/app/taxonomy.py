"""Lista cerrada de tipos de error típicos de hispanohablantes (v0, del hilo del método).

Cada corrección que devuelve el servicio lleva uno de estos ids en `tag`, que es lo que
la app guarda en `error_log.tag`. Si el modelo inventa otro, se traduce al más cercano.
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class ErrorType:
    id: str
    area: str  # pronunciation | grammar | vocabulary | spelling
    name_es: str
    hint: str  # descripción corta en inglés para el modelo


ERROR_TYPES: dict[str, ErrorType] = {
    e.id: e
    for e in [
        ErrorType("PRON_VOWEL_LENGTH", "pronunciation", "Vocales largas y cortas (ship/sheep)", "long vs short vowel"),
        ErrorType("PRON_B_V", "pronunciation", "B y V suenan igual", "b and v pronounced the same"),
        ErrorType("PRON_TH", "pronunciation", "TH como t, d o s", "th said as t, d or s"),
        ErrorType("PRON_EPENTHETIC_E", "pronunciation", "E antes de s inicial (estudent)", "extra e before initial s"),
        ErrorType("PRON_STRESS_RHYTHM", "pronunciation", "Acento o ritmo", "word stress or flat rhythm"),
        ErrorType("PRON_ED_ENDING", "pronunciation", "Terminación -ed", "-ed ending pronounced wrong"),
        ErrorType("GRAM_SUBJECT_OMISSION", "grammar", "Falta el sujeto (Is raining)", "missing subject"),
        ErrorType("GRAM_ADJ_ORDER", "grammar", "Adjetivo después del sustantivo", "adjective after noun / adjective order"),
        ErrorType(
            "GRAM_AUX_QUESTION_NEG", "grammar", "Preguntas y negaciones con do/does/did", "question or negative without do/does/did"
        ),
        ErrorType("GRAM_ARTICLE", "grammar", "Artículos de más o de menos", "missing or extra article"),
        ErrorType("GRAM_PREPOSITION", "grammar", "Preposiciones (in, on, at...)", "wrong preposition"),
        ErrorType("GRAM_PRONOUN_GENDER", "grammar", "He/she, his/her", "pronoun gender (he/she, his/her)"),
        ErrorType("GRAM_TENSE_CHOICE", "grammar", "Tiempo verbal", "wrong verb tense or verb form"),
        ErrorType("GRAM_VERB_PATTERN", "grammar", "Infinitivo, gerundio y patrones verbales", "infinitive/gerund or verb pattern"),
        ErrorType("GRAM_OTHER", "grammar", "Otro error gramatical", "other grammar mistake"),
        ErrorType("VOC_FALSE_FRIEND", "vocabulary", "Falso amigo (actually, embarrassed)", "false friend"),
        ErrorType("VOC_CONFUSED_VERB", "vocabulary", "Make/do, say/tell, borrow/lend", "confused verb pair (make/do, say/tell)"),
        ErrorType("VOC_LITERAL_TRANSLATION", "vocabulary", "Calco del español (I have 30 years)", "literal translation from Spanish"),
        ErrorType("VOC_WRONG_WORD", "vocabulary", "Palabra mal elegida", "other wrong word"),
        ErrorType("SPELL_ORTHOGRAPHY", "spelling", "Ortografía", "spelling"),
        ErrorType("SPELL_CAPITALIZATION", "spelling", "Mayúsculas (días, meses, idiomas)", "capitalization"),
    ]
}

# Etiquetas libres que los modelos suelen usar, y versiones anteriores del servicio.
_ALIASES = {
    "verb-tense": "GRAM_TENSE_CHOICE",
    "tense": "GRAM_TENSE_CHOICE",
    "verb-form": "GRAM_TENSE_CHOICE",
    "subject-verb-agreement": "GRAM_TENSE_CHOICE",
    "agreement": "GRAM_TENSE_CHOICE",
    "false-friend": "VOC_FALSE_FRIEND",
    "word-order": "GRAM_ADJ_ORDER",
    "article": "GRAM_ARTICLE",
    "preposition": "GRAM_PREPOSITION",
    "spelling": "SPELL_ORTHOGRAPHY",
    "capitalization": "SPELL_CAPITALIZATION",
    "vocabulary": "VOC_WRONG_WORD",
    "word-choice": "VOC_WRONG_WORD",
    "pronoun": "GRAM_PRONOUN_GENDER",
    "auxiliary": "GRAM_AUX_QUESTION_NEG",
    "question": "GRAM_AUX_QUESTION_NEG",
    "negation": "GRAM_AUX_QUESTION_NEG",
    "subject": "GRAM_SUBJECT_OMISSION",
    "missing-subject": "GRAM_SUBJECT_OMISSION",
    "gerund": "GRAM_VERB_PATTERN",
    "infinitive": "GRAM_VERB_PATTERN",
    "literal-translation": "VOC_LITERAL_TRANSLATION",
    "calque": "VOC_LITERAL_TRANSLATION",
    "collocation": "VOC_CONFUSED_VERB",
    "grammar": "GRAM_OTHER",
    "other": "GRAM_OTHER",
}

_AREA_DEFAULT = {
    "PRON": "PRON_STRESS_RHYTHM",
    "GRAM": "GRAM_OTHER",
    "VOC": "VOC_WRONG_WORD",
    "SPELL": "SPELL_ORTHOGRAPHY",
}


def normalize_tag(raw: object) -> str:
    """Devuelve siempre un id de la lista cerrada."""
    tag = str(raw or "").strip()
    upper = tag.upper().replace("-", "_").replace(" ", "_")
    if upper in ERROR_TYPES:
        return upper
    lower = tag.lower().replace("_", "-").replace(" ", "-")
    if lower in _ALIASES:
        return _ALIASES[lower]
    prefix = upper.split("_", 1)[0]
    return _AREA_DEFAULT.get(prefix, "GRAM_OTHER")


def area_of(tag: str) -> str:
    return ERROR_TYPES[normalize_tag(tag)].area


def prompt_list(include_pronunciation: bool = False) -> str:
    """La lista para las instrucciones del modelo: 'ID: descripción', una por línea."""
    return "\n".join(
        f"- {e.id}: {e.hint}"
        for e in ERROR_TYPES.values()
        if include_pronunciation or e.area != "pronunciation"
    )
