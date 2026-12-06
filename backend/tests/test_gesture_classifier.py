import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.models.schemas import LandmarkPoint
from app.services.gesture_classifier import (
    classify_hand_landmarks,
    classify_multi_hand_landmarks,
)


def _make_hand(
    thumb_points,
    index_points,
    middle_points,
    ring_points,
    pinky_points,
    wrist=(0.50, 0.80),
    scale=1.0,
    dx=0.0,
    dy=0.0,
    mirror_x=False,
):
    pts = [wrist] + thumb_points + index_points + middle_points + ring_points + pinky_points
    assert len(pts) == 21
    out = []
    for x, y in pts:
        nx = (1.0 - x) if mirror_x else x
        out.append(LandmarkPoint(x=nx * scale + dx, y=y * scale + dy, z=0.0))
    return out


def _extended_finger(mcp_x, mcp_y, tilt=0.0):
    return [
        (mcp_x, mcp_y),
        (mcp_x + tilt * 0.04, mcp_y - 0.11),
        (mcp_x + tilt * 0.08, mcp_y - 0.20),
        (mcp_x + tilt * 0.12, mcp_y - 0.28),
    ]


def _curled_finger(mcp_x, mcp_y):
    return [
        (mcp_x, mcp_y),
        (mcp_x, mcp_y - 0.07),
        (mcp_x + 0.01, mcp_y - 0.01),
        (mcp_x + 0.01, mcp_y + 0.05),
    ]


def _open_palm_hand(dx=0.0, mirror_x=False):
    return _make_hand(
        thumb_points=[(0.41, 0.72), (0.35, 0.63), (0.30, 0.56), (0.25, 0.49)],
        index_points=_extended_finger(0.43, 0.56, tilt=-0.2),
        middle_points=_extended_finger(0.50, 0.54, tilt=0.0),
        ring_points=_extended_finger(0.56, 0.56, tilt=0.15),
        pinky_points=_extended_finger(0.62, 0.59, tilt=0.3),
        dx=dx,
        mirror_x=mirror_x,
    )


def _thumbs_up_hand(dx=0.0):
    return _make_hand(
        wrist=(0.35, 0.62),
        thumb_points=[(0.42, 0.52), (0.45, 0.43), (0.46, 0.33), (0.46, 0.22)],
        index_points=[(0.54, 0.46), (0.65, 0.47), (0.60, 0.51), (0.53, 0.51)],
        middle_points=[(0.54, 0.53), (0.65, 0.54), (0.60, 0.58), (0.53, 0.58)],
        ring_points=[(0.53, 0.60), (0.63, 0.61), (0.58, 0.65), (0.52, 0.65)],
        pinky_points=[(0.51, 0.67), (0.60, 0.68), (0.56, 0.71), (0.50, 0.71)],
        dx=dx,
    )


def _closed_fist_hand(dx=0.0):
    return _make_hand(
        thumb_points=[(0.42, 0.70), (0.40, 0.62), (0.44, 0.56), (0.51, 0.56)],
        index_points=_curled_finger(0.44, 0.56),
        middle_points=_curled_finger(0.50, 0.55),
        ring_points=_curled_finger(0.56, 0.56),
        pinky_points=_curled_finger(0.61, 0.58),
        dx=dx,
    )


def _victory_hand(dx=0.0):
    return _make_hand(
        thumb_points=[(0.42, 0.71), (0.41, 0.64), (0.46, 0.59), (0.52, 0.59)],
        index_points=_extended_finger(0.44, 0.56, tilt=-0.45),
        middle_points=_extended_finger(0.51, 0.55, tilt=0.35),
        ring_points=_curled_finger(0.56, 0.56),
        pinky_points=_curled_finger(0.62, 0.58),
        dx=dx,
    )


