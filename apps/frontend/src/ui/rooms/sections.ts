import { Gear, InfoOutlined, Videos } from '@linagora/twake-icons'

import type { RoomFilter, RoomScope } from '@/domain/room'

/** The tabs of a room's page, in their order */
export const ROOM_TABS = ['general', 'recordings'] as const

export type RoomTab = (typeof ROOM_TABS)[number]

/** What has an address in a room: its tabs, and the page of its settings */
export type RoomView = RoomTab | 'settings'

export const isRoomTab = (value: string | undefined): value is RoomTab =>
  (ROOM_TABS as readonly (string | undefined)[]).includes(value)

/**
 * What the menu of a room opens. The settings are the owner's: a member of a
 * shared room sees its presentation and its recordings.
 */
export const roomViews = (scope: RoomScope): RoomView[] =>
  scope === 'shared' ? [...ROOM_TABS] : [...ROOM_TABS, 'settings']

/** The icon of each view in the menu of a room */
export const ROOM_VIEW_ICONS = {
  general: InfoOutlined,
  settings: Gear,
  recordings: Videos
} as const

/** The list of rooms, where the page of a room goes back to */
export const ROOMS_HOME = '/'

/** The list of rooms, on one of its filters */
export const roomsPath = (filter: RoomFilter): string =>
  filter === 'all' ? ROOMS_HOME : `${ROOMS_HOME}?show=${filter}`

const BASE: Record<RoomScope, string> = { mine: '/rooms', shared: '/shared' }

/** The page of a room, on its overview unless another view is given */
export const roomPath = (
  scope: RoomScope,
  friendlyId: string,
  view: RoomView = 'general'
): string =>
  view === 'general'
    ? `${BASE[scope]}/${friendlyId}`
    : `${BASE[scope]}/${friendlyId}/${view}`
