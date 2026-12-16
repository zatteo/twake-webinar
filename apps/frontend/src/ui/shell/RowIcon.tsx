import { Icon } from '@linagora/twake-icons'
import { Avatar, useTheme } from '@linagora/twake-mui'
import type { ComponentProps, ReactElement } from 'react'

/** The icon of a row, a room or a recording, on a round grey background */
export function RowIcon({
  icon
}: {
  icon: ComponentProps<typeof Icon>['icon']
}): ReactElement {
  const { palette } = useTheme().vars
  return (
    <Avatar
      aria-hidden="true"
      className="u-mr-1 u-flex-shrink-0"
      color={palette.action.hover}
      textColor={palette.text.primary}
      data-testid="row-icon"
    >
      <Icon icon={icon} />
    </Avatar>
  )
}
