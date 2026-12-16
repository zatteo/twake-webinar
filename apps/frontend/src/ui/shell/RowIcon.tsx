import { Icon, Peoples, Videos } from '@linagora/twake-icons'
import { Avatar, useTheme } from '@linagora/twake-mui'
import type { ReactElement } from 'react'

/** The icon of a row, a room or a recording, on a round grey background */
export function RowIcon({
  kind
}: {
  kind: 'room' | 'recording'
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
      {kind === 'room' ? (
        <Icon icon={Peoples} />
      ) : (
        // Its drawing fills its box, the one of a room does not: in 16px
        // instead of the 20px of the avatar, the two look the same size
        <Icon icon={Videos} className="u-w-1 u-h-1" />
      )}
    </Avatar>
  )
}
