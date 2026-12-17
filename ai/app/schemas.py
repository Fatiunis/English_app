from typing import Literal

from pydantic import BaseModel, Field

Level = Literal["A1", "A2", "B1", "B2", "C1", "C2"]


class Correction(BaseModel):
    original: str
    corrected: str
    explanation_es: str = ""
    tag: str = "other"


class Turn(BaseModel):
    role: Literal["user", "tutor"]
    text: str = Field(max_length=5000)


class TutorRequest(BaseModel):
    level: Level = "A1"
    history: list[Turn] = Field(min_length=1, max_length=40)
    profile: dict | None = None


class TutorResponse(BaseModel):
    reply: str
    corrections: list[Correction] = []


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
