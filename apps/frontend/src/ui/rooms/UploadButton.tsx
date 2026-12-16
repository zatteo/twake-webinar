import { Icon } from '@linagora/twake-icons'
import { Button } from '@linagora/twake-mui'
import type { ComponentProps, ReactElement } from 'react'

// The extensions of PRESENTATION_TYPES
const ACCEPTED = '.pdf,.ppt,.pptx,.odp,.png,.jpg,.jpeg'

/** Uploads the presentation the person picks on their computer */
export function UploadButton({
  label,
  icon,
  loading,
  onFile
}: {
  label: string
  icon: ComponentProps<typeof Icon>['icon']
  loading: boolean
  onFile: (file: File) => void
}): ReactElement {
  return (
    <Button
      variant="ghost"
      color="secondary"
      size="small"
      component="label"
      className="u-mr-half"
      startIcon={<Icon icon={icon} />}
      loading={loading}
      loadingPosition="start"
    >
      {label}
      <input
        hidden
        type="file"
        data-testid="presentation-input"
        accept={ACCEPTED}
        onChange={event => {
          const file = event.target.files?.[0]
          if (file) onFile(file)
          event.target.value = ''
        }}
      />
    </Button>
  )
}
