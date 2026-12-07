import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { faCalendarCheck, faUser } from '@fortawesome/free-regular-svg-icons'
import { faFileContract, faHouse, faLifeRing } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useTranslation } from 'react-i18next'
import { NavLink } from 'react-router-dom'
import { cn } from '@/lib/cn'
import { CLIENT_PATHS } from '../nav'

const TABS: { to: string; label: string; icon: IconDefinition; end?: boolean }[] = [
  { to: CLIENT_PATHS.home, label: 'bottomNav.home', icon: faHouse, end: true },
  { to: CLIENT_PATHS.bookings, label: 'bottomNav.bookings', icon: faCalendarCheck },
  { to: CLIENT_PATHS.rentals, label: 'bottomNav.rentals', icon: faFileContract },
  { to: CLIENT_PATHS.claims, label: 'bottomNav.claims', icon: faLifeRing },
  { to: CLIENT_PATHS.profile, label: 'bottomNav.profile', icon: faUser },
]

// Barre d'onglets mobile de l'Espace Client (masquée à partir de lg)
export function ClientBottomNav() {
  const { t } = useTranslation('client')
  return (
    <nav aria-label={t('bottomNav.label')} className="border-t border-navy-100 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {TABS.map((tab) => (
          <li key={tab.to}>
            <NavLink
              to={tab.to}
              end={tab.end}
              className={({ isActive }) =>
                cn(
                  'flex h-16 flex-col items-center justify-center gap-1 text-[0.6875rem] font-semibold transition-colors',
                  isActive ? 'text-brand-500' : 'text-navy-400 hover:text-navy-700',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span className={cn('grid h-7 w-12 place-items-center rounded-full transition-colors', isActive && 'bg-brand-50')}>
                    <FontAwesomeIcon icon={tab.icon} className="text-base" />
                  </span>
                  <span className="max-w-full truncate px-1">{t(tab.label)}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