def test_all_11_single_hand_gestures():
    # 1. OPEN_PALM
    res = classify_hand_landmarks(_open_palm_hand(), presence_score=0.95, language="en")
    assert res.gesture_key == "OPEN_PALM" and res.sentence == "Hello!"

    # 2. THUMBS_UP
    res = classify_hand_landmarks(_thumbs_up_hand(), presence_score=0.93, language="en")
    assert res.gesture_key == "THUMBS_UP" and res.sentence == "I am fine."

    # 3. THUMBS_DOWN
    lm_td = _make_hand(
        wrist=(0.35, 0.40),
        thumb_points=[(0.42, 0.49), (0.45, 0.58), (0.46, 0.68), (0.46, 0.79)],
        index_points=[(0.51, 0.35), (0.60, 0.34), (0.56, 0.31), (0.50, 0.31)],
        middle_points=[(0.53, 0.42), (0.63, 0.41), (0.58, 0.37), (0.52, 0.37)],
        ring_points=[(0.54, 0.49), (0.65, 0.48), (0.60, 0.44), (0.53, 0.44)],
        pinky_points=[(0.54, 0.56), (0.65, 0.55), (0.60, 0.51), (0.53, 0.51)],
    )
    res = classify_hand_landmarks(lm_td, presence_score=0.91, language="es")
    assert res.gesture_key == "THUMBS_DOWN" and res.sentence == "No, gracias."

    # 4. CLOSED_FIST
    res = classify_hand_landmarks(_closed_fist_hand(), presence_score=0.94, language="en")
    assert res.gesture_key == "CLOSED_FIST" and res.sentence == "I need help."

    # 5. VICTORY
    res = classify_hand_landmarks(_victory_hand(), presence_score=0.96, language="en")
    assert res.gesture_key == "VICTORY" and res.sentence == "Thank you!"

    # 6. I_LOVE_YOU
    lm_ily = _make_hand(
        thumb_points=[(0.41, 0.72), (0.34, 0.64), (0.28, 0.57), (0.23, 0.51)],
        index_points=_extended_finger(0.44, 0.56, tilt=-0.15),
        middle_points=_curled_finger(0.50, 0.55),
        ring_points=_curled_finger(0.56, 0.56),
        pinky_points=_extended_finger(0.62, 0.58, tilt=0.25),
    )
    res = classify_hand_landmarks(lm_ily, presence_score=0.95, language="hi")
    assert res.gesture_key == "I_LOVE_YOU" and res.sentence == "मैं तुमसे प्यार करता/करती हूँ।"

    # 7. OK_SIGN (thumb tip & index tip touching, middle/ring/pinky up)
    lm_ok = _make_hand(
        thumb_points=[(0.41, 0.72), (0.38, 0.64), (0.41, 0.57), (0.45, 0.53)],
        index_points=[(0.44, 0.56), (0.42, 0.49), (0.44, 0.50), (0.46, 0.53)],
        middle_points=_extended_finger(0.50, 0.54, tilt=0.05),
        ring_points=_extended_finger(0.56, 0.56, tilt=0.2),
        pinky_points=_extended_finger(0.62, 0.59, tilt=0.3),
    )
    res = classify_hand_landmarks(lm_ok, presence_score=0.94, language="en")
    assert res.gesture_key == "OK_SIGN" and res.sentence == "Okay."

    # 8. POINTING_UP (index up, thumb folded, others curled)
    lm_pt = _make_hand(
        thumb_points=[(0.42, 0.71), (0.42, 0.64), (0.47, 0.59), (0.52, 0.58)],
        index_points=_extended_finger(0.44, 0.56),
        middle_points=_curled_finger(0.50, 0.55),
        ring_points=_curled_finger(0.56, 0.56),
        pinky_points=_curled_finger(0.62, 0.58),
    )
    res = classify_hand_landmarks(lm_pt, presence_score=0.95, language="en")
    assert res.gesture_key == "POINTING_UP" and res.sentence == "Wait."

    # 9. CALL_ME (thumb + pinky out, index/middle/ring curled)
    lm_call = _make_hand(
        thumb_points=[(0.41, 0.72), (0.34, 0.64), (0.28, 0.57), (0.22, 0.50)],
        index_points=_curled_finger(0.44, 0.56),
        middle_points=_curled_finger(0.50, 0.55),
        ring_points=_curled_finger(0.56, 0.56),
        pinky_points=_extended_finger(0.62, 0.58, tilt=0.3),
    )
    res = classify_hand_landmarks(lm_call, presence_score=0.94, language="en")
    assert res.gesture_key == "CALL_ME" and res.sentence == "Call someone."

    # 10. THREE_FINGERS (index, middle, ring up; pinky curled)
    lm_three = _make_hand(
        thumb_points=[(0.42, 0.71), (0.42, 0.64), (0.48, 0.60), (0.55, 0.58)],
        index_points=_extended_finger(0.44, 0.56, tilt=-0.2),
        middle_points=_extended_finger(0.50, 0.54, tilt=0.0),
        ring_points=_extended_finger(0.56, 0.56, tilt=0.2),
        pinky_points=_curled_finger(0.62, 0.58),
    )
    res = classify_hand_landmarks(lm_three, presence_score=0.93, language="en")
    assert res.gesture_key == "THREE_FINGERS" and res.sentence == "I need water."

    # 11. PINKY_UP (only pinky up; thumb tucked)
    lm_pinky = _make_hand(
        thumb_points=[(0.42, 0.71), (0.42, 0.64), (0.47, 0.59), (0.52, 0.58)],
        index_points=_curled_finger(0.44, 0.56),
        middle_points=_curled_finger(0.50, 0.55),
        ring_points=_curled_finger(0.56, 0.56),
        pinky_points=_extended_finger(0.62, 0.58, tilt=0.15),
    )
    res = classify_hand_landmarks(lm_pinky, presence_score=0.92, language="en")
    assert res.gesture_key == "PINKY_UP" and res.sentence == "Where is the bathroom?"


