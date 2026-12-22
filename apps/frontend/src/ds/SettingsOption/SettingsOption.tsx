// Upstream to twake-ui: yes, with Twake Mail's, whose Preferences these
// follow: groups under a heading, one list item per option (its title, what
// it does, its control at the end), the switch named by its title.
import { Icon, Lock } from '@linagora/twake-icons'
import {
  List,
  ListItem,
  ListItemText,
  styled,
  Switch,
  Typography
} from '@linagora/twake-mui'
import { useId, type ReactElement, type ReactNode } from 'react'

// Centred on the capitals beside it, whose height the font gives (`cap`):
// centred on the line, it sits lower than the text in some fonts.
const NoteIcon = styled(Icon)({ verticalAlign: 'calc((1cap - 1em) / 2)' })

export interface SettingsOptionGroupProps {
  title: string
  children: ReactNode
}

/** A few options under their heading (an `h2`) */
export function SettingsOptionGroup({
  title,
  children
}: SettingsOptionGroupProps): ReactElement {
  const titleId = useId()
  return (
    <section aria-labelledby={titleId} className="u-mb-1">
      <Typography
        id={titleId}
        component="h2"
        variant="body2"
        color="textPrimary"
      >
        {title}
      </Typography>
      <List disablePadding>{children}</List>
    </section>
  )
}

export interface SettingsOptionProps {
  title: string
  description?: string
  /** On the row, for the tests */
  'data-testid'?: string
  /** Under the description, with a lock: who set the option for the user */
  note?: string | undefined
  disabled?: boolean
  /**
   * The control at the end, given the id of the title, which names it, and
   * those of the description and the note, which describe it
   */
  control: (ids: { titleId: string; describedBy: string }) => ReactNode
}

/** An option of the settings, one row: title and description, control */
export function SettingsOption({
  title,
  description,
  note,
  disabled = false,
  control,
  'data-testid': testId
}: SettingsOptionProps): ReactElement {
  const titleId = useId()
  const descriptionId = useId()
  const noteId = useId()
  const describedBy =
    note === undefined ? descriptionId : `${descriptionId} ${noteId}`
  return (
    <ListItem ellipsis={false} className="u-flex-wrap" data-testid={testId}>
      <ListItemText
        className="u-w-4 u-mr-1"
        primary={title}
        secondary={
          <>
            <span id={descriptionId}>{description}</span>
            {note !== undefined && (
              <span id={noteId} className="u-db">
                <NoteIcon
                  icon={Lock}
                  size="1em"
                  className="u-mr-half"
                  aria-hidden
                />
                {note}
              </span>
            )}
          </>
        }
        slotProps={{
          primary: {
            id: titleId,
            color: disabled ? 'textDisabled' : 'textPrimary'
          }
        }}
      />
      <div className="u-flex u-flex-items-center u-flex-shrink-0">
        {control({ titleId, describedBy })}
      </div>
    </ListItem>
  )
}

export interface SettingsSwitchProps extends Omit<
  SettingsOptionProps,
  'control'
> {
  checked: boolean
  onChange: (checked: boolean) => void
}

/** An option turned on or off, its switch named by its title */
export function SettingsSwitch({
  checked,
  onChange,
  ...option
}: SettingsSwitchProps): ReactElement {
  return (
    <SettingsOption
      {...option}
      control={({ titleId, describedBy }) => (
        <Switch
          checked={checked}
          disabled={option.disabled}
          disableRipple
          onChange={(_event, on) => {
            onChange(on)
          }}
          slotProps={{
            input: {
              'aria-labelledby': titleId,
              'aria-describedby': describedBy
            }
          }}
        />
      )}
    />
  )
}
