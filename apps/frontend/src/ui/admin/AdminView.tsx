import { Alert, Typography } from '@linagora/twake-mui'
import type { ReactElement, ReactNode } from 'react'

import { ListPane } from '@/ds/AppFrame/AppFrame'
import type { AdminSection } from '@/ui/admin/sections'
import { useT } from '@/ui/i18n/useI18n'
import { useDocumentTitle } from '@/ui/useDocumentTitle'

/**
 * A section of the administration: a search, its title, then its content.
 * The sidebar already says it is the administration; the tab title too.
 */
export function AdminView({
  section,
  search,
  failed,
  children
}: {
  section: AdminSection
  search?: ReactNode
  /** Whether what it shows could not be read */
  failed: boolean
  children: ReactNode
}): ReactElement {
  const t = useT()
  const title = t(`admin.tabs.${section}`)
  useDocumentTitle(`${title} - ${t('admin.title')}`)
  return (
    <ListPane>
      {/* At the top of the view, as in Twake Contacts */}
      {search && <div className="u-maw-7 u-mb-1">{search}</div>}
      <Typography variant="h3" component="h1" className="u-mb-1">
        {title}
      </Typography>
      {failed && (
        <Alert severity="error" role="alert" className="u-mb-1">
          {t('app.error')}
        </Alert>
      )}
      {children}
    </ListPane>
  )
}
