import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { faCalendar } from '@fortawesome/free-regular-svg-icons'
import { faChevronRight } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useEffect, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router-dom'
import { useNavSections } from '@/components/layout/NavContext'
import { cn } from '@/lib/cn'

export type Crumb = { label: string; to?: string }

type Props = {
  title: string
  subtitle?: ReactNode
  breadcrumb?: Crumb[]
  actions?: ReactNode
  /** Pictogramme corail à gauche du titre (pages d'accueil des espaces) */
  icon?: IconDefinition
  /** Ligne d'information sous le titre, précédée d'un calendrier (ex. période affichée) */
  meta?: ReactNode
  className?: string
}

// En-tête de page : fil d'Ariane, titre, sous-titre, actions. Met aussi à jour le titre de l'onglet.
export function PageHeader({ title, subtitle, breadcrumb, actions, icon, meta, className }: Props) {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const nav = useNavSections()
  // Page principale (sans fil d'Ariane) : reprend l'icône de son entrée de menu
  const navIcon = breadcrumb?.length ? undefined : nav.flatMap((s) => s.items).find((item) => item.to === pathname.replace(/\/$/, ''))?.icon
  const shownIcon = icon ?? navIcon
  useEffect(() => {
    document.title = `${title} · Paradis Direct`
  }, [title])

  return (
    <header className={cn('mb-6 sm:mb-8', className)}>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          {breadcrumb && breadcrumb.length > 0 && (
            <nav aria-label={t('app.breadcrumb')} className="mb-3">
              <ol className="flex flex-wrap items-center gap-2 text-sm text-navy-400">
                {breadcrumb.map((c, i) => (
                  <li key={`${c.label}-${i}`} className="flex items-center gap-2">
                    {i > 0 && <FontAwesomeIcon icon={faChevronRight} className="text-[0.6rem] text-navy-300" />}
                    {c.to ? (
                      <Link to={c.to} className="font-medium hover:text-navy-700">
                        {c.label}
                      </Link>
                    ) : (
                      <span aria-current="page" className="text-navy-600">
                        {c.label}
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            </nav>
          )}
          <div className="flex items-center gap-4">
            {shownIcon && (
              <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-50 text-[1.35rem] text-brand-500 sm:size-14 sm:text-[1.6rem]">
                <FontAwesomeIcon icon={shownIcon} />
              </span>
            )}
            <div className="min-w-0">
              <h1 className="font-display text-[1.75rem] leading-tight font-extrabold tracking-tight text-navy-700 sm:text-[2.25rem]">{title}</h1>
              {subtitle && <p className="mt-1 text-[0.9375rem] text-navy-500">{subtitle}</p>}
            </div>
          </div>
        </div>
        {actions && <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 lg:pt-1">{actions}</div>}
      </div>
      {meta && (
        <p className="mt-4 flex items-center gap-2 text-sm text-navy-500">
          <FontAwesomeIcon icon={faCalendar} className="text-navy-400" />
          {meta}
        </p>
      )}
    </header>
  )
}
