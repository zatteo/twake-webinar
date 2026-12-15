// A filter of a list among a few choices, all in sight: one chip each, the
// chosen one in the primary colour.
// Upstream candidate: Twake Chat draws its own, and twake-mui's Chip has no
// chosen state.
import { Chip, styled } from '@linagora/twake-mui'
import type { ReactElement } from 'react'

const Group = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  gap: theme.spacing(0.75)
}))

const FilterChip = styled(Chip)(({ theme }) => ({
  '&[aria-pressed="true"]': {
    borderColor: 'transparent',
    // The dark shade: the main one is under 3:1 on the light one
    color: theme.vars.palette.primary.dark,
    backgroundColor: theme.vars.palette.primary.light,
    ...theme.applyStyles('dark', {
      color: theme.vars.palette.primary.contrastText
    })
  }
}))

export interface FilterChipsProps<Value extends string> {
  /** Accessible name of the group */
  label: string
  options: { value: Value; label: string }[]
  value: Value
  onChange: (value: Value) => void
}

export function FilterChips<Value extends string>({
  label,
  options,
  value,
  onChange
}: FilterChipsProps<Value>): ReactElement {
  return (
    <Group role="group" aria-label={label}>
      {options.map(option => (
        <FilterChip
          key={option.value}
          variant="outlined"
          label={option.label}
          aria-pressed={option.value === value}
          onClick={() => {
            onChange(option.value)
          }}
        />
      ))}
    </Group>
  )
}
