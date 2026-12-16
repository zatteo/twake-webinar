import { SearchBar } from '@linagora/twake-mui'
import type { ReactElement } from 'react'

// The backend refuses a longer search
const MAX_LENGTH = 100

/** The search of a list */
export function ListSearch({
  label,
  value,
  onChange
}: {
  label: string
  value: string
  onChange: (value: string) => void
}): ReactElement {
  return (
    <SearchBar
      elevation={0}
      placeholder={label}
      value={value}
      onChange={event => {
        onChange(event.target.value)
      }}
      onClear={() => {
        onChange('')
      }}
      componentsProps={{
        inputBase: {
          inputProps: { 'aria-label': label, maxLength: MAX_LENGTH }
        }
      }}
    />
  )
}
