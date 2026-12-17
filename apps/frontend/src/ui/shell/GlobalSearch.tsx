import { Autocomplete, SearchBar } from '@linagora/twake-mui'
import { useState, type ReactElement } from 'react'

import { matching } from '@/domain/search'
import { useT } from '@/ui/i18n/useI18n'
import { useMyRecordings } from '@/ui/queries/recordings'
import { useRooms } from '@/ui/queries/rooms'
import { SearchResult } from '@/ui/shell/SearchResult'
import {
  nameOf,
  recordingResult,
  roomResult,
  SEARCH_MAX_LENGTH,
  useOpenResult,
  type Result
} from '@/ui/shell/searchResults'

// How many rooms, then recordings, the list shows: both stay in sight
const GROUP_MAX = 5

/**
 * The search of the bar, as the one of Twake Drive: the rooms of the person
 * and their recordings, whatever the view. A room opens its page, a
 * recording the recordings of its room.
 */
export function GlobalSearch(): ReactElement {
  const t = useT()
  const openResult = useOpenResult()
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
          ...matching(rooms.data ?? [], search)
            .slice(0, GROUP_MAX)
            .map(roomResult),
          ...(recordings.data ?? []).slice(0, GROUP_MAX).map(recordingResult)
        ]

  const open = (result: Result) => {
    openResult(result)
    setQuery('')
  }

  return (
    <Autocomplete<Result>
      // As wide as the search of Twake Drive: all the bar leaves it, 32px
      // from each side, less on a phone
      className="u-flex-grow u-mh-2 u-mh-half-s"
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
                maxLength: SEARCH_MAX_LENGTH
              }
            }
          }}
        />
      )}
      renderOption={({ key, ...props }, result) => (
        <li key={key} {...props} data-testid="search-result">
          <SearchResult result={result} />
        </li>
      )}
    />
  )
}
