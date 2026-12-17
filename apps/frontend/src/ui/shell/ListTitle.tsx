import { Burger, Icon } from '@linagora/twake-icons'
import { IconButton, Typography, useBreakpoints } from '@linagora/twake-mui'
import type { ReactElement } from 'react'

import { useT } from '@/ui/i18n/useI18n'
import { useOpenMenu } from '@/ui/shell/Shell'

/**
 * The title of a list view, after the button that opens the navigation where
 * it is a drawer
 */
export function ListTitle({ children }: { children: string }): ReactElement {
  const t = useT()
  const openMenu = useOpenMenu()
  const { isDesktop } = useBreakpoints()
  const title = (
    <Typography
      variant="h4"
      component="h1"
      className={isDesktop ? 'u-mt-half u-mb-1-half' : 'u-ml-1'}
    >
      {children}
    </Typography>
  )
  if (isDesktop) return title
  return (
    <div className="u-flex u-flex-items-center u-mb-1">
      <IconButton size="medium" aria-label={t('nav.open')} onClick={openMenu}>
        <Icon icon={Burger} />
      </IconButton>
      {title}
    </div>
  )
}
