// An icon in a grey round, before the name of a row that is not a person.
// Upstream candidate: twake-mui's Avatar draws an icon without background.
import { Icon, type IconProps } from '@linagora/twake-icons'
import { Avatar, styled } from '@linagora/twake-mui'
import type { ReactElement } from 'react'

const Round = styled(Avatar)(({ theme }) => ({
  flexShrink: 0,
  color: theme.vars.palette.text.primary,
  backgroundColor: theme.vars.palette.action.hover
}))

export function IconAvatar({
  icon,
  className
}: {
  icon: IconProps['icon']
  className?: string
}): ReactElement {
  return (
    <Round aria-hidden="true" className={className}>
      <Icon icon={icon} />
    </Round>
  )
}
