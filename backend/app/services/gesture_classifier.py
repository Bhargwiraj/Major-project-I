"""Geometric 1-hand and 2-hand MediaPipe landmark classifier.

Supports 15 genuinely distinct, non-overlapping hand poses:
  11 One-Hand Gestures:
    OPEN_PALM, THUMBS_UP, THUMBS_DOWN, OK_SIGN, POINTING_UP,
    I_LOVE_YOU, CLOSED_FIST, CALL_ME, THREE_FINGERS, PINKY_UP, VICTORY
  4 Two-Hand Gestures:
    PRAYER_HANDS, DOUBLE_THUMBS_UP, DOUBLE_FIST, DOUBLE_VICTORY

Returns "Gesture not recognized" whenever hand(s) are detected in an
unsupported or ambiguous pose — never fabricates predictions.
"""

from dataclasses import dataclass
import math
from typing import Optional, Sequence

from app.models.schemas import LanguageCode, LandmarkPoint
from app.services.translation_service import (
    GESTURE_PHRASES,
    get_gesture_sentence,
    get_gesture_translations,
)


@dataclass
class ClassificationResult:
    gesture_key: Optional[str]
    gesture_name: Optional[str]
    category: Optional[str]
    hands_required: Optional[int]
    sentence: Optional[str]
    translations: Optional[dict[str, str]]
    confidence: Optional[float]
    finger_states: dict[str, float]
    status_message: str


def _clamp(val: float, low: float = 0.0, high: float = 1.0) -> float:
    return max(low, min(high, val))


def _dist2(a: LandmarkPoint, b: LandmarkPoint) -> float:
    return math.hypot(a.x - b.x, a.y - b.y)


def _cosine_2d(v1x: float, v1y: float, v2x: float, v2y: float) -> float:
    n1 = math.hypot(v1x, v1y)
    n2 = math.hypot(v2x, v2y)
    if n1 < 1e-6 or n2 < 1e-6:
        return 0.0
    return _clamp((v1x * v2x + v1y * v2y) / (n1 * n2), -1.0, 1.0)


def _finger_extension_score(
    lm: Sequence[LandmarkPoint],
    mcp: int,
    pip: int,
    dip: int,
    tip: int,
) -> float:
    """Compute continuous finger extension score in [0.0 (curled), 1.0 (extended)]."""
    wrist = lm[0]

    cos_pip = _cosine_2d(
        lm[pip].x - lm[mcp].x,
        lm[pip].y - lm[mcp].y,
        lm[tip].x - lm[pip].x,
        lm[tip].y - lm[pip].y,
    )
    cos_dip = _cosine_2d(
        lm[dip].x - lm[pip].x,
        lm[dip].y - lm[pip].y,
        lm[tip].x - lm[dip].x,
        lm[tip].y - lm[dip].y,
    )
    angle_score = _clamp((0.65 * cos_pip + 0.35 * cos_dip + 0.20) / 1.15)

    d_tip = _dist2(wrist, lm[tip])
    d_pip = max(_dist2(wrist, lm[pip]), 1e-5)
    d_mcp = max(_dist2(wrist, lm[mcp]), 1e-5)

    ratio_score = _clamp((d_tip / d_pip - 0.85) / 0.45)
    reach_score = _clamp((d_tip / d_mcp - 1.15) / 0.65)

    return round(0.42 * angle_score + 0.33 * ratio_score + 0.25 * reach_score, 4)


