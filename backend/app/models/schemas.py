from typing import Literal, Optional
from pydantic import BaseModel, Field

LanguageCode = Literal["en", "hi", "es"]
SourceLanguageInput = Literal["en", "hi", "es", "auto"]


class LandmarkPoint(BaseModel):
    x: float
    y: float
    z: float = 0.0


class GestureRecognitionResponse(BaseModel):
    hand_detected: bool
    hands_count: int = 0
    gesture_key: Optional[str] = None
    gesture_name: Optional[str] = None
    category: Optional[str] = None
    hands_required: Optional[int] = None
    sentence: Optional[str] = None
    translations: Optional[dict[str, str]] = None
    confidence: Optional[float] = None
    handedness: Optional[str] = None
    landmarks: list[LandmarkPoint] = Field(default_factory=list)
    hands_landmarks: list[list[LandmarkPoint]] = Field(default_factory=list)
    finger_states: Optional[dict[str, float]] = None
    processing_ms: float = 0.0
    status_message: str


class RecognizeFrameRequest(BaseModel):
    image_base64: str = Field(..., min_length=10)
    language: LanguageCode = "en"


class ClassifyLandmarksRequest(BaseModel):
    landmarks: list[LandmarkPoint] = Field(..., min_length=21, max_length=21)
    second_hand_landmarks: Optional[list[LandmarkPoint]] = Field(
        default=None, min_length=21, max_length=21
    )
    handedness: Optional[str] = None
    presence_score: float = Field(default=1.0, ge=0.0, le=1.0)
    second_presence_score: float = Field(default=1.0, ge=0.0, le=1.0)
    language: LanguageCode = "en"


class TranslateRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=2000)
    target_language: LanguageCode
    source_language: Optional[SourceLanguageInput] = None


class TranslateResponse(BaseModel):
    original_text: str
    translated_text: str
    translated: bool = True
    source_language: Optional[str] = None
    target_language: LanguageCode
    method: str
    is_verified_phrase: bool
    note: Optional[str] = None


class TTSRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=1000)
    language: LanguageCode = "en"
    slow: bool = False


class CreateRoomRequest(BaseModel):
    host_name: str = Field(default="Host", min_length=1, max_length=50)


class CreateRoomResponse(BaseModel):
    room_id: str
    created_at: str
    max_participants: int


class ParticipantSummary(BaseModel):
    client_id: str
    name: str
    language: LanguageCode
    mic_enabled: bool
    camera_enabled: bool


class RoomInfoResponse(BaseModel):
    room_id: str
    exists: bool
    participant_count: int
    max_participants: int
    is_full: bool
    participants: list[ParticipantSummary] = Field(default_factory=list)
