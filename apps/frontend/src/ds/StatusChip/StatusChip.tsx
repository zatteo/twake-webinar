// A state of a row that a click changes: an outlined chip, green when the
// state is an open one.
// Upstream candidate: twake-mui's outlined success Chip is under 3:1 on white.
import { Bottom, Icon } from '@linagora/twake-icons'
import { Chip, styled } from '@linagora/twake-mui'
import type { ReactElement } from 'react'

const Outlined = styled(Chip)(({ theme }) => ({
  '&[data-tone="success"]': {
    // The main green is at 2.2:1 on white: darker for a text
    color: `color-mix(in srgb, ${theme.vars.palette.success.main} 58%, black)`,
    ...theme.applyStyles('dark', { color: theme.vars.palette.success.main })
  }
}))

export interface StatusChipProps {
  label: string
  tone?: 'success' | 'neutral'
  /** Accessible name of the button, which says what it changes */
  name: string
  onClick: () => void
  'data-testid'?: string
}

export function StatusChip({
  label,
  tone = 'neutral',
  name,
  ...props
}: StatusChipProps): ReactElement {
  return (
    <Outlined
      {...props}
      variant="outlined"
      data-tone={tone}
      label={label}
      aria-label={name}
      aria-haspopup="dialog"
      endIcon={<Icon icon={Bottom} size={10} />}
    />
  )
}
