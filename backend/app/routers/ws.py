import asyncio
from datetime import datetime, timezone
import json
from typing import Any
from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect

from app.models.schemas import LanguageCode
from app.services.mediapipe_detector import hand_detector_service
from app.services.room_manager import room_manager
from app.services.translation_service import (
    GESTURE_PHRASES,
    get_gesture_translations,
    translate_text,
)

router = APIRouter(tags=["WebSockets"])


@router.websocket("/ws/gesture")
async def gesture_recognition_ws(websocket: WebSocket):
    await websocket.accept()
    try:
        while True:
            raw_msg = await websocket.receive_text()
            try:
                payload = json.loads(raw_msg)
            except json.JSONDecodeError:
                payload = {"type": "frame", "image_base64": raw_msg, "language": "en"}

            msg_type = payload.get("type", "frame")
            if msg_type == "ping":
                await websocket.send_json({"type": "pong"})
                continue

            image_b64 = payload.get("image_base64", "")
            lang: LanguageCode = payload.get("language", "en")
            if lang not in ("en", "hi", "es"):
                lang = "en"

            if not image_b64:
                await websocket.send_json(
                    {
                        "type": "recognition",
                        "hand_detected": False,
                        "status_message": "Empty frame received.",
                    }
                )
                continue

            result = await asyncio.to_thread(
                hand_detector_service.recognize_base64_frame,
                image_b64,
                lang,
            )
            response_dict = result.model_dump()
            response_dict["type"] = "recognition"
            response_dict["frame_id"] = payload.get("frame_id")
            await websocket.send_json(response_dict)
    except WebSocketDisconnect:
        return


async def _send_safe(ws: WebSocket, data: dict[str, Any]) -> bool:
    try:
        await ws.send_json(data)
        return True
    except Exception:
        return False


