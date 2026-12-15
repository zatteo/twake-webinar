// The sort of a list without column headers: a button saying the current
// sort, which opens the others.
// Upstream candidate: twake-mui sorts by the headers of a table only.
import { Bottom, Check, Icon } from '@linagora/twake-icons'
import {
  Button,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem
} from '@linagora/twake-mui'
import { useState, type ReactElement } from 'react'

export interface SortMenuProps<Value extends string> {
  /** Accessible name of the button, before the current sort */
  label: string
  options: { value: Value; label: string }[]
  value: Value
  onChange: (value: Value) => void
}

export function SortMenu<Value extends string>({
  label,
  options,
  value,
  onChange
}: SortMenuProps<Value>): ReactElement {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const current = options.find(option => option.value === value)?.label ?? ''
  return (
    <>
      <Button
        variant="text"
        size="small"
        color="inherit"
        endIcon={<Icon icon={Bottom} size={12} />}
        aria-label={`${label}: ${current}`}
        aria-haspopup="menu"
        aria-expanded={anchor !== null}
        onClick={event => {
          setAnchor(event.currentTarget)
        }}
      >
        {current}
      </Button>
      <Menu
        open={anchor !== null}
        anchorEl={anchor}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        onClose={() => {
          setAnchor(null)
        }}
      >
        {options.map(option => (
          <MenuItem
            key={option.value}
            role="menuitemradio"
            aria-checked={option.value === value}
            selected={option.value === value}
            onClick={() => {
              setAnchor(null)
              onChange(option.value)
            }}
          >
            <ListItemIcon>
              {option.value === value && <Icon icon={Check} />}
            </ListItemIcon>
            <ListItemText primary={option.label} />
          </MenuItem>
        ))}
      </Menu>
    </>
  )
}
