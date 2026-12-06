"""In-memory meeting room manager for 1-to-1 WebRTC signaling & message relay."""

from dataclasses import dataclass, field
from datetime import datetime, timezone
import secrets
import string
from typing import Optional
from fastapi import WebSocket

from app.models.schemas import LanguageCode, ParticipantSummary, RoomInfoResponse


MAX_PARTICIPANTS_PER_ROOM = 2


@dataclass
class ConnectedParticipant:
    client_id: str
    name: str
    language: LanguageCode
    websocket: WebSocket
    joined_at: str
    mic_enabled: bool = True
    camera_enabled: bool = True

    def to_summary(self) -> ParticipantSummary:
        return ParticipantSummary(
            client_id=self.client_id,
            name=self.name,
            language=self.language,
            mic_enabled=self.mic_enabled,
            camera_enabled=self.camera_enabled,
        )


@dataclass
class MeetingRoom:
    room_id: str
    created_at: str
    host_name: str
    max_participants: int = MAX_PARTICIPANTS_PER_ROOM
    participants: dict[str, ConnectedParticipant] = field(default_factory=dict)


class RoomManager:
    """Thread/async-safe in-memory room registry for WebRTC signaling."""

    def __init__(self) -> None:
        self._rooms: dict[str, MeetingRoom] = {}

    @staticmethod
    def _generate_room_id() -> str:
        alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
        part1 = "".join(secrets.choice(alphabet) for _ in range(4))
        part2 = "".join(secrets.choice(alphabet) for _ in range(4))
        return f"SB-{part1}-{part2}"

    @staticmethod
    def _normalize_room_id(room_id: str) -> str:
        return room_id.strip().upper()

    def create_room(self, host_name: str = "Host") -> MeetingRoom:
        room_id = self._generate_room_id()
        while room_id in self._rooms:
            room_id = self._generate_room_id()
        room = MeetingRoom(
            room_id=room_id,
            created_at=datetime.now(timezone.utc).isoformat(),
            host_name=host_name.strip() or "Host",
        )
        self._rooms[room_id] = room
        return room

    def get_room(self, room_id: str) -> Optional[MeetingRoom]:
        return self._rooms.get(self._normalize_room_id(room_id))

    def get_or_create_room(self, room_id: str, host_name: str = "Host") -> MeetingRoom:
        norm = self._normalize_room_id(room_id)
        room = self._rooms.get(norm)
        if room is None:
            room = MeetingRoom(
                room_id=norm,
                created_at=datetime.now(timezone.utc).isoformat(),
                host_name=host_name,
            )
            self._rooms[norm] = room
        return room

    def get_room_info(self, room_id: str) -> RoomInfoResponse:
        norm = self._normalize_room_id(room_id)
        room = self._rooms.get(norm)
        if room is None:
            return RoomInfoResponse(
                room_id=norm,
                exists=False,
                participant_count=0,
                max_participants=MAX_PARTICIPANTS_PER_ROOM,
                is_full=False,
                participants=[],
            )
        return RoomInfoResponse(
            room_id=room.room_id,
            exists=True,
            participant_count=len(room.participants),
            max_participants=room.max_participants,
            is_full=len(room.participants) >= room.max_participants,
            participants=[p.to_summary() for p in room.participants.values()],
        )

    def add_participant(
        self,
        room_id: str,
        client_id: str,
        name: str,
        language: LanguageCode,
        websocket: WebSocket,
        allow_auto_create: bool = False,
    ) -> tuple[Optional[MeetingRoom], Optional[ConnectedParticipant], Optional[str]]:
        norm = self._normalize_room_id(room_id)
        room = self._rooms.get(norm)
        if room is None:
            if not allow_auto_create:
                return None, None, f"Meeting room '{norm}' was not found."
            room = self.get_or_create_room(norm, host_name=name)

        # Replace stale socket if same client_id reconnects cleanly
        if client_id not in room.participants and len(room.participants) >= room.max_participants:
            return room, None, f"Meeting room '{norm}' is full (1-to-1 call limit reached)."

        participant = ConnectedParticipant(
            client_id=client_id,
            name=name.strip() or "Participant",
            language=language,
            websocket=websocket,
            joined_at=datetime.now(timezone.utc).isoformat(),
        )
        room.participants[client_id] = participant
        return room, participant, None

    def remove_participant(self, room_id: str, client_id: str) -> Optional[MeetingRoom]:
        norm = self._normalize_room_id(room_id)
        room = self._rooms.get(norm)
        if room is None:
            return None
        room.participants.pop(client_id, None)
        return room

    def active_room_count(self) -> int:
        return sum(1 for r in self._rooms.values() if len(r.participants) > 0)

    def total_room_count(self) -> int:
        return len(self._rooms)


room_manager = RoomManager()