def _extract_hand_features(landmarks: Sequence[LandmarkPoint]) -> dict:
    palm_size = max(
        _dist2(landmarks[0], landmarks[9]),
        0.5 * (_dist2(landmarks[0], landmarks[5]) + _dist2(landmarks[0], landmarks[17])),
        1e-5,
    )

    index_ext = _finger_extension_score(landmarks, 5, 6, 7, 8)
    middle_ext = _finger_extension_score(landmarks, 9, 10, 11, 12)
    ring_ext = _finger_extension_score(landmarks, 13, 14, 15, 16)
    pinky_ext = _finger_extension_score(landmarks, 17, 18, 19, 20)

    thumb_cos = _cosine_2d(
        landmarks[3].x - landmarks[2].x,
        landmarks[3].y - landmarks[2].y,
        landmarks[4].x - landmarks[3].x,
        landmarks[4].y - landmarks[3].y,
    )
    thumb_straight = _clamp((thumb_cos - 0.15) / 0.75)

    d_thumb_index_pip = _dist2(landmarks[4], landmarks[6]) / palm_size
    d_thumb_middle_mcp = _dist2(landmarks[4], landmarks[9]) / palm_size
    d_thumb_middle_pip = _dist2(landmarks[4], landmarks[10]) / palm_size
    d_thumb_pinky_mcp = _dist2(landmarks[4], landmarks[17]) / palm_size
    d_thumb_index_tip = _dist2(landmarks[4], landmarks[8]) / palm_size
    thumb_reach = _dist2(landmarks[4], landmarks[2]) / palm_size

    min_fist_dist = min(d_thumb_index_pip, d_thumb_middle_pip, d_thumb_middle_mcp)
    thumb_spread_score = _clamp((min_fist_dist - 0.42) / 0.48)
    thumb_reach_score = _clamp((thumb_reach - 0.35) / 0.45)
    thumb_out = round(
        0.40 * thumb_straight + 0.40 * thumb_spread_score + 0.20 * thumb_reach_score, 4
    )

    thumb_dx = landmarks[4].x - landmarks[2].x
    thumb_dy = landmarks[4].y - landmarks[2].y
    thumb_len = max(math.hypot(thumb_dx, thumb_dy), 1e-5)
    up_align = -thumb_dy / thumb_len

    index_dy = landmarks[8].y - landmarks[5].y
    index_dx = landmarks[8].x - landmarks[5].x
    index_up_align = -index_dy / max(math.hypot(index_dx, index_dy), 1e-5)

    above_knuckles = _clamp(
        ((min(landmarks[2].y, landmarks[5].y) - landmarks[4].y) / palm_size) / 0.40
    )
    below_knuckles = _clamp(
        ((landmarks[4].y - max(landmarks[2].y, landmarks[17].y)) / palm_size) / 0.40
    )

    palm_cx = (landmarks[0].x + landmarks[5].x + landmarks[9].x + landmarks[17].x) / 4.0
    palm_cy = (landmarks[0].y + landmarks[5].y + landmarks[9].y + landmarks[17].y) / 4.0

    return {
        "palm_size": palm_size,
        "palm_center": (palm_cx, palm_cy),
        "thumb": thumb_out,
        "index": index_ext,
        "middle": middle_ext,
        "ring": ring_ext,
        "pinky": pinky_ext,
        "thumb_straight": thumb_straight,
        "min_fist_dist": min_fist_dist,
        "d_thumb_pinky_mcp": d_thumb_pinky_mcp,
        "d_thumb_index_tip": d_thumb_index_tip,
        "up_align": up_align,
        "index_up_align": index_up_align,
        "above_knuckles": above_knuckles,
        "below_knuckles": below_knuckles,
        "finger_states": {
            "thumb": thumb_out,
            "index": index_ext,
            "middle": middle_ext,
            "ring": ring_ext,
            "pinky": pinky_ext,
        },
    }


def _build_result(
    gesture_key: Optional[str],
    confidence: Optional[float],
    finger_states: dict[str, float],
    language: LanguageCode,
    status_override: Optional[str] = None,
) -> ClassificationResult:
    if not gesture_key or gesture_key not in GESTURE_PHRASES:
        return ClassificationResult(
            gesture_key=None,
            gesture_name=None,
            category=None,
            hands_required=None,
            sentence=None,
            translations=None,
            confidence=None,
            finger_states=finger_states,
            status_message=status_override or "Gesture not recognized",
        )
    meta = GESTURE_PHRASES[gesture_key]
    return ClassificationResult(
        gesture_key=gesture_key,
        gesture_name=meta["name"],
        category=meta["category"],
        hands_required=meta["hands_required"],
        sentence=get_gesture_sentence(gesture_key, language),
        translations=get_gesture_translations(gesture_key),
        confidence=confidence,
        finger_states=finger_states,
        status_message=f"Detected {meta['name']}",
    )


