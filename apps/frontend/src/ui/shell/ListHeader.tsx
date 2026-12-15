import { SearchBar, Typography } from '@linagora/twake-mui'
import type { ReactElement } from 'react'

/** The title of a list and its search beside it, under it on a phone */
export function ListHeader({
  title,
  searchLabel,
  search,
  onSearch
}: {
  title: string
  searchLabel: string
  search: string
  onSearch: (value: string) => void
}): ReactElement {
  return (
    <div className="u-flex u-flex-items-center u-flex-wrap u-flex-justify-between u-mb-1">
      <Typography variant="h4" component="h1" className="u-mr-1 u-mv-half">
        {title}
      </Typography>
      <div className="u-w-6 u-w-100-s">
        <SearchBar
          elevation={0}
          placeholder={searchLabel}
          value={search}
          onChange={event => {
            onSearch(event.target.value)
          }}
          onClear={() => {
            onSearch('')
          }}
          componentsProps={{
            inputBase: { inputProps: { 'aria-label': searchLabel } }
          }}
        />
      </div>
    </div>
  )
}
