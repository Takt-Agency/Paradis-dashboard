import { useTranslation } from 'react-i18next'
import type { AuthUser, PartnerActivity } from '@/domain/types'
import { Badge } from '@/components/ui/Badge'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { cn } from '@/lib/cn'

/** Libellés des rôles d'un compte (rôle d'administration précisé) */
export function roleLabels(user: AuthUser, t: (key: string) => string) {
  return user.roles.map((r) => (r === 'admin' && user.adminRole ? t(`common:roles.adminRoles.${user.adminRole}`) : t(`common:roles.${r}`)))
}

const ROLE_TONE = { client: 'neutral', partner: 'info', admin: 'brand' } as const

// Badges des rôles d'un compte
export function RoleBadges({ user }: { user: AuthUser }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-wrap gap-1.5">
      {user.roles.map((r) => (
        <Badge key={r} tone={ROLE_TONE[r]} dot={false}>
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
