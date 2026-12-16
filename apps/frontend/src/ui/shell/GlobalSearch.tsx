import { Icon, Peoples, Videos } from '@linagora/twake-icons'
import {
  Autocomplete,
  Avatar,
  SearchBar,
  Typography,
  useTheme
} from '@linagora/twake-mui'
import { useState, type ReactElement } from 'react'
import { useNavigate } from 'react-router'

import type { Recording } from '@/domain/recording'
import { matchingRooms, scopeOf, type Room } from '@/domain/room'
import { formatShortDate, useLang, useT } from '@/ui/i18n/useI18n'
import { useMyRecordings } from '@/ui/queries/recordings'
import { useRooms } from '@/ui/queries/rooms'
import { roomPath } from '@/ui/rooms/sections'

// The backend refuses a longer search
const MAX_LENGTH = 100

// How many rooms, then recordings, the list shows: both stay in sight
const GROUP_MAX = 5

type Result =
  | { kind: 'room'; id: string; room: Room }
  | { kind: 'recording'; id: string; recording: Recording }

const nameOf = (result: Result): string =>
  result.kind === 'room' ? result.room.name : result.recording.name

/**
 * The search of the bar, as the one of Twake Drive: the rooms of the person
 * and their recordings, whatever the view. A room opens its page, a
 * recording the recordings of its room.
 */
export function GlobalSearch(): ReactElement {
  const t = useT()
  const lang = useLang()
  const navigate = useNavigate()
  const { palette } = useTheme().vars
  const [query, setQuery] = useState('')
  const [focused, setFocused] = useState(false)
  const search = query.trim()
  const rooms = useRooms()
  const recordings = useMyRecordings(search, search !== '')
  const label = t('search.label')

  const results: Result[] =
    search === ''
      ? []
      : [
          ...matchingRooms(rooms.data ?? [], search)
            .slice(0, GROUP_MAX)
            .map((room): Result => ({
              kind: 'room',
              id: `room-${room.id}`,
              room
            })),
          ...(recordings.data ?? [])
            .slice(0, GROUP_MAX)
            .map((recording): Result => ({
              kind: 'recording',
              id: `recording-${recording.recordId}`,
              recording
            }))
        ]

  const open = (result: Result) => {
    if (result.kind === 'room') {
      const { room } = result
      void navigate(roomPath(scopeOf(room), room.friendlyId))
    } else {
      // A room shared with the person has an address of its own
      const { friendlyId } = result.recording.room
      const room = rooms.data?.find(each => each.friendlyId === friendlyId)
      void navigate(
        roomPath(room ? scopeOf(room) : 'mine', friendlyId, 'recordings')
      )
    }
    setQuery('')
  }

  return (
    <Autocomplete<Result>
      className="u-w-100 u-maw-6 u-mh-auto"
      options={results}
      // Picking a result opens it: the field keeps none
      value={null}
      inputValue={query}
      open={focused && search !== ''}
      autoHighlight
      clearOnBlur={false}
      forcePopupIcon={false}
      // The rooms are filtered here, the recordings by the backend
      filterOptions={options => options}
      getOptionKey={result => result.id}
      getOptionLabel={nameOf}
      groupBy={result =>
        t(result.kind === 'room' ? 'nav.rooms' : 'nav.recordings')
      }
      loading={recordings.isPending}
      loadingText={t('app.loading')}
      noOptionsText={t('search.noMatch')}
      onOpen={() => {
        setFocused(true)
      }}
      onClose={() => {
        setFocused(false)
      }}
      onInputChange={(_, value, reason) => {
        if (reason === 'input' || reason === 'clear') setQuery(value)
      }}
      onChange={(_, result) => {
        if (result) open(result)
      }}
      renderInput={params => (
        <SearchBar
          ref={params.slotProps.input.ref}
          elevation={0}
          placeholder={label}
          value={query}
          onClear={() => {
            setQuery('')
          }}
          componentsProps={{
            inputBase: {
              inputProps: {
                ...params.slotProps.htmlInput,
                'aria-label': label,
                maxLength: MAX_LENGTH
              }
            }
          }}
        />
      )}
      renderOption={({ key, ...props }, result) => (
        <li key={key} {...props} data-testid="search-result">
          <Avatar
            aria-hidden="true"
            className="u-mr-1 u-flex-shrink-0"
            color={palette.action.hover}
            textColor={palette.text.primary}
          >
            <Icon icon={result.kind === 'room' ? Peoples : Videos} />
          </Avatar>
          <div className="u-ellipsis">
            <Typography variant="body2" color="textPrimary" noWrap>
              {nameOf(result)}
            </Typography>
            {result.kind === 'recording' && (
              <Typography
                variant="caption"
                color="textSecondary"
                component="p"
                noWrap
              >
                {[
                  result.recording.room.name,
                  formatShortDate(result.recording.recordedAt, lang)
                ].join(' · ')}
              </Typography>
            )}
            {result.kind === 'room' && scopeOf(result.room) === 'shared' && (
              <Typography
                variant="caption"
                color="textSecondary"
                component="p"
                noWrap
              >
                {t('rooms.sharedBy', {
                  name: result.room.owner.name ?? result.room.owner.email
                })}
              </Typography>
            )}
          </div>
        </li>
      )}
    />
  )
}
