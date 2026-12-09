import {
  faCoins,
  faHeadset,
  faHouse,
  faShieldHalved,
  faUser,
  faUserGear,
  faUserTie,
  faUsers,
} from '@fortawesome/free-solid-svg-icons'
import { useTranslation } from 'react-i18next'
import type { Tone } from '@/domain/statuses'
import type { AdminRole, AuthUser, PartnerActivity } from '@/domain/types'
import { Badge } from '@/components/ui/Badge'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { cn } from '@/lib/cn'

/** Libellés des rôles d'un compte (rôle d'administration précisé) */
export function roleLabels(user: AuthUser, t: (key: string) => string) {
  return user.roles.map((r) => (r === 'admin' && user.adminRole ? t(`common:roles.adminRoles.${user.adminRole}`) : t(`common:roles.${r}`)))
}

const ROLE_STYLE = {
  client: { tone: 'violet', icon: faUser },
  partner: { tone: 'info', icon: faUsers },
} as const satisfies Record<'client' | 'partner', { tone: Tone; icon: unknown }>

const ADMIN_ROLE_STYLE = {
  superAdmin: { tone: 'brand', icon: faShieldHalved },
  admin: { tone: 'brand', icon: faUserGear },
  manager: { tone: 'info', icon: faUserTie },
  support: { tone: 'violet', icon: faHeadset },
  realEstate: { tone: 'danger', icon: faHouse },
  finance: { tone: 'warning', icon: faCoins },
} as const satisfies Record<AdminRole, { tone: Tone; icon: unknown }>

function roleStyle(role: AuthUser['roles'][number], adminRole?: AdminRole) {
  if (role === 'admin') return ADMIN_ROLE_STYLE[adminRole ?? 'admin']
  return ROLE_STYLE[role]
}

// Badges des rôles d'un compte
export function RoleBadges({ user }: { user: AuthUser }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-wrap gap-1.5">
      {user.roles.map((r) => (
        <Badge key={r} {...roleStyle(r, user.adminRole)}>
          {r === 'admin' && user.adminRole ? t(`roles.adminRoles.${user.adminRole}`) : t(`roles.${r}`)}
        </Badge>
      ))}
    </div>
  )
}

// Badges des activités d'un partenaire
export function ActivityBadges({ activities }: { activities: PartnerActivity[] }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-wrap gap-1.5">
      {activities.map((a) => (
        <Badge key={a} tone="neutral" dot={false}>
          {t(`roles.activities.${a}`)}
        </Badge>
      ))}
    </div>
  )
}

// Compteur d'annulations « 2 / 3 » avec jauge : orange à la tolérance - 1, rouge au seuil
export function CancellationCounter({ count, tolerance, className }: { count: number; tolerance: number; className?: string }) {
  const { t } = useTranslation('admin')
  const tone = count >= tolerance ? 'danger' : count >= tolerance - 1 ? 'warning' : 'success'
  return (
    <div className={cn('w-32', className)}>
      <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
        <span className={cn('font-bold', tone === 'danger' ? 'text-red-600' : tone === 'warning' ? 'text-amber-600' : 'text-navy-700')}>
          {count} / {tolerance}
        </span>
        {count >= tolerance && <span className="font-semibold text-red-600">{t('partners.thresholdBadge')}</span>}
      </div>
      <ProgressBar value={count} max={tolerance} tone={tone} label={t('partners.counterValue', { count, tolerance })} />
    </div>
  )
}
