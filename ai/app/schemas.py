from typing import Annotated, Literal

from pydantic import BaseModel, Field, field_validator

from .taxonomy import area_of, normalize_tag

# Nivel MCER, con subnivel opcional del método (A1.1, A1.2 ... C1.2).
Level = Annotated[str, Field(pattern=r"^(A1|A2|B1|B2|C1|C2)(\.[12])?$")]
CefrLevel = Literal["A1", "A2", "B1", "B2", "C1", "C2"]


class Correction(BaseModel):
    original: str
    corrected: str
    explanation_es: str = ""
    # Id de la lista cerrada de errores (taxonomy.py). Se guarda tal cual en error_log.tag.
    tag: str = "GRAM_OTHER"
    # pronunciation | grammar | vocabulary | spelling, derivado del tag.
    area: str = "grammar"

    @field_validator("tag", mode="before")
    @classmethod
    def _tag(cls, v: object) -> str:
        return normalize_tag(v)

    def model_post_init(self, _ctx) -> None:
        self.area = area_of(self.tag)


class Turn(BaseModel):
    role: Literal["user", "tutor"]
    text: str = Field(max_length=5000)


class Roleplay(BaseModel):
    """Juego de rol de una lección: el tutor actúa como un personaje (Helen, Kim, Sam...)."""

    persona: str = Field(min_length=1, max_length=1500, description="El personaje y sus reglas, en inglés.")
    scenario: str = Field(min_length=1, max_length=1000, description="La situación, en español.")
    goals: list[str] = Field(default_factory=list, max_length=6, description="Metas del alumno, en español.")


class TutorRequest(BaseModel):
    level: Level = "A1"
    history: list[Turn] = Field(min_length=1, max_length=40)
    # interests, frequent_errors (ids de la lista), name
    profile: dict | None = None
    # Objetivo de la lección del día y palabras para reforzar (70/20/10 lo decide la app).
    goal: str | None = Field(default=None, max_length=300)
    target_words: list[str] = Field(default_factory=list, max_length=20)
    roleplay: Roleplay | None = None


class TutorResponse(BaseModel):
    reply: str
    corrections: list[Correction] = []
    # Con roleplay: índices (desde 0) de las metas que el alumno ya cumplió en la conversación.
    goals_met: list[int] = []


class WritingRequest(BaseModel):
    level: Level = "A1"
    text: str = Field(min_length=1, max_length=5000)


class WritingResponse(BaseModel):
    corrected_text: str
    score: float = Field(ge=0, le=1)
    corrections: list[Correction] = []
    comment_es: str = ""


class Transcript(BaseModel):
    text: str


class PlacementRequest(BaseModel):
    skill: Literal["writing", "speaking"]
    task: str = Field(min_length=1, max_length=1000, description="La consigna que vio el alumno.")
    answer: str = Field(max_length=5000, description="Lo que escribió o la transcripción de lo que dijo.")


class PlacementResponse(BaseModel):
    level: CefrLevel
    confidence: float = Field(ge=0, le=1)
    criteria: dict[str, CefrLevel] = {}
    corrections: list[Correction] = []
    comment_es: str = ""


class TextCheckRequest(BaseModel):
    level: Level
    text: str = Field(min_length=1, max_length=20000)
    known_words: list[str] = Field(default_factory=list, max_length=5000)


class UnknownWord(BaseModel):
    word: str
    lemma: str
    level: str


class TextCheckResponse(BaseModel):
    coverage: float
    total_words: int
    unknown: list[UnknownWord]
    by_level: dict[str, int]


class GlossaryItem(BaseModel):
    word: str
    meaning_es: str = ""


class TextGenerateRequest(BaseModel):
    level: Level
    kind: Literal["story", "dialogue", "article"] = "story"
    topic: str = Field(min_length=1, max_length=300)
    words: int = Field(default=120, ge=30, le=600)
    target_words: list[str] = Field(default_factory=list, max_length=15)
    known_words: list[str] = Field(default_factory=list, max_length=5000)
    min_coverage: float = Field(default=0.95, ge=0.5, le=1)


class TextSimplifyRequest(BaseModel):
    level: Level
    text: str = Field(min_length=1, max_length=8000)
    known_words: list[str] = Field(default_factory=list, max_length=5000)
    min_coverage: float = Field(default=0.95, ge=0.5, le=1)


class TextResponse(BaseModel):
    title: str = ""
    text: str
    glossary: list[GlossaryItem] = []
    coverage: float
    unknown: list[UnknownWord] = []
    attempts: int
    meets_target: bool


class TTSRequest(BaseModel):
    text: str = Field(min_length=1, max_length=2000)
    voice: str | None = Field(default=None, max_length=100)
    speed: float = Field(default=1.0, ge=0.5, le=1.5)
    format: Literal["mp3", "wav", "opus"] = "mp3"


class PronunciationWord(BaseModel):
    word: str
    ok: bool
    missing: bool = False
    expected_ipa: str | None = None
    heard_ipa: str | None = None
    type: str | None = None


class PronunciationTip(BaseModel):
    type: str
    name_es: str
    tip_es: str
    words: list[str]


class PronunciationScores(BaseModel):
    accuracy: float | None = None
    fluency: float | None = None
    prosody: float | None = None


class PronunciationResponse(BaseModel):
    score: float | None
    scores: PronunciationScores
    reliable: bool
    reasons: list[str] = []
    heard: str = ""
    words: list[PronunciationWord] = []
    tips: list[PronunciationTip] = []


class ServiceStatus(BaseModel):
    llm: bool
    llm_fallback: bool | None
    stt: bool | None
    pronunciation: bool | None
    tts: bool | None
