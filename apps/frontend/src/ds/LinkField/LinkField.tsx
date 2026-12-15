// A link to share, in a grey pill with the button that copies it.
// Upstream candidate: every Twake app that shares a link shows it this way.
import { Icon, Link } from '@linagora/twake-icons'
import { Button, styled, Typography } from '@linagora/twake-mui'
import type { ReactElement } from 'react'

const Pill = styled('div')(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(2),
  width: '100%',
  maxWidth: 482,
  height: 40,
  paddingLeft: theme.spacing(2),
  borderRadius: 20,
  backgroundColor: theme.vars.palette.background.default,
  color: theme.vars.palette.text.primary
}))

const CopyButton = styled(Button)(({ theme }) => ({
  flexShrink: 0,
  height: '100%',
  padding: theme.spacing(0, 3),
  borderRadius: 20,
  color: theme.vars.palette.text.primary,
  backgroundColor: theme.vars.palette.primary.light,
  '&:hover': {
    backgroundColor: `color-mix(in srgb, ${theme.vars.palette.primary.light}, ${theme.vars.palette.text.primary} 8%)`
  },
  ...theme.applyStyles('dark', {
    color: theme.vars.palette.primary.contrastText
  })
}))

export interface LinkFieldProps {
  /** The link, without its protocol as it is read and not typed */
  href: string
  copyLabel: string
  /** Accessible name of the button, which says what it copies */
  copyName: string
  onCopy: () => void
  className?: string
  'data-testid'?: string
}

export function LinkField({
  href,
  copyLabel,
  copyName,
  onCopy,
  ...props
}: LinkFieldProps): ReactElement {
  return (
    <Pill {...props}>
      <Icon icon={Link} aria-hidden />
      <Typography variant="body2" noWrap title={href} sx={{ flex: 1 }}>
        {href.replace(/^https?:\/\//, '')}
      </Typography>
      <CopyButton variant="text" aria-label={copyName} onClick={onCopy}>
        {copyLabel}
      </CopyButton>
    </Pill>
  )
}
