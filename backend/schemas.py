from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field


class ChatInput(BaseModel):
    message: str = Field(..., min_length=1)


class DeepSeekKeyInput(BaseModel):
    api_key: str = Field(..., min_length=1, max_length=512)


class ConstraintsAnalysis(BaseModel):
    important_constraints: list[str]
    what_they_imply: list[str]
    can_brute_force_pass: str


class BruteForceAnalysis(BaseModel):
    approach: str
    time_complexity: str
    why_it_passes_or_fails: str


class IdeaDiagnosis(BaseModel):
    user_idea: str
    classification: str
    what_was_good: str
    why_it_fell_short: str
    better_next_step: str


class Metacognition(BaseModel):
    missed_checkpoint: str
    better_question: str
    key_observation: str
    why_first_instinct: str
    thinking_correction: str


class Hint(BaseModel):
    level: int
    hint: str


class CoachingResponse(BaseModel):
    title: str = ""
    summary: str
    constraints_analysis: ConstraintsAnalysis
    brute_force_analysis: BruteForceAnalysis
    idea_diagnosis: list[IdeaDiagnosis]
    metacognition: Metacognition
    hints: list[Hint]
    what_to_improve: list[str]


class SaveEntryRequest(BaseModel):
    message: str
    response: CoachingResponse


class SavedEntry(BaseModel):
    id: str
    saved_at: datetime
    message: str
    response: CoachingResponse


class EntrySummary(BaseModel):
    id: str
    saved_at: datetime
    title: str
    summary: str
    preview: str


def model_dump_compat(model: BaseModel) -> dict:
    if hasattr(model, "model_dump"):
        return model.model_dump()
    return model.dict()


def model_dump_json_compat(model: BaseModel, *, indent: int | None = None) -> str:
    if hasattr(model, "model_dump_json"):
        kwargs = {"indent": indent} if indent is not None else {}
        return model.model_dump_json(**kwargs)
    return model.json(indent=indent)


def validate_coaching_response(payload: str) -> CoachingResponse:
    if hasattr(CoachingResponse, "model_validate_json"):
        return CoachingResponse.model_validate_json(payload)
    return CoachingResponse.parse_raw(payload)
