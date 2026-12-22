import { describe, expect, it } from 'vitest'

import {
  forcedState,
  sortedRooms,
  initials,
  isSettingOn,
  liveRooms,
  passesFilter,
  presentationPreview,
  ROOM_SETTING_NAMES,
  switchedSetting,
  type RoomConfiguration,
  type RoomDetails
} from '@/domain/room'

const alice = { userId: 'u1', email: 'alice@example.com', name: 'Alice Martin' }

const room = (overrides: Partial<RoomDetails> = {}): RoomDetails => ({
  id: 'r1',
  friendlyId: 'abc-def-ghi-jkl',
  name: 'Weekly',
  owner: alice,
  access: 'owner',
  online: false,
  participants: null,
  lastSession: null,
  createdAt: '2026-12-01T09:00:00.000Z',
  recordingsProcessing: 0,
  presentation: null,
  settings: Object.fromEntries(
    ROOM_SETTING_NAMES.map(name => [name, 'false'])
  ) as RoomDetails['settings'],
  members: [],
  invites: [],
  ...overrides
})

const configuration = (
  overrides: Partial<RoomConfiguration> = {}
): RoomConfiguration => ({
  ...(Object.fromEntries(
    ROOM_SETTING_NAMES.map(name => [name, 'optional'])
  ) as RoomConfiguration),
  ...overrides
})

describe('passesFilter', () => {
  it('tells the shared rooms from the others, which are mine', () => {
    const shared = room({ access: 'shared' })
    const administered = room({ access: 'admin' })
    expect(passesFilter(shared, 'shared')).toBe(true)
    expect(passesFilter(shared, 'mine')).toBe(false)
    expect(passesFilter(administered, 'mine')).toBe(true)
    expect(passesFilter(shared, 'all')).toBe(true)
  })
})

describe('liveRooms', () => {
  it('keeps the last four rooms started, the latest first', () => {
    const started = [1, 2, 3, 4, 5].map(day =>
      room({
        name: `Day ${String(day)}`,
        online: true,
        lastSession: `2026-12-0${String(day)}T10:00:00.000Z`
      })
    )
    const idle = room({ lastSession: '2026-12-09T10:00:00.000Z' })
    expect(liveRooms([idle, ...started]).map(each => each.name)).toEqual([
      'Day 5',
      'Day 4',
      'Day 3',
      'Day 2'
    ])
  })
})

describe('room settings', () => {
  it('turns the guest policy on when it asks the moderator', () => {
    expect(isSettingOn('guestPolicy', 'ASK_MODERATOR')).toBe(true)
    expect(isSettingOn('guestPolicy', 'ALWAYS_ACCEPT')).toBe(false)
    expect(switchedSetting('guestPolicy', true)).toBe('ASK_MODERATOR')
    expect(switchedSetting('guestPolicy', false)).toBe('ALWAYS_ACCEPT')
  })

  it("stores the other switches as 'true' or 'false'", () => {
    expect(isSettingOn('record', 'true')).toBe(true)
    expect(switchedSetting('muteOnStart', false)).toBe('false')
  })

  it('tells what the organization sets, on or off, from what it leaves', () => {
    const rules = {
      configuration: configuration({
        muteOnStart: 'true',
        glAnyoneCanStart: 'false',
        guestPolicy: 'default_enabled'
      }),
      canRecord: true
    }
    expect(forcedState('muteOnStart', rules)).toBe('on')
    expect(forcedState('glAnyoneCanStart', rules)).toBe('off')
    expect(forcedState('guestPolicy', rules)).toBeNull()
    expect(forcedState('record', rules)).toBeNull()
    expect(
      forcedState('record', { configuration: null, canRecord: true })
    ).toBeNull()
  })

  it('sets recording off when nobody may record, whatever its configuration', () => {
    const rules = {
      configuration: configuration({ record: 'true' }),
      canRecord: false
    }
    expect(forcedState('record', rules)).toBe('off')
    expect(forcedState('muteOnStart', rules)).toBeNull()
  })
})

describe('initials', () => {
  it('takes two letters of the name, else of the address', () => {
    expect(initials(alice)).toBe('AM')
    expect(initials({ name: ' ', email: 'bob.smith@example.com' })).toBe('BS')
  })
})

describe('sortedRooms', () => {
  const base = {
    id: '',
    friendlyId: '',
    owner: { userId: 'me', email: 'me@example.com', name: null },
    access: 'owner' as const,
    online: false,
    participants: null,
    recordingsProcessing: 0,
    presentation: null
  }
  const weekly = {
    ...base,
    name: 'weekly',
    lastSession: '2026-12-08T10:00:00Z',
    createdAt: '2026-01-01T10:00:00Z'
  }
  const retro = {
    ...base,
    name: 'Retro',
    lastSession: '2026-11-02T10:00:00Z',
    createdAt: '2026-01-01T10:00:00Z'
  }
  // Never started: sorts by the day it was created
  const fresh = {
    ...base,
    name: 'Atelier',
    lastSession: null,
    createdAt: '2026-12-01T10:00:00Z'
  }
  const rooms = [retro, weekly, fresh]
  const names = (list: { name: string }[]) => list.map(room => room.name)

  it('sorts by the last session, else the creation, latest first', () => {
    expect(
      names(sortedRooms(rooms, { by: 'lastSession', direction: 'desc' }, 'en'))
    ).toEqual(['weekly', 'Atelier', 'Retro'])
  })

  it('sorts by the creation alone, whatever the last session', () => {
    const old = { ...weekly, name: 'Old', createdAt: '2026-01-01T10:00:00Z' }
    const recent = {
      ...retro,
      name: 'Recent',
      createdAt: '2026-06-01T10:00:00Z'
    }
    const list = [old, fresh, recent]
    expect(
      names(sortedRooms(list, { by: 'createdAt', direction: 'desc' }, 'en'))
    ).toEqual(['Atelier', 'Recent', 'Old'])
    expect(
      names(sortedRooms(list, { by: 'createdAt', direction: 'asc' }, 'en'))
    ).toEqual(['Old', 'Recent', 'Atelier'])
  })

  it('sorts by name in any case', () => {
    expect(
      names(sortedRooms(rooms, { by: 'name', direction: 'asc' }, 'en'))
    ).toEqual(['Atelier', 'Retro', 'weekly'])
    expect(
      names(sortedRooms(rooms, { by: 'name', direction: 'desc' }, 'en'))
    ).toEqual(['weekly', 'Retro', 'Atelier'])
  })

  it('keeps the rooms in progress at the top, whatever the sort', () => {
    const live = { ...retro, name: 'Live', online: true }
    for (const direction of ['asc', 'desc'] as const) {
      expect(
        names(sortedRooms([...rooms, live], { by: 'name', direction }, 'en'))[0]
      ).toBe('Live')
    }
  })
})

describe('presentationPreview', () => {
  it('shows only PDFs and images the browser draws safely', () => {
    expect(presentationPreview('application/pdf')).toBe('pdf')
    expect(presentationPreview('image/png')).toBe('image')
    expect(presentationPreview('image/jpeg')).toBe('image')
    expect(presentationPreview('image/svg+xml')).toBeNull()
    expect(presentationPreview('text/html')).toBeNull()
    expect(
      presentationPreview(
        'application/vnd.openxmlformats-officedocument.presentationml.presentation'
      )
    ).toBeNull()
  })
})
