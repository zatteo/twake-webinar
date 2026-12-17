import { Icon, Magnifier, Plus } from '@linagora/twake-icons'
import {
  Alert,
  CircularProgress,
  Content,
  ExtendableFab,
  IconButton,
  Layout,
  Main,
  useBreakpoints
} from '@linagora/twake-mui'
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactElement
} from 'react'
import { Outlet, useLocation } from 'react-router'

import { AppFrame, FabSlot, ViewRoot } from '@/ds/AppFrame/AppFrame'
import { useT } from '@/ui/i18n/useI18n'
import { useMe } from '@/ui/queries/account'
import { NewRoomDialog } from '@/ui/rooms/NewRoomDialog'
import { PlatformBar } from '@/ui/shell/PlatformBar'
import { AppFeedback } from '@/ui/shell/AppFeedback'
import { GlobalSearch } from '@/ui/shell/GlobalSearch'
import { LiveRoomsBanner } from '@/ui/shell/LiveRoomsBanner'
import { NavMenu } from '@/ui/shell/NavMenu'
import { SearchDialog } from '@/ui/shell/SearchDialog'

const NewRoomContext = createContext<() => void>(() => undefined)
/** Opens the dialog that creates a room. */
export const useNewRoom = () => useContext(NewRoomContext)

const OpenMenuContext = createContext<() => void>(() => undefined)
/** Opens the navigation, a drawer on a phone or a tablet. */
export const useOpenMenu = () => useContext(OpenMenuContext)

export function Shell(): ReactElement {
  const t = useT()
  const me = useMe()
  const { isMobile } = useBreakpoints()
  const { pathname } = useLocation()
  const [creating, setCreating] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [searching, setSearching] = useState(false)
  const content = useRef<HTMLDivElement>(null)
  const firstPath = useRef(pathname)

  // A new view takes the focus, so that a screen reader starts reading it.
  // A dialog the view opens keeps it, and so does the row it gives it back to.
  useEffect(() => {
    if (pathname === firstPath.current) return
    firstPath.current = ''
    const focused = document.activeElement
    const kept =
      focused !== null &&
      focused !== content.current &&
      (content.current?.parentElement?.contains(focused) === true ||
        focused.closest('[role="dialog"]') !== null)
    if (!kept) content.current?.focus()
  }, [pathname])

  const openNewRoom = () => {
    setMenuOpen(false)
    setCreating(true)
  }
  const openSearch = () => {
    setMenuOpen(false)
    setSearching(true)
  }
  const openMenu = () => {
    setMenuOpen(true)
  }
  return (
    <NewRoomContext.Provider value={openNewRoom}>
      <AppFrame
        top={
          <PlatformBar
            search={isMobile ? undefined : <GlobalSearch />}
            right={
              <>
                {isMobile && (
                  <IconButton
                    size="small"
                    aria-label={t('search.label')}
                    onClick={openSearch}
                  >
                    <Icon icon={Magnifier} />
                  </IconButton>
                )}
                <AppFeedback />
              </>
            }
          />
        }
      >
        {/* Both take the height of the window under 1024px, as if under no bar */}
        <Layout withTopBar={false} className="u-h-100">
          <NavMenu
            open={menuOpen}
            onClose={() => {
              setMenuOpen(false)
            }}
            onSearch={openSearch}
            onCreate={openNewRoom}
          />
          <Main className="u-h-100">
            <Content role={undefined}>
              <LiveRoomsBanner />
              <ViewRoot ref={content} tabIndex={-1}>
                {me.isPending ? (
                  <CircularProgress
                    className="u-m-auto"
                    aria-label={t('app.loading')}
                  />
                ) : me.isError ? (
                  <Alert severity="error" className="u-m-2">
                    {t('app.error')}
                  </Alert>
                ) : (
                  <OpenMenuContext.Provider value={openMenu}>
                    <Outlet />
                  </OpenMenuContext.Provider>
                )}
              </ViewRoot>
            </Content>
          </Main>
        </Layout>
      </AppFrame>
      <FabSlot>
        <ExtendableFab
          color="primary"
          label={t('rooms.create')}
          icon={Plus}
          onClick={openNewRoom}
        />
      </FabSlot>
      <SearchDialog
        open={searching}
        onClose={() => {
          setSearching(false)
        }}
      />
      <NewRoomDialog
        open={creating}
        onClose={() => {
          setCreating(false)
        }}
      />
    </NewRoomContext.Provider>
  )
}
