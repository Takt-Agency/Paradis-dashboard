import { faArrowRightFromBracket } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useTranslation } from 'react-i18next'
import { Link, NavLink } from 'react-router-dom'
import iconWhite from '@/assets/brand/icon-white.png'
import logo from '@/assets/brand/logo-horizontal-white.png'
import { useCurrentUser } from '@/auth/AuthProvider'
import type { UserRole } from '@/domain/types'
import { cn } from '@/lib/cn'
import { SITE_URL } from '@/lib/env'
import { SPACE_HOME } from '@/lib/routes'
import type { NavSection } from './nav'

type Props = {
  space: UserRole
  nav: NavSection[]
  namespace: string
  /** Version réduite (icônes seules) sur ordinateur */
  collapsed?: boolean
  onNavigate?: () => void
}

// Menu latéral navy d'un espace : seules les entrées autorisées pour l'utilisateur sont affichées
export function Sidebar({ space, nav, namespace, collapsed = false, onNavigate }: Props) {
  const { t } = useTranslation(namespace)
  const user = useCurrentUser()

  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-sidebar text-navy-100">
      {/* Vagues décoratives en bas du menu */}
      <svg aria-hidden viewBox="0 0 288 220" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 bottom-0 h-36 w-full">
        <path d="M0 120 C 70 60, 150 170, 288 70 L288 220 L0 220 Z" className="fill-navy-700/70" />
        <path d="M0 160 C 80 110, 170 200, 288 120 L288 220 L0 220 Z" className="fill-brand-500/10" />
        <path d="M0 195 C 90 150, 180 225, 288 170 L288 220 L0 220 Z" className="fill-brand-500/20" />
      </svg>

      <div className={cn('relative pt-7 pb-6', collapsed ? 'px-4' : 'px-7')}>
        <Link to={SPACE_HOME[space]} onClick={onNavigate} className="block" aria-label="Paradis Direct">
          {collapsed ? <img src={iconWhite} alt="" className="mx-auto size-10" /> : <img src={logo} alt="" className="h-10 w-auto" />}
        </Link>
        {!collapsed && (
          <p className="mt-3 text-[0.6875rem] font-bold tracking-[0.32em] text-white/80 uppercase">{t(`common:app.spaces.${space}`)}</p>
        )}
      </div>

      <nav className={cn('no-scrollbar relative flex-1 space-y-5 overflow-y-auto pb-6', collapsed ? 'px-3' : 'px-4')}>
        {nav.map((section, i) => {
          const items = section.items.filter((item) => !item.visible || item.visible(user))
          if (items.length === 0) return null
          return (
            <div key={section.title ?? i}>
              {section.title &&
                (collapsed ? (
                  <div aria-hidden className="mx-auto mb-2 h-px w-8 bg-white/15" />
                ) : (
                  <p className="mb-2 px-4 text-xs font-semibold tracking-[0.06em] text-navy-200/80 uppercase">{t(section.title)}</p>
                ))}
              <ul className="space-y-1">
                {items.map((item) => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      onClick={onNavigate}
                      title={collapsed ? t(item.label) : undefined}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-3.5 rounded-full text-[0.875rem] leading-snug font-medium transition-all duration-200',
                          collapsed ? 'mx-auto size-11 justify-center' : 'px-4 py-2.5',
                          isActive
                            ? 'bg-gradient-to-r from-brand-500 to-brand-400 font-bold text-white shadow-pill'
                            : 'text-white/90 hover:bg-white/8 hover:text-white',
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <FontAwesomeIcon icon={item.icon} className={cn('w-5 text-[1.05rem]', isActive ? 'text-white' : 'text-navy-100')} />
                          {collapsed ? <span className="sr-only">{t(item.label)}</span> : t(item.label)}
                        </>
                      )}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </nav>

      <div className={cn('relative pb-6', collapsed ? 'px-3' : 'px-4')}>
        <div aria-hidden className="mx-3 mb-3 h-px bg-white/15" />
        <a
          href={SITE_URL}
          title={collapsed ? t('common:app.backToSite') : undefined}
          className={cn(
            'flex items-center gap-3.5 rounded-full text-[0.9375rem] font-medium text-navy-100 hover:bg-white/8 hover:text-white',
            collapsed ? 'mx-auto size-11 justify-center' : 'px-4 py-2',
          )}
        >
          <FontAwesomeIcon icon={faArrowRightFromBracket} className="w-5 text-navy-200" />
          {collapsed ? <span className="sr-only">{t('common:app.backToSite')}</span> : t('common:app.backToSite')}
        </a>
      </div>
    </div>
  )
}
