import base64
import sys
from pathlib import Path

import cv2
import numpy as np
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.main import app


def test_health_supported_gestures_and_library():
    with TestClient(app) as client:
        resp = client.get("/api/health")
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "ok"
        assert data["mediapipe_ready"] is True
        assert set(data["supported_languages"]) == {"en", "hi", "es"}
        assert data["supported_gestures_count"] == 15
        assert len(data["categories"]) == 6

        sup = client.get("/api/gesture/supported")
        assert sup.status_code == 200
        assert len(sup.json()["gestures"]) == 15

        lib = client.get("/api/gesture/library")
        assert lib.status_code == 200
        lib_data = lib.json()
        assert len(lib_data["categories"]) == 6
        assert len(lib_data["phrases"]) >= 60

        model_resp = client.get("/api/gesture/model")
        assert model_resp.status_code == 200
        assert len(model_resp.content) > 1_000_000


def test_ws_gesture_landmarks_mode():
    open_palm = [
        {"x": 0.50, "y": 0.80, "z": 0.0},
        {"x": 0.42, "y": 0.72, "z": 0.0},
        {"x": 0.36, "y": 0.65, "z": 0.0},
        {"x": 0.30, "y": 0.58, "z": 0.0},
        {"x": 0.25, "y": 0.52, "z": 0.0},
        {"x": 0.44, "y": 0.55, "z": 0.0},
        {"x": 0.44, "y": 0.44, "z": 0.0},
        {"x": 0.44, "y": 0.35, "z": 0.0},
        {"x": 0.44, "y": 0.27, "z": 0.0},
        {"x": 0.50, "y": 0.53, "z": 0.0},
        {"x": 0.50, "y": 0.42, "z": 0.0},
        {"x": 0.50, "y": 0.33, "z": 0.0},
        {"x": 0.50, "y": 0.25, "z": 0.0},
        {"x": 0.56, "y": 0.55, "z": 0.0},
        {"x": 0.56, "y": 0.44, "z": 0.0},
        {"x": 0.56, "y": 0.35, "z": 0.0},
        {"x": 0.56, "y": 0.27, "z": 0.0},
        {"x": 0.62, "y": 0.58, "z": 0.0},
        {"x": 0.63, "y": 0.47, "z": 0.0},
        {"x": 0.64, "y": 0.38, "z": 0.0},
        {"x": 0.65, "y": 0.30, "z": 0.0},
    ]

    with TestClient(app) as client:
        with client.websocket_connect("/ws/gesture") as ws:
            ws.send_json(
                {
                    "type": "landmarks",
                    "frame_id": 10,
                    "hands_landmarks": [],
                    "language": "en",
                }
            )
            empty_res = ws.receive_json()
            assert empty_res["type"] == "recognition"
            assert empty_res["hand_detected"] is False
            assert empty_res["frame_id"] == 10

            ws.send_json(
                {
                    "type": "landmarks",
                    "frame_id": 11,
                    "hands_landmarks": [open_palm],
                    "handedness": "Right",
                    "presence_scores": [0.95],
                    "language": "hi",
                }
            )
            res = ws.receive_json()
            assert res["type"] == "recognition"
            assert res["hand_detected"] is True
            assert res["gesture_key"] == "OPEN_PALM"
            assert res["sentence"] == "नमस्ते!"
            assert res["frame_id"] == 11


def test_recognize_blank_frame_returns_no_hand():
    blank = np.zeros((240, 320, 3), dtype=np.uint8)
    ok, buf = cv2.imencode(".jpg", blank)
    assert ok
    b64 = base64.b64encode(buf.tobytes()).decode("ascii")

    with TestClient(app) as client:
        resp = client.post(
            "/api/gesture/recognize",
            json={"image_base64": f"data:image/jpeg;base64,{b64}", "language": "en"},
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["hand_detected"] is False
        assert body["hands_count"] == 0
        assert body["gesture_key"] is None
        assert body["confidence"] is None
        assert "No hand detected" in body["status_message"]

        with client.websocket_connect("/ws/gesture") as ws:
            ws.send_json({"type": "frame", "image_base64": b64, "language": "hi", "frame_id": 1})
            ws_res = ws.receive_json()
            assert ws_res["type"] == "recognition"
            assert ws_res["hand_detected"] is False
            assert ws_res["frame_id"] == 1


def test_room_lifecycle_webrtc_signaling_and_gesture_relay():
    with TestClient(app) as client:
        create_resp = client.post("/api/rooms", json={"host_name": "Alice"})
        assert create_resp.status_code == 200
        room_id = create_resp.json()["room_id"]
        assert room_id.startswith("SB-")

        info = client.get(f"/api/rooms/{room_id}").json()
        assert info["exists"] is True
        assert info["participant_count"] == 0

        with client.websocket_connect(
            f"/ws/room/{room_id}?client_id=userA&name=Alice&language=en"
        ) as ws_a:
            joined_a = ws_a.receive_json()
            assert joined_a["type"] == "room_joined"
            assert joined_a["participant_count"] == 1

            with client.websocket_connect(
                f"/ws/room/{room_id}?client_id=userB&name=Bob&language=hi"
            ) as ws_b:
                joined_b = ws_b.receive_json()
                assert joined_b["type"] == "room_joined"
                assert joined_b["participant_count"] == 2

                peer_joined_a = ws_a.receive_json()
                assert peer_joined_a["type"] == "peer_joined"
                assert peer_joined_a["participant"]["name"] == "Bob"

                # User A sends OK_SIGN with Spanish source language -> User B receives all translations + original_text
                ws_a.send_json(
                    {
                        "type": "gesture_message",
                        "gesture_key": "OK_SIGN",
                        "text": "Está bien.",
                        "source_language": "es",
                        "confidence": 0.91,
                    }
                )
                gest_b = ws_b.receive_json()
                assert gest_b["type"] == "gesture_message"
                assert gest_b["gesture_key"] == "OK_SIGN"
                assert gest_b["source_language"] == "es"
                assert gest_b["original_text"] == "Está bien."
                assert gest_b["translations"]["en"] == "Okay."
                assert gest_b["translations"]["hi"] == "ठीक है।"
                assert gest_b["translations"]["es"] == "Está bien."

                ws_b.send_json({"type": "chat_message", "text": "Hello!", "source_language": "en", "kind": "caption"})
                chat_a = ws_a.receive_json()
                assert chat_a["type"] == "chat_message"
                assert chat_a["original_text"] == "Hello!"
                assert chat_a["translations"]["hi"] == "नमस्ते!"

            left_a = ws_a.receive_json()
            assert left_a["type"] == "peer_left"
            assert left_a["client_id"] == "userB"
