"""Pydantic request and response models for the API."""

from typing import Dict, Optional

from pydantic import BaseModel, Field


class ScanRecord(BaseModel):
    id: int
    patient_name: str
    date_of_birth: str
    patient_note: Optional[str] = None
    image_url: str
    predicted_label: str
    confidence: float
    probabilities: Dict[str, float]
    created_at: str
    override_label: Optional[str] = None
    override_note: Optional[str] = None
    override_at: Optional[str] = None
    has_override: bool = False


class OverrideRequest(BaseModel):
    override_label: str = Field(..., min_length=1)
    override_note: str = Field(..., min_length=1)


class AppConfig(BaseModel):
    labels: list[str]
    descriptions: Dict[str, str]
