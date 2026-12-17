import { useNavigate } from 'react-router'

import type { Recording } from '@/domain/recording'
import { scopeOf, type Room } from '@/domain/room'
import { useRooms } from '@/ui/queries/rooms'
import { roomPath } from '@/ui/rooms/sections'

/** The backend refuses a longer search */
export const SEARCH_MAX_LENGTH = 100

export type Result =
  | { kind: 'room'; id: string; room: Room }
  | { kind: 'recording'; id: string; recording: Recording }

export const roomResult = (room: Room): Result => ({
  kind: 'room',
  id: `room-${room.id}`,
  room
})

export const recordingResult = (recording: Recording): Result => ({
  kind: 'recording',
  id: `recording-${recording.recordId}`,
  recording
})

export const nameOf = (result: Result): string =>
  result.kind === 'room' ? result.room.name : result.recording.name

/** A room opens its page, a recording the recordings of its room */
export function useOpenResult(): (result: Result) => void {
  const navigate = useNavigate()
  const rooms = useRooms()
  return result => {
    if (result.kind === 'room') {
      const { room } = result
      void navigate(roomPath(scopeOf(room), room.friendlyId))
      return
    }
    // A room shared with the person has an address of its own
    const { friendlyId } = result.recording.room
    const room = rooms.data?.find(each => each.friendlyId === friendlyId)
    void navigate(
      roomPath(room ? scopeOf(room) : 'mine', friendlyId, 'recordings')
    )
  }
}