def classify_hand_landmarks(
    landmarks: Sequence[LandmarkPoint],
    presence_score: float = 1.0,
    language: LanguageCode = "en",
) -> ClassificationResult:
    """Classify a single 21-landmark hand pose into one of 11 supported 1-hand gestures."""
    if len(landmarks) != 21:
        return ClassificationResult(
            gesture_key=None,
            gesture_name=None,
            category=None,
            hands_required=None,
            sentence=None,
            translations=None,
            confidence=None,
            finger_states={},
            status_message="Invalid landmark count; expected 21 hand landmarks.",
        )

    f = _extract_hand_features(landmarks)
    index_ext = f["index"]
    middle_ext = f["middle"]
    ring_ext = f["ring"]
    pinky_ext = f["pinky"]
    thumb_out = f["thumb"]
    d_thumb_index_tip = f["d_thumb_index_tip"]
    d_thumb_pinky_mcp = f["d_thumb_pinky_mcp"]
    min_fist_dist = f["min_fist_dist"]
    up_align = f["up_align"]
    above_knuckles = f["above_knuckles"]
    below_knuckles = f["below_knuckles"]
    palm_size = f["palm_size"]

    scores: dict[str, float] = {}

    # 1. OK SIGN: Thumb tip and Index tip pinched together; Middle, Ring, Pinky extended
    if (
        d_thumb_index_tip <= 0.38
        and middle_ext >= 0.56
        and ring_ext >= 0.56
        and pinky_ext >= 0.54
    ):
        pinch_fit = _clamp(1.0 - d_thumb_index_tip / 0.42)
        scores["OK_SIGN"] = (
            0.34 * pinch_fit
            + 0.22 * middle_ext
            + 0.22 * ring_ext
            + 0.22 * pinky_ext
        )

    # 2. OPEN PALM: All 4 fingers extended + thumb out & separated from index tip
    if (
        index_ext >= 0.56
        and middle_ext >= 0.56
        and ring_ext >= 0.56
        and pinky_ext >= 0.54
        and thumb_out >= 0.30
        and d_thumb_index_tip >= 0.42
    ):
        scores["OPEN_PALM"] = (
            0.21 * index_ext
            + 0.21 * middle_ext
            + 0.21 * ring_ext
            + 0.21 * pinky_ext
            + 0.16 * max(thumb_out, _clamp((d_thumb_pinky_mcp - 0.65) / 0.65))
        )

    # 3. THREE FINGERS (W / Water): Index, Middle, Ring extended; Pinky curled
    if (
        index_ext >= 0.56
        and middle_ext >= 0.56
        and ring_ext >= 0.56
        and pinky_ext <= 0.45
        and d_thumb_index_tip >= 0.40
    ):
        scores["THREE_FINGERS"] = (
            0.27 * index_ext
            + 0.27 * middle_ext
            + 0.26 * ring_ext
            + 0.20 * (1.0 - pinky_ext)
        )

    # 4. VICTORY SIGN: Index & Middle extended; Ring & Pinky curled
    if (
        index_ext >= 0.56
        and middle_ext >= 0.56
        and ring_ext <= 0.45
        and pinky_ext <= 0.45
    ):
        v_spread = _clamp((_dist2(landmarks[8], landmarks[12]) / palm_size - 0.14) / 0.35)
        scores["VICTORY"] = (
            0.27 * index_ext
            + 0.27 * middle_ext
            + 0.19 * (1.0 - ring_ext)
            + 0.19 * (1.0 - pinky_ext)
            + 0.08 * v_spread
        )

    # 5. I LOVE YOU: Thumb, Index, Pinky extended; Middle & Ring curled
    if (
        index_ext >= 0.55
        and pinky_ext >= 0.54
        and middle_ext <= 0.45
        and ring_ext <= 0.45
        and thumb_out >= 0.38
    ):
        scores["I_LOVE_YOU"] = (
            0.23 * index_ext
            + 0.22 * pinky_ext
            + 0.19 * (1.0 - middle_ext)
            + 0.19 * (1.0 - ring_ext)
            + 0.17 * thumb_out
        )

    # 6. POINTING UP: Only Index extended pointing upward; Middle, Ring, Pinky curled; Thumb folded
    if (
        index_ext >= 0.58
        and middle_ext <= 0.44
        and ring_ext <= 0.44
        and pinky_ext <= 0.44
        and thumb_out <= 0.55
        and f["index_up_align"] >= 0.45
    ):
        thumb_fold_fit = _clamp(1.0 - max(0.0, thumb_out - 0.30) / 0.45)
        scores["POINTING_UP"] = (
            0.30 * index_ext
            + 0.18 * (1.0 - middle_ext)
            + 0.18 * (1.0 - ring_ext)
            + 0.18 * (1.0 - pinky_ext)
            + 0.16 * thumb_fold_fit
        )

    # 7. CALL ME (Shaka): Thumb & Pinky extended out; Index, Middle, Ring curled
    if (
        index_ext <= 0.45
        and middle_ext <= 0.45
        and ring_ext <= 0.45
        and pinky_ext >= 0.56
        and thumb_out >= 0.48
    ):
        scores["CALL_ME"] = (
            0.26 * pinky_ext
            + 0.26 * thumb_out
            + 0.16 * (1.0 - index_ext)
            + 0.16 * (1.0 - middle_ext)
            + 0.16 * (1.0 - ring_ext)
        )

    # 8. PINKY UP: Only Pinky extended; Thumb folded; Index, Middle, Ring curled
    if (
        index_ext <= 0.44
        and middle_ext <= 0.44
        and ring_ext <= 0.44
        and pinky_ext >= 0.58
        and thumb_out <= 0.46
    ):
        thumb_fold_fit = _clamp(1.0 - max(0.0, thumb_out - 0.20) / 0.40)
        scores["PINKY_UP"] = (
            0.30 * pinky_ext
            + 0.18 * (1.0 - index_ext)
            + 0.18 * (1.0 - middle_ext)
            + 0.18 * (1.0 - ring_ext)
            + 0.16 * thumb_fold_fit
        )

    # 9-11. THUMBS UP / THUMBS DOWN / CLOSED FIST (all 4 fingers curled)
    all_four_curled = (
        index_ext <= 0.48
        and middle_ext <= 0.48
        and ring_ext <= 0.48
        and pinky_ext <= 0.48
    )
    if (
        all_four_curled
        and thumb_out >= 0.45
        and up_align >= 0.52
        and landmarks[4].y < landmarks[2].y
        and landmarks[4].y < landmarks[5].y + 0.06 * palm_size
    ):
        scores["THUMBS_UP"] = (
            0.14 * (1.0 - index_ext)
            + 0.14 * (1.0 - middle_ext)
            + 0.14 * (1.0 - ring_ext)
            + 0.14 * (1.0 - pinky_ext)
            + 0.16 * thumb_out
            + 0.16 * _clamp((up_align - 0.25) / 0.75)
            + 0.12 * above_knuckles
        )

    if (
        all_four_curled
        and thumb_out >= 0.45
        and up_align <= -0.52
        and landmarks[4].y > landmarks[2].y
        and landmarks[4].y > landmarks[17].y - 0.06 * palm_size
    ):
        scores["THUMBS_DOWN"] = (
            0.14 * (1.0 - index_ext)
            + 0.14 * (1.0 - middle_ext)
            + 0.14 * (1.0 - ring_ext)
            + 0.14 * (1.0 - pinky_ext)
            + 0.16 * thumb_out
            + 0.16 * _clamp((-up_align - 0.25) / 0.75)
            + 0.12 * below_knuckles
        )

    is_clear_vertical_thumb = (
        thumb_out >= 0.50
        and abs(up_align) >= 0.55
        and (above_knuckles >= 0.35 or below_knuckles >= 0.35)
    )
    if all_four_curled and not is_clear_vertical_thumb:
        tucked_score = _clamp(1.0 - (min_fist_dist - 0.35) / 0.60)
        non_vertical_thumb = _clamp(1.0 - max(above_knuckles, below_knuckles))
        scores["CLOSED_FIST"] = (
            0.20 * (1.0 - index_ext)
            + 0.20 * (1.0 - middle_ext)
            + 0.20 * (1.0 - ring_ext)
            + 0.20 * (1.0 - pinky_ext)
            + 0.12 * tucked_score
            + 0.08 * non_vertical_thumb
        )

    if not scores:
        return _build_result(None, None, f["finger_states"], language, "Gesture not recognized")

    sorted_candidates = sorted(scores.items(), key=lambda kv: kv[1], reverse=True)
    best_key, best_geom_score = sorted_candidates[0]
    second_score = sorted_candidates[1][1] if len(sorted_candidates) > 1 else 0.0

    if best_geom_score < 0.65 or (best_geom_score - second_score) < 0.05:
        return _build_result(None, None, f["finger_states"], language, "Gesture not recognized")

    genuine_confidence = round(
        _clamp(best_geom_score * _clamp(presence_score, 0.5, 1.0), 0.0, 0.99), 4
    )
    return _build_result(best_key, genuine_confidence, f["finger_states"], language)


