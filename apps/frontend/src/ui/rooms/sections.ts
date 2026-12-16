import { Gear, InfoOutlined, Videos } from '@linagora/twake-icons'

import type { RoomFilter, RoomScope } from '@/domain/room'

/** The tabs of a room's page, in their order, each with its own address */
const ROOM_TABS = ['general', 'recordings', 'settings'] as const

export type RoomTab = (typeof ROOM_TABS)[number]

/**
 * The tabs of the page of a room, which its menu opens too. The settings are
 * the owner's: a member of a shared room sees its presentation and its
 * recordings.
 */
export const roomTabs = (scope: RoomScope): RoomTab[] =>
  ROOM_TABS.filter(tab => scope === 'mine' || tab !== 'settings')

/** The icon of each tab in the menu of a room */
export const ROOM_TAB_ICONS = {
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

/** The page of a room, on its overview unless another tab is given */
export const roomPath = (
  scope: RoomScope,
  friendlyId: string,
  tab: RoomTab = 'general'
): string =>
  tab === 'general'
    ? `${BASE[scope]}/${friendlyId}`
    : `${BASE[scope]}/${friendlyId}/${tab}`
