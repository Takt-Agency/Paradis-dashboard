import { faCircleCheck, faCircleExclamation, faCircleInfo, faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { AnimatePresence, motion } from 'motion/react'
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'

type ToastAction = { label: string; onClick: () => void }
type Toast = { id: number; message: string; tone: 'success' | 'error' | 'info'; action?: ToastAction }
type ToastOptions = {
  /** Bouton d'action dans le toast (ex. « Recharger ») */
  action?: ToastAction
  /** Durée d'affichage en ms ; 0 = reste affiché jusqu'à fermeture */
  duration?: number
}
type ToastContextValue = {
  success: (message: string) => void
  error: (message: string) => void
  /** Message neutre, avec action et durée au choix (mise à jour disponible…) */
  info: (message: string, options?: ToastOptions) => number
  dismiss: (id: number) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)
let nextId = 1

// Messages éphémères après une action (enregistré, envoyé, erreur…)
export function ToastProvider({ children }: { children: ReactNode }) {
  const { t: translate } = useTranslation()
  const [toasts, setToasts] = useState<Toast[]>([])

  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), [])
  const push = useCallback(
    (message: string, tone: Toast['tone'], options: ToastOptions = {}) => {
      const id = nextId++
      setToasts((list) => [...list, { id, message, tone, action: options.action }])
      const duration = options.duration ?? 4500
      if (duration > 0) setTimeout(() => dismiss(id), duration)
      return id
    },
    [dismiss],
  )
  const value = useMemo<ToastContextValue>(
    () => ({
      success: (m) => void push(m, 'success'),
      error: (m) => void push(m, 'error'),
      info: (m, options) => push(m, 'info', options),
      dismiss,
    }),
    [push, dismiss],
  )

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] lg:bottom-6 flex flex-col items-center gap-2 px-4 sm:right-6 sm:left-auto sm:items-end">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              className="pointer-events-auto flex max-w-sm items-center gap-3 rounded-2xl bg-navy-800 py-3 pr-3 pl-4 text-sm text-white shadow-xl"
            >
              <FontAwesomeIcon
                icon={t.tone === 'success' ? faCircleCheck : t.tone === 'info' ? faCircleInfo : faCircleExclamation}
                className={cn(t.tone === 'success' ? 'text-emerald-400' : t.tone === 'info' ? 'text-turquoise-100' : 'text-brand-400')}
              />
              <span className="flex-1">{t.message}</span>
              {t.action && (
                <button
                  type="button"
                  onClick={() => {
                    t.action!.onClick()
                    dismiss(t.id)
                  }}
                  className="rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold whitespace-nowrap hover:bg-white/25"
                >
                  {t.action.label}
                </button>
              )}
              <button type="button" onClick={() => dismiss(t.id)} aria-label={translate('actions.close')} className="grid size-7 place-items-center rounded-lg text-navy-200 hover:bg-white/10">
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast doit être utilisé dans <ToastProvider>')
  return ctx
}
