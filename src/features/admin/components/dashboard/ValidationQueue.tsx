import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { faArrowRight, faCheck, faChevronRight, faCircleCheck } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { formatRelative } from '@/lib/format'
import type { QueueItem } from '../../services/stats'

export type QueueGroup = {
  key: string
  label: string
  icon: IconDefinition
  items: QueueItem[]
  href: (item: QueueItem) => string
  listHref: string
}

// File de validation : éléments en attente avec lien direct vers la fiche
export function ValidationQueue({ groups }: { groups: QueueGroup[] }) {
  const { t } = useTranslation('admin')
  const total = groups.reduce((a, g) => a + g.items.length, 0)
  return (
    <Card className="relative h-full overflow-hidden">
      {/* Forme décorative corail en haut à droite */}
      <svg aria-hidden viewBox="0 0 220 140" className="pointer-events-none absolute top-0 right-0 h-36 w-56">
        <path d="M40 0 C 70 70, 150 100, 220 120 L220 0 Z" className="fill-brand-50" />
        <path d="M120 0 C 140 45, 180 70, 220 78 L220 0 Z" className="fill-brand-100/70" />
      </svg>

      <div className="relative flex items-center gap-4 px-5 pt-5 sm:px-6 sm:pt-6">
        <span className="grid size-14 shrink-0 place-items-center rounded-full bg-brand-500 text-xl text-white shadow-pill">
          <FontAwesomeIcon icon={faCheck} />
        </span>
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold text-navy-700 sm:text-xl">{t('dashboard.queue.title')}</h2>
          <p className="mt-0.5 text-sm text-navy-400">{t('dashboard.queue.subtitle', { count: total })}</p>
        </div>
      </div>

      {total === 0 ? (
        <EmptyState icon={faCircleCheck} title={t('dashboard.queue.empty')} className="py-10" />
      ) : (
        <div className="relative space-y-5 p-5 sm:p-6">
          {groups
            .filter((g) => g.items.length > 0)
            .map((g) => (
              <section key={g.key} aria-label={g.label} className="min-w-0">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2.5 font-display text-[0.9375rem] font-bold text-navy-700">
                    {g.label}
                    <span className="grid min-w-6 place-items-center rounded-full bg-brand-50 px-1.5 text-xs leading-6 font-bold text-brand-600">{g.items.length}</span>
                  </h3>
                  <Link to={g.listHref} className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-500 hover:text-brand-500">
                    {t('common:actions.seeAll')}
                    <FontAwesomeIcon icon={faArrowRight} className="text-[0.65rem]" />
                  </Link>
                </div>
                <ul className="space-y-2">
                  {g.items.slice(0, 3).map((item) => (
                    <li key={item.id}>
                      <Link
                        to={g.href(item)}
                        className="group flex items-center gap-3.5 rounded-2xl bg-white px-4 py-3 ring-1 ring-navy-100/80 transition-all hover:shadow-card hover:ring-navy-200"
                      >
                        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-navy-50 text-navy-700">
                          <FontAwesomeIcon icon={g.icon} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-navy-700">{item.label}</span>
                          <span className="block truncate text-xs text-navy-400">
                            {item.sub}
                            {item.at && ` · ${formatRelative(item.at)}`}
                          </span>
                        </span>
                        <FontAwesomeIcon icon={faChevronRight} className="text-xs text-navy-300 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-500" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
        </div>
      )}
    </Card>
  )
}