def test_all_4_two_hand_gestures():
    # 12. PRAYER_HANDS (two open palms close together)
    h1 = _open_palm_hand(dx=-0.04)
    h2 = _open_palm_hand(dx=0.04, mirror_x=True)
    res = classify_multi_hand_landmarks([h1, h2], [0.95, 0.94], language="en")
    assert res.gesture_key == "PRAYER_HANDS" and res.sentence == "Welcome!"

    # 13. DOUBLE_THUMBS_UP
    res = classify_multi_hand_landmarks(
        [_thumbs_up_hand(dx=-0.20), _thumbs_up_hand(dx=0.25)],
        [0.92, 0.91],
        language="en",
    )
    assert res.gesture_key == "DOUBLE_THUMBS_UP" and res.sentence == "I am happy."

    # 14. DOUBLE_FIST
    res = classify_multi_hand_landmarks(
        [_closed_fist_hand(dx=-0.20), _closed_fist_hand(dx=0.20)],
        [0.95, 0.95],
        language="en",
    )
    assert res.gesture_key == "DOUBLE_FIST" and res.sentence == "Emergency!"

    # 15. DOUBLE_VICTORY
    res = classify_multi_hand_landmarks(
        [_victory_hand(dx=-0.20), _victory_hand(dx=0.20)],
        [0.95, 0.95],
        language="en",
    )
    assert res.gesture_key == "DOUBLE_VICTORY" and res.sentence == "Congratulations!"


def test_unrecognized_pose_returns_gesture_not_recognized():
    # Ring finger alone extended (unsupported pose)
    lm_odd = _make_hand(
        thumb_points=[(0.42, 0.71), (0.41, 0.64), (0.46, 0.59), (0.52, 0.59)],
        index_points=_curled_finger(0.44, 0.56),
        middle_points=_curled_finger(0.50, 0.55),
        ring_points=_extended_finger(0.56, 0.56),
        pinky_points=_curled_finger(0.62, 0.58),
    )
    res = classify_hand_landmarks(lm_odd, presence_score=0.95, language="en")
    assert res.gesture_key is None
    assert res.confidence is None
    assert res.status_message == "Gesture not recognized"