@router.websocket("/ws/room/{room_id}")
async def meeting_room_ws(
    websocket: WebSocket,
    room_id: str,
    client_id: str = Query(...),
    name: str = Query("Participant"),
    language: LanguageCode = Query("en"),
    auto_create: bool = Query(False),
):
    await websocket.accept()
    lang: LanguageCode = language if language in ("en", "hi", "es") else "en"

    room, participant, err = room_manager.add_participant(
        room_id=room_id,
        client_id=client_id,
        name=name,
        language=lang,
        websocket=websocket,
        allow_auto_create=auto_create,
    )

    if err or room is None or participant is None:
        await _send_safe(
            websocket,
            {
                "type": "error",
                "code": "ROOM_JOIN_FAILED",
                "message": err or "Unable to join meeting room.",
            },
        )
        await websocket.close(code=4000)
        return

    other_participants = [
        p.to_summary().model_dump()
        for cid, p in room.participants.items()
        if cid != client_id
    ]

    await _send_safe(
        websocket,
        {
            "type": "room_joined",
            "room_id": room.room_id,
            "client_id": client_id,
            "participants": other_participants,
            "participant_count": len(room.participants),
        },
    )

    # Notify existing peer that a new participant entered the room
    for cid, peer in list(room.participants.items()):
        if cid != client_id:
            await _send_safe(
                peer.websocket,
                {
                    "type": "peer_joined",
                    "participant": participant.to_summary().model_dump(),
                    "participant_count": len(room.participants),
                },
            )

    try:
        while True:
            data = await websocket.receive_json()
            msg_type = data.get("type")

            if msg_type == "ping":
                await _send_safe(websocket, {"type": "pong"})
                continue

            if msg_type in ("peer_ready", "offer", "answer", "ice_candidate"):
                relay_payload = {
                    **data,
                    "sender_id": client_id,
                    "sender_name": participant.name,
                }
                for cid, peer in list(room.participants.items()):
                    if cid != client_id:
                        await _send_safe(peer.websocket, relay_payload)
                continue

            if msg_type == "media_state":
                if "mic_enabled" in data:
                    participant.mic_enabled = bool(data["mic_enabled"])
                if "camera_enabled" in data:
                    participant.camera_enabled = bool(data["camera_enabled"])
                for cid, peer in list(room.participants.items()):
                    if cid != client_id:
                        await _send_safe(
                            peer.websocket,
                            {
                                "type": "media_state",
                                "sender_id": client_id,
                                "mic_enabled": participant.mic_enabled,
                                "camera_enabled": participant.camera_enabled,
                            },
                        )
                continue

            if msg_type == "language_change":
                new_lang = data.get("language", "en")
                if new_lang in ("en", "hi", "es"):
                    participant.language = new_lang
                for cid, peer in list(room.participants.items()):
                    if cid != client_id:
                        await _send_safe(
                            peer.websocket,
                            {
                                "type": "language_change",
                                "sender_id": client_id,
                                "language": participant.language,
                            },
                        )
                continue

            if msg_type == "chat_message":
                text = str(data.get("text", "")).strip()
                if not text:
                    continue
                kind = data.get("kind", "chat")
                src_lang = data.get("source_language", participant.language)
                if src_lang not in ("en", "hi", "es"):
                    src_lang = participant.language
                ts = datetime.now(timezone.utc).isoformat()
                # Provide multi-language translations when phrase is verified or external API available
                en_tr = await translate_text(text, "en", src_lang)
                hi_tr = await translate_text(text, "hi", src_lang)
                es_tr = await translate_text(text, "es", src_lang)
                outgoing = {
                    "type": "chat_message",
                    "id": data.get("id") or f"msg-{int(datetime.now().timestamp() * 1000)}",
                    "sender_id": client_id,
                    "sender_name": participant.name,
                    "text": text,
                    "original_text": text,
                    "kind": kind,
                    "source_language": src_lang,
                    "translations": {
                        "en": en_tr.translated_text if en_tr.translated else text,
                        "hi": hi_tr.translated_text if hi_tr.translated else text,
                        "es": es_tr.translated_text if es_tr.translated else text,
                    },
                    "translated_status": {
                        "en": en_tr.translated,
                        "hi": hi_tr.translated,
                        "es": es_tr.translated,
                    },
                    "timestamp": ts,
                }
                for cid, peer in list(room.participants.items()):
                    if cid != client_id:
                        await _send_safe(peer.websocket, outgoing)
                continue

            if msg_type == "gesture_message":
                gesture_key = data.get("gesture_key")
                canonical_text = str(data.get("text", "")).strip()
                src_lang = data.get("source_language", participant.language)
                if src_lang not in ("en", "hi", "es"):
                    src_lang = participant.language

                translations = (
                    get_gesture_translations(gesture_key) if gesture_key else None
                )
                gesture_name = (
                    GESTURE_PHRASES[gesture_key]["name"]
                    if gesture_key in GESTURE_PHRASES
                    else data.get("gesture_name") or "Phrase"
                )
                translated_status = {"en": True, "hi": True, "es": True}
                if not translations and canonical_text:
                    en_tr = await translate_text(canonical_text, "en", src_lang)
                    hi_tr = await translate_text(canonical_text, "hi", src_lang)
                    es_tr = await translate_text(canonical_text, "es", src_lang)
                    translations = {
                        "en": en_tr.translated_text if en_tr.translated else canonical_text,
                        "hi": hi_tr.translated_text if hi_tr.translated else canonical_text,
                        "es": es_tr.translated_text if es_tr.translated else canonical_text,
                    }
                    translated_status = {
                        "en": en_tr.translated,
                        "hi": hi_tr.translated,
                        "es": es_tr.translated,
                    }
                if not translations:
                    continue

                ts = datetime.now(timezone.utc).isoformat()
                outgoing = {
                    "type": "gesture_message",
                    "id": data.get("id") or f"gest-{int(datetime.now().timestamp() * 1000)}",
                    "sender_id": client_id,
                    "sender_name": participant.name,
                    "gesture_key": gesture_key,
                    "gesture_name": gesture_name,
                    "canonical_text": canonical_text or translations.get(src_lang, translations["en"]),
                    "original_text": canonical_text or translations.get(src_lang, translations["en"]),
                    "translations": translations,
                    "translated_status": translated_status,
                    "confidence": data.get("confidence"),
                    "source_language": src_lang,
                    "timestamp": ts,
                }
                for cid, peer in list(room.participants.items()):
                    if cid != client_id:
                        await _send_safe(peer.websocket, outgoing)
                continue

            if msg_type == "leave":
                break

    except WebSocketDisconnect:
        pass
    finally:
        updated_room = room_manager.remove_participant(room.room_id, client_id)
        if updated_room:
            for cid, peer in list(updated_room.participants.items()):
                await _send_safe(
                    peer.websocket,
                    {
                        "type": "peer_left",
                        "client_id": client_id,
                        "name": participant.name,
                        "participant_count": len(updated_room.participants),
                    },
                )
