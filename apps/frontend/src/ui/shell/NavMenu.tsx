import { Icon, Magnifier, Peoples, Plus, Videos } from '@linagora/twake-icons'
import {
  Button,
  IconButton,
  Nav,
  NavIcon,
  NavItem,
  NavLink,
  NavText,
  Sidebar,
  Typography,
  useBreakpoints
} from '@linagora/twake-mui'
import type { ReactElement } from 'react'
import { useLocation, useNavigate } from 'react-router'

import { useT } from '@/ui/i18n/useI18n'

interface Entry {
  to: string
  key: string
  icon: typeof Peoples
  match: (path: string) => boolean
}

const ENTRIES: Entry[] = [
  {
    to: '/',
    key: 'nav.rooms',
    icon: Peoples,
    match: path =>
      path === '/' || path.startsWith('/rooms/') || path.startsWith('/shared/')
  },
  {
    to: '/recordings',
    key: 'nav.recordings',
    icon: Videos,
    match: path => path.startsWith('/recordings')
  }
]

/** The name of the app, its search on a phone, and the creation of a room */
function DrawerHeader({
  onSearch,
  onCreate
}: {
  onSearch: () => void
  onCreate: () => void
}): ReactElement {
  const t = useT()
  const { isMobile } = useBreakpoints()
  return (
    <div className="u-flex u-flex-items-center u-ph-1 u-pt-half">
      <Typography variant="h3" component="h2" className="u-mr-auto">
        {t('app.name')}
      </Typography>
      {isMobile && (
        <IconButton
          size="medium"
          aria-label={t('search.label')}
          onClick={onSearch}
        >
          <Icon icon={Magnifier} />
        </IconButton>
      )}
      <IconButton
        size="medium"
        color="primary"
        aria-label={t('rooms.create')}
        onClick={onCreate}
      >
        <Icon icon={Plus} />
      </IconButton>
    </div>
  )
}

/**
 * The navigation of the app: a sidebar on a desktop, else a drawer that the
 * button beside the title of a list opens. Whatever it leads to closes it.
 */
export function NavMenu({
  open,
  onClose,
  onSearch,
  onCreate
}: {
  /** Whether the drawer is open; the sidebar always is */
  open: boolean
  onClose: () => void
  onSearch: () => void
  onCreate: () => void
}): ReactElement {
  const t = useT()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { isDesktop } = useBreakpoints()
  return (
    <Sidebar
      anchor="left"
      open={open}
      onClose={onClose}
      aria-label={t('nav.label')}
    >
      {isDesktop ? (
        <div className="u-ph-1 u-pt-1">
          <Button
            fullWidth
            // The corners of the same button in Twake Drive
            className="u-bdrs-6"
            startIcon={<Icon icon={Plus} size={12} />}
            onClick={onCreate}
          >
            {t('rooms.create')}
          </Button>
        </div>
      ) : (
        <DrawerHeader onSearch={onSearch} onCreate={onCreate} />
      )}
      <Nav>
        {ENTRIES.map(({ to, key, icon, match }) => {
          const selected = match(pathname)
          return (
            <NavItem key={to} selected={selected}>
              <NavLink
                role="link"
                selected={selected}
                aria-current={selected ? 'page' : undefined}
                data-href={to}
                onClick={() => {
                  onClose()
                  void navigate(to)
                }}
              >
                <NavIcon icon={icon} />
                <NavText>{t(key)}</NavText>
              </NavLink>
            </NavItem>
          )
        })}
      </Nav>
    </Sidebar>
  )
}
