import { faBars, faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useLocation } from 'react-router-dom'
import type { UserRole } from '@/domain/types'
import { IconButton } from '@/components/ui/Button'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { cn } from '@/lib/cn'
import { USE_MOCKS } from '@/lib/env'
import { SPACE_HOME } from '@/lib/routes'
import { AssistantBubble } from '@/components/assistant/AssistantBubble'
import { AccountMenu } from './AccountMenu'
import { GlobalSearch } from './GlobalSearch'
import { LanguageMenu } from './LanguageMenu'
import type { NavSection } from './nav'
import { NavContext } from './NavContext'
import { NotificationsMenu } from './NotificationsMenu'
import { Sidebar } from './Sidebar'

type Props = {
  space: UserRole
  nav: NavSection[]
  /** Namespace i18n des libellés du menu */
  namespace: string
  profilePath?: string
  /** Bandeau affiché au-dessus du contenu (compte en attente, bloqué…) */
  banner?: ReactNode
  /** Barre d'onglets mobile en bas d'écran (Espace Client) */
  bottomNav?: ReactNode
}

const COLLAPSE_KEY = 'paradis-dashboard-sidebar-collapsed'

// Structure commune des trois espaces : menu latéral, en-tête, contenu
export function AppShell({ space, nav, namespace, profilePath, banner, bottomNav }: Props) {
  const { t } = useTranslation()
  const [drawerOpen, setDrawerOpen] = useState(false)
  // Menu réduit (icônes seules) sur ordinateur, mémorisé d'une visite à l'autre
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === '1')
  const isDesktop = useMediaQuery('(min-width: 64rem)')
  const { pathname } = useLocation()

  // Remonte en haut de page et ferme le menu mobile à chaque navigation
  useEffect(() => {
    window.scrollTo(0, 0)
    setDrawerOpen(false)
  }, [pathname])

  const toggleMenu = () => {
    if (!isDesktop) return setDrawerOpen(true)
    setCollapsed((c) => {
      localStorage.setItem(COLLAPSE_KEY, c ? '0' : '1')
      return !c
    })
  }

  return (
    <div className={cn('min-h-dvh transition-[padding] duration-300', collapsed ? 'lg:pl-[5.5rem]' : 'lg:pl-72')}>
      <aside className={cn('fixed inset-y-0 left-0 z-30 hidden transition-[width] duration-300 lg:block', collapsed ? 'w-[5.5rem]' : 'w-72')}>
        <Sidebar space={space} nav={nav} namespace={namespace} collapsed={collapsed} />
      </aside>

      <AnimatePresence>
        {drawerOpen && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <motion.div className="absolute inset-0 bg-navy-900/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setDrawerOpen(false)} />
            <motion.aside
              className="absolute inset-y-0 left-0 w-[min(18rem,85vw)] shadow-2xl"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            >
              <Sidebar space={space} nav={nav} namespace={namespace} onNavigate={() => setDrawerOpen(false)} />
              <IconButton icon={faXmark} label={t('app.closeMenu')} onClick={() => setDrawerOpen(false)} className="absolute top-6 right-3 text-white hover:bg-white/10 hover:text-white" />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <header className="sticky top-0 z-20 bg-canvas/70 backdrop-blur-md">
        <div className="flex h-18 items-center gap-2 px-4 sm:h-20 sm:gap-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={toggleMenu}
            aria-label={isDesktop ? t(collapsed ? 'app.expandMenu' : 'app.collapseMenu') : t('app.openMenu')}
            aria-expanded={isDesktop ? !collapsed : drawerOpen}
            className="grid size-11 shrink-0 place-items-center rounded-full bg-white text-navy-700 shadow-card ring-1 ring-navy-100/50 transition-colors hover:text-brand-500"
          >
            <FontAwesomeIcon icon={faBars} />
          </button>
          <GlobalSearch nav={nav} namespace={namespace} className="hidden w-full max-w-xl md:block" />
          <div className="flex-1" />
          {USE_MOCKS && (
            <span className="hidden items-center gap-2 rounded-full bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-100 sm:inline-flex">
              <span aria-hidden className="size-2 rounded-full bg-emerald-500" />
              {t('app.demoMode')}
            </span>
          )}
          <LanguageMenu />
          <NotificationsMenu allPath={space === 'admin' ? undefined : `${SPACE_HOME[space]}/notifications`} />
          <AccountMenu space={space} profilePath={profilePath} />
        </div>
      </header>

      <main className={bottomNav ? 'pb-24 lg:pb-0' : undefined}>
        <div className="mx-auto w-full max-w-[96rem] px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
          {banner && <div className="mb-6">{banner}</div>}
          <NavContext.Provider value={nav}>
            <Outlet />
          </NavContext.Provider>
        </div>
      </main>

      {bottomNav && <div className="fixed inset-x-0 bottom-0 z-20 lg:hidden">{bottomNav}</div>}

      {/* Bulle de l'assistant IA : espaces Client et Partenaire seulement (CDC §3) */}
      {space !== 'admin' && <AssistantBubble space={space} aboveBottomNav={Boolean(bottomNav)} />}
    </div>
  )
}
