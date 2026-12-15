// The five visibility states of Greenlight, stored in BBB: `publish`,
// `protect` and the metadata `gl-listed`.
export const VISIBILITIES = [
  'Published',
  'Unpublished',
  'Protected',
  'Public',
  'Public/Protected'
] as const

export type Visibility = (typeof VISIBILITIES)[number]

/** A playback of the recording: BBB's `presentation`, its mp4 `video`... */
export interface RecordingFormat {
  type: string
  url: string
}

export interface Recording {
  recordId: string
  name: string
  visibility: Visibility
  lengthMinutes: number
  participants: number
  recordedAt: string
  formats: RecordingFormat[]
  room: { friendlyId: string; name: string }
}

/** BBB serves the mp4 of its "video" format while the recording is published */
export const hasMp4 = (recording: Recording): boolean =>
  recording.visibility !== 'Unpublished' &&
  recording.formats.some(format => format.type === 'video')

/**
 * The address to send to watch a recording: its video, else the playback BBB
 * always makes. None while BBB serves it to nobody, or behind a login.
 */
export function sharedPlayback(recording: Recording): string | null {
  if (recording.visibility !== 'Published' && recording.visibility !== 'Public')
    return null
  const { formats } = recording
  const main =
    formats.find(format => format.type === 'video') ??
    formats.find(format => format.type === 'presentation')
  return main?.url ?? null
}

/** What a list of recordings sorts by */
export type RecordingSortKey = 'name' | 'date' | 'length'

/** Sorted by name in the order of the language, by date or by length */
export function sortedRecordings(
  recordings: readonly Recording[],
  sort: { by: RecordingSortKey; direction: 'asc' | 'desc' },
  lang: string
): Recording[] {
  const sign = sort.direction === 'asc' ? 1 : -1
  const byName = new Intl.Collator(lang, { sensitivity: 'base' })
  const compare: Record<
    RecordingSortKey,
    (a: Recording, b: Recording) => number
  > = {
    name: (a, b) => byName.compare(a.name, b.name),
    date: (a, b) => Date.parse(a.recordedAt) - Date.parse(b.recordedAt),
    length: (a, b) => a.lengthMinutes - b.lengthMinutes
  }
  return [...recordings].sort((a, b) => sign * compare[sort.by](a, b))
}

/** The visibilities a select offers: the allowed ones, and the current one */
export const visibilityChoices = (
  allowed: readonly Visibility[],
  current: Visibility
): Visibility[] => [...new Set([...allowed, current])]

const pad = (value: number) => String(value).padStart(2, '0')

/**
 * `<name> <YYYY-MM-DD HH.mm>.mp4`, in local time: the recordings of a room
 * share its name. Without the characters a file name may not hold.
 */
export function recordingFileName(name: string, recordedAt: string): string {
  const date = new Date(recordedAt)
  const stamp = `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}.${pad(date.getMinutes())}`
  const base = Array.from(name, char =>
    char.charCodeAt(0) < 0x20 || '/\\:*?"<>|'.includes(char) ? ' ' : char
  )
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
  return `${base || 'Recording'} ${stamp}.mp4`
}
