import { FeedbackBarButton, getFeedbackLabels } from '@linagora/twake-feedback'
import { useColorScheme } from '@linagora/twake-mui'
import { useCallback, useEffect, type ReactElement } from 'react'

import type { FeedbackWidget } from '@/application/reporting'
import { useLang } from '@/ui/i18n/useI18n'
import { useReporting } from '@/ui/reporting/ReportingProvider'

/**
 * The feedback button of the Twake apps, when feedback is on: an icon button
 * made for the right of the top bar.
 */
export function AppFeedback(): ReactElement | null {
  const { feedback } = useReporting()

  return feedback ? <Button feedback={feedback} /> : null
}

function Button({ feedback }: { feedback: FeedbackWidget }): ReactElement {
  const lang = useLang()
  const { colorScheme = 'system' } = useColorScheme()
  // The feedback form knows light and dark only: high contrast is light
  const formScheme = colorScheme === 'contrast' ? 'light' : colorScheme

  useEffect(() => {
    feedback.setColorScheme(formScheme)
  }, [feedback, formScheme])

  // Memoized: a new function detaches the form and closes it if it is open.
  const attach = useCallback(
    (el: HTMLElement) => feedback.attach(el, getFeedbackLabels(lang)),
    [feedback, lang]
  )

  return <FeedbackBarButton attach={attach} />
}
