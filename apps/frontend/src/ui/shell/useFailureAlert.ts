import { useAlert } from '@linagora/twake-mui'

import { useT } from '@/ui/i18n/useI18n'

/** Says that a change failed, for those no dialog or form says it for */
export function useFailureAlert(): () => void {
  const t = useT()
  const { showAlert } = useAlert()
  return () => {
    showAlert({ message: t('app.error'), severity: 'error' })
  }
}
