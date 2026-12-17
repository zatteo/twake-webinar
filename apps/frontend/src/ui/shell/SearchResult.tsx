import { Typography } from '@linagora/twake-mui'
import type { ReactElement, ReactNode } from 'react'

import { scopeOf } from '@/domain/room'
import { formatShortDate, useLang, useT } from '@/ui/i18n/useI18n'
import { RowIcon } from '@/ui/shell/RowIcon'
import { nameOf, type Result } from '@/ui/shell/searchResults'

function Detail({ children }: { children: ReactNode }): ReactElement {
  return (
    <Typography variant="caption" color="textSecondary" component="p" noWrap>
      {children}
    </Typography>
  )
}

/** What the row of a result shows: its icon, its name and where it comes from */
export function SearchResult({ result }: { result: Result }): ReactElement {
  const t = useT()
  const lang = useLang()
  return (
    <>
      <RowIcon kind={result.kind} />
      <div className="u-ellipsis">
        <Typography variant="body2" color="textPrimary" noWrap>
          {nameOf(result)}
        </Typography>
        {result.kind === 'recording' && (
          <Detail>
            {[
              result.recording.room.name,
              formatShortDate(result.recording.recordedAt, lang)
            ].join(' · ')}
          </Detail>
        )}
        {result.kind === 'room' && scopeOf(result.room) === 'shared' && (
          <Detail>
            {t('rooms.sharedBy', {
              name: result.room.owner.name ?? result.room.owner.email
            })}
          </Detail>
        )}
      </div>
    </>
  )
}
