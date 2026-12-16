import { Copy, Cross, Icon, Refresh } from '@linagora/twake-icons'
import {
  Alert,
  Button,
  Chip,
  IconButton,
  Tooltip,
  useAlert
} from '@linagora/twake-mui'
import type { ReactElement } from 'react'

import {
  isAccessCode,
  isForced,
  isHidden,
  isSettingOn,
  switchedSetting,
  type RoomDetails,
  type RoomSettingName
} from '@/domain/room'
import {
  SettingsOption,
  SettingsOptionGroup,
  SettingsSwitch
} from '@/ds/SettingsOption/SettingsOption'
import { useT } from '@/ui/i18n/useI18n'
import { useMe } from '@/ui/queries/account'
import { useChangeSetting, useGenerateAccessCode } from '@/ui/queries/rooms'

// As the Preferences of Twake Mail: the settings grouped by what they are
// about, each with what it does
const GROUPS: { key: string; names: RoomSettingName[] }[] = [
  {
    key: 'access',
    names: [
      'glRequireAuthentication',
      'guestPolicy',
      'glViewerAccessCode',
      'glModeratorAccessCode'
    ]
  },
  {
    key: 'meeting',
    names: ['muteOnStart', 'glAnyoneCanStart', 'glAnyoneJoinAsModerator']
  },
  { key: 'recording', names: ['record'] }
]

/** The settings of the room the organization leaves to its owner */
export function RoomSettingsList({
  room
}: {
  room: RoomDetails
}): ReactElement {
  const t = useT()
  const me = useMe()
  const configuration = me.data?.configuration ?? null
  const canRecord = me.data?.limits.canRecord !== false
  const update = useChangeSetting(room.friendlyId)
  const generate = useGenerateAccessCode(room.friendlyId)
  const { showAlert } = useAlert()
  const copyCode = (code: string) => {
    void navigator.clipboard.writeText(code)
    showAlert({ message: t('settings.codeCopied'), severity: 'success' })
  }

  /** A button beside an access code, described by the name of the code */
  const codeAction = (
    label: string,
    icon: typeof Copy,
    titleId: string,
    onClick: () => void
  ): ReactElement => (
    <Tooltip title={t(label)}>
      <IconButton
        aria-label={t(label)}
        aria-describedby={titleId}
        onClick={onClick}
      >
        <Icon icon={icon} />
      </IconButton>
    </Tooltip>
  )

  const option = (name: RoomSettingName): ReactElement => {
    const forced = isForced(name, configuration)
    const value = room.settings[name]
    const common = {
      title: t(`settings.${name}`),
      description: t(`settings.descriptions.${name}`),
      note: forced ? t('settings.forced') : undefined,
      'data-testid': `setting-${name}`
    }
    if (!isAccessCode(name)) {
      return (
        <SettingsSwitch
          key={name}
          {...common}
          disabled={forced}
          checked={isSettingOn(name, value)}
          onChange={on => {
            update.mutate({ name, value: switchedSetting(name, on) })
          }}
        />
      )
    }
    return (
      <SettingsOption
        key={name}
        {...common}
        control={({ titleId }) => (
          <>
            {value ? (
              <>
                <Chip square label={value} data-testid={`code-${name}`} />
                {codeAction('settings.copyCode', Copy, titleId, () => {
                  copyCode(value)
                })}
                {codeAction('settings.regenerate', Refresh, titleId, () => {
                  generate.mutate(name)
                })}
                {!forced &&
                  codeAction('settings.removeCode', Cross, titleId, () => {
                    update.mutate({ name, value: '' })
                  })}
              </>
            ) : (
              <Button
                variant="ghost"
                color="secondary"
                onClick={() => {
                  generate.mutate(name)
                }}
                aria-describedby={titleId}
              >
                {t('settings.addCode')}
              </Button>
            )}
          </>
        )}
      />
    )
  }

  return (
    <div data-testid="room-settings">
      {GROUPS.map(group => {
        const names = group.names.filter(
          name => !isHidden(name, configuration, canRecord)
        )
        if (names.length === 0) return null
        return (
          <SettingsOptionGroup
            key={group.key}
            title={t(`settings.groups.${group.key}`)}
          >
            {names.map(option)}
          </SettingsOptionGroup>
        )
      })}
      {update.isError && (
        <Alert severity="error" role="alert" className="u-mt-half">
          {t('app.error')}
        </Alert>
      )}
    </div>
  )
}
