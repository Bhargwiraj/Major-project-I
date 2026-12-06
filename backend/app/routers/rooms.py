from fastapi import APIRouter

from app.models.schemas import CreateRoomRequest, CreateRoomResponse, RoomInfoResponse
from app.services.room_manager import room_manager

router = APIRouter(prefix="/api/rooms", tags=["Meeting Rooms"])


@router.post("", response_model=CreateRoomResponse)
def create_meeting_room(payload: CreateRoomRequest | None = None):
    host_name = payload.host_name if payload else "Host"
    room = room_manager.create_room(host_name=host_name)
    return CreateRoomResponse(
        room_id=room.room_id,
        created_at=room.created_at,
        max_participants=room.max_participants,
    )


@router.get("/{room_id}", response_model=RoomInfoResponse)
def get_meeting_room(room_id: str):
    return room_manager.get_room_info(room_id)
