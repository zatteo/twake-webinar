import { describe, expect, it } from 'vitest'

import {
  hasMp4,
  recordingFileName,
  sharedPlayback,
  sortedRecordings,
  visibilityChoices,
  type Recording
} from '@/domain/recording'

const recording = (overrides: Partial<Recording> = {}): Recording => ({
  recordId: 'r1',
  name: 'Weekly',
  visibility: 'Published',
  lengthMinutes: 12,
  participants: 3,
  recordedAt: '2026-12-07T09:05:00.000Z',
  formats: [
    { type: 'presentation', url: 'https://bbb.test/playback' },
    { type: 'video', url: 'https://bbb.test/video.mp4' }
  ],
  room: { friendlyId: 'abc-def-ghi-jkl', name: 'Weekly' },
  ...overrides
})

describe('recordingFileName', () => {
  it('dates the name of the room and keeps what a file name may hold', () => {
    const at = new Date(2026, 11, 7, 9, 5).toISOString()
    expect(recordingFileName('Weekly: team/ops', at)).toBe(
      'Weekly team ops 2026-12-07 09.05.mp4'
    )
    expect(recordingFileName(' / ', at)).toBe('Recording 2026-12-07 09.05.mp4')
  })
})

describe('hasMp4', () => {
  it('is true for a published recording with its video format', () => {
    expect(hasMp4(recording())).toBe(true)
  })

  it('is false unpublished or without the video format', () => {
    expect(hasMp4(recording({ visibility: 'Unpublished' }))).toBe(false)
    expect(hasMp4(recording({ formats: [] }))).toBe(false)
  })
})

describe('visibilityChoices', () => {
  it('offers the allowed visibilities and keeps the current one', () => {
    expect(visibilityChoices(['Published'], 'Public')).toEqual([
      'Published',
      'Public'
    ])
    expect(visibilityChoices(['Published', 'Public'], 'Public')).toEqual([
      'Published',
      'Public'
    ])
  })
})

describe('sharedPlayback', () => {
  it('gives the video of a recording anyone with the link may watch', () => {
    expect(sharedPlayback(recording())).toBe('https://bbb.test/video.mp4')
    expect(sharedPlayback(recording({ visibility: 'Public' }))).toBe(
      'https://bbb.test/video.mp4'
    )
  })

  it('gives the presentation until BBB has made the video', () => {
    const formats = recording().formats.slice(0, 1)
    expect(sharedPlayback(recording({ formats }))).toBe(
      'https://bbb.test/playback'
    )
  })

  it('gives none of a recording whose link is not enough', () => {
    for (const visibility of [
      'Unpublished',
      'Protected',
      'Public/Protected'
    ] as const)
      expect(sharedPlayback(recording({ visibility }))).toBeNull()
  })
})

describe('sortedRecordings', () => {
  const weekly = recording({ name: 'weekly', lengthMinutes: 5 })
  const board = recording({
    name: 'Board',
    lengthMinutes: 40,
    recordedAt: '2026-12-01T09:05:00.000Z'
  })
  const names = (by: 'name' | 'date' | 'length', direction: 'asc' | 'desc') =>
    sortedRecordings([weekly, board], { by, direction }, 'en').map(
      each => each.name
    )

  it('sorts by name in any case, by date or by length', () => {
    expect(names('name', 'asc')).toEqual(['Board', 'weekly'])
    expect(names('date', 'desc')).toEqual(['weekly', 'Board'])
    expect(names('length', 'desc')).toEqual(['Board', 'weekly'])
  })
})