def classify_multi_hand_landmarks(
    hands_landmarks: Sequence[Sequence[LandmarkPoint]],
    presence_scores: Optional[Sequence[float]] = None,
    language: LanguageCode = "en",
) -> ClassificationResult:
    """Classify 1 or 2 detected hands, supporting both 1-hand and 2-hand gestures."""
    if not hands_landmarks:
        return ClassificationResult(
            gesture_key=None,
            gesture_name=None,
            category=None,
            hands_required=None,
            sentence=None,
            translations=None,
            confidence=None,
            finger_states={},
            status_message="No hand detected. Position your hand clearly inside the frame.",
        )

    scores = list(presence_scores) if presence_scores else [1.0] * len(hands_landmarks)
    if len(hands_landmarks) == 1:
        return classify_hand_landmarks(
            hands_landmarks[0],
            presence_score=scores[0] if scores else 1.0,
            language=language,
        )

    hand0, hand1 = hands_landmarks[0], hands_landmarks[1]
    s0 = scores[0] if len(scores) > 0 else 1.0
    s1 = scores[1] if len(scores) > 1 else 1.0
    avg_presence = _clamp(0.5 * (s0 + s1), 0.5, 1.0)

    res0 = classify_hand_landmarks(hand0, presence_score=s0, language=language)
    res1 = classify_hand_landmarks(hand1, presence_score=s1, language=language)
    f0 = _extract_hand_features(hand0)
    f1 = _extract_hand_features(hand1)

    avg_palm = max(0.5 * (f0["palm_size"] + f1["palm_size"]), 1e-5)
    palm_dist = math.hypot(
        f0["palm_center"][0] - f1["palm_center"][0],
        f0["palm_center"][1] - f1["palm_center"][1],
    ) / avg_palm
    wrist_dist = _dist2(hand0[0], hand1[0]) / avg_palm

    # 1. PRAYER HANDS (Joined Palms / Namaste): Both hands open palms & brought close together
    both_palms_open = (
        f0["index"] >= 0.52
        and f0["middle"] >= 0.52
        and f0["ring"] >= 0.52
        and f0["pinky"] >= 0.50
        and f1["index"] >= 0.52
        and f1["middle"] >= 0.52
        and f1["ring"] >= 0.52
        and f1["pinky"] >= 0.50
    )
    if both_palms_open and (palm_dist <= 1.25 or wrist_dist <= 1.20):
        openness = (
            f0["index"] + f0["middle"] + f0["ring"] + f0["pinky"]
            + f1["index"] + f1["middle"] + f1["ring"] + f1["pinky"]
        ) / 8.0
        proximity_fit = _clamp(1.0 - min(palm_dist, wrist_dist) / 1.40)
        geom_score = 0.65 * openness + 0.35 * max(0.5, proximity_fit)
        conf = round(_clamp(geom_score * avg_presence, 0.0, 0.99), 4)
        return _build_result("PRAYER_HANDS", conf, f0["finger_states"], language)

    # 2. DOUBLE THUMBS UP
    if res0.gesture_key == "THUMBS_UP" and res1.gesture_key == "THUMBS_UP":
        conf = round(_clamp(0.5 * ((res0.confidence or 0.8) + (res1.confidence or 0.8)), 0.0, 0.99), 4)
        return _build_result("DOUBLE_THUMBS_UP", conf, f0["finger_states"], language)

    # 3. DOUBLE CLOSED FIST (Emergency)
    if res0.gesture_key == "CLOSED_FIST" and res1.gesture_key == "CLOSED_FIST":
        conf = round(_clamp(0.5 * ((res0.confidence or 0.8) + (res1.confidence or 0.8)), 0.0, 0.99), 4)
        return _build_result("DOUBLE_FIST", conf, f0["finger_states"], language)

    # 4. DOUBLE VICTORY (Congratulations)
    if res0.gesture_key == "VICTORY" and res1.gesture_key == "VICTORY":
        conf = round(_clamp(0.5 * ((res0.confidence or 0.8) + (res1.confidence or 0.8)), 0.0, 0.99), 4)
        return _build_result("DOUBLE_VICTORY", conf, f0["finger_states"], language)

    # Fallback to strongest single-hand match if one hand is actively signing
    if res0.gesture_key and (not res1.gesture_key or (res0.confidence or 0) >= (res1.confidence or 0)):
        return res0
    if res1.gesture_key:
        return res1

    return _build_result(None, None, f0["finger_states"], language, "Gesture not recognized")
