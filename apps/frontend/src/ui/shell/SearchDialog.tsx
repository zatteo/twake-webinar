import { Icon, Previous } from '@linagora/twake-icons'
import {
  Alert,
  Dialog,
  IconButton,
  List,
  ListItem,
  ListItemButton,
  ListSkeleton,
  ListSubheader,
  SearchBar,
  Typography
} from '@linagora/twake-mui'
import { useId, useRef, useState, type ReactElement, type Ref } from 'react'

import { sortedRooms } from '@/domain/room'
import { matching } from '@/domain/search'
import { BarRow } from '@/ds/AppFrame/AppFrame'
import { useLang, useT } from '@/ui/i18n/useI18n'
import { useMyRecordings } from '@/ui/queries/recordings'
import { useRooms } from '@/ui/queries/rooms'
import { SearchResult } from '@/ui/shell/SearchResult'
import {
  recordingResult,
  roomResult,
  SEARCH_MAX_LENGTH,
  useOpenResult,
  type Result
} from '@/ui/shell/searchResults'

/** The rooms, or the recordings, under their title: nothing without any */
function Group({
  title,
  results,
  onOpen
}: {
  title: string
  results: Result[]
  onOpen: (result: Result) => void
}): ReactElement | null {
  const id = useId()
  if (results.length === 0) return null
  return (
    <>
      {/* Its own grey is too light on its background */}
      <ListSubheader component="h2" id={id} color="inherit" className="u-m-0">
        {title}
      </ListSubheader>
      <List disablePadding aria-labelledby={id}>
        {results.map(result => (
          <ListItem key={result.id} disablePadding>
            <ListItemButton
              data-testid="search-result"
              onClick={() => {
                onOpen(result)
              }}
            >
              {/* One child: the button spaces its own, as the icon does */}
              <div className="u-flex u-flex-items-center u-ellipsis">
                <SearchResult result={result} />
              </div>
            </ListItemButton>
          </ListItem>
        ))}
      </List>
    </>
  )
}

/** The field, and the rooms and recordings it finds: nothing before a search */
function SearchScreen({
  inputRef,
  onClose
}: {
  inputRef: Ref<HTMLInputElement>
  onClose: () => void
}): ReactElement {
  const t = useT()
  const lang = useLang()
  const openResult = useOpenResult()
  const [query, setQuery] = useState('')
  const search = query.trim()
  const searching = search !== ''
  const rooms = useRooms()
  const latest = useMyRecordings('')
  const found = useMyRecordings(search, searching)
  // The latest that match, until the backend answers
  const recordings = searching
    ? (found.data ?? matching(latest.data ?? [], search))
    : []
  const byDate = searching
    ? sortedRooms(
        matching(rooms.data ?? [], search),
        { by: 'lastSession', direction: 'desc' },
        lang
      )
    : []
  const none = searching && byDate.length + recordings.length === 0
  const pending = rooms.isPending || found.isPending
  const failed = rooms.isError || found.isError
  const label = t('search.label')

  const open = (result: Result) => {
    openResult(result)
    onClose()
  }

  return (
    <>
      <BarRow>
        <IconButton
          size="medium"
          aria-label={t('common.back')}
          onClick={onClose}
        >
          <Icon icon={Previous} />
        </IconButton>
        <SearchBar
          className="u-flex-grow-1 u-mh-half"
          elevation={0}
          placeholder={label}
          value={query}
          onChange={event => {
            setQuery(event.target.value)
          }}
          onClear={() => {
            setQuery('')
          }}
          componentsProps={{
            inputBase: {
              inputRef,
              inputProps: {
                'aria-label': label,
                maxLength: SEARCH_MAX_LENGTH,
                enterKeyHint: 'search'
              },
              // The results are already there: the key puts the keyboard away
              onKeyDown: event => {
                if (event.key === 'Enter') event.currentTarget.blur()
              }
            }
          }}
        />
      </BarRow>
      <div className="u-flex-grow-1 u-ov-auto">
        {searching && failed && (
          <Alert severity="error" role="alert" className="u-m-1">
            {t('app.error')}
          </Alert>
        )}
        <Group
          title={t('nav.rooms')}
          results={byDate.map(roomResult)}
          onOpen={open}
        />
        <Group
          title={t('nav.recordings')}
          results={recordings.map(recordingResult)}
          onOpen={open}
        />
        {none && pending && <ListSkeleton count={4} />}
        {/* There from the start, for a screen reader to read what it tells */}
        <div role="status">
          {none && !pending && !failed && (
            <Typography variant="body2" color="textSecondary" className="u-p-1">
              {t('search.noMatch')}
            </Typography>
          )}
        </div>
      </div>
    </>
  )
}

/**
 * The search of a phone, whose bar has no room for the field: a screen of its
 * own, that shows the results under the field. Its back button returns to the
 * view it was opened from.
 */
export function SearchDialog({
  open,
  onClose
}: {
  open: boolean
  onClose: () => void
}): ReactElement {
  const t = useT()
  const input = useRef<HTMLInputElement>(null)
  return (
    <Dialog
      fullScreen
      open={open}
      onClose={onClose}
      slotProps={{
        // The paper is the element of role dialog
        paper: { 'aria-label': t('search.label') },
        transition: { onEntered: () => input.current?.focus() }
      }}
    >
      <SearchScreen inputRef={input} onClose={onClose} />
    </Dialog>
  )
}
