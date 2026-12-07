import { faCircleNotch } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'

export function Spinner({ className }: { className?: string }) {
  return <FontAwesomeIcon icon={faCircleNotch} spin className={cn('text-current', className)} aria-hidden />
}

export function FullPageSpinner() {
  const { t } = useTranslation()
  return (
    <div className="grid min-h-dvh place-items-center bg-surface" role="status">
      <div className="flex flex-col items-center gap-3 text-navy-400">
        <Spinner className="text-2xl text-brand-500" />
        <span className="text-sm">{t('states.loading')}</span>
      </div>
    </div>
  )
}
