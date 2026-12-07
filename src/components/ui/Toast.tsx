import { faCircleCheck, faCircleExclamation, faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { AnimatePresence, motion } from 'motion/react'
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'

type Toast = { id: number; message: string; tone: 'success' | 'error' }
type ToastContextValue = { success: (message: string) => void; error: (message: string) => void }

const ToastContext = createContext<ToastContextValue | null>(null)
let nextId = 1

// Messages éphémères après une action (enregistré, envoyé, erreur…)
export function ToastProvider({ children }: { children: ReactNode }) {
  const { t: translate } = useTranslation()
  const [toasts, setToasts] = useState<Toast[]>([])

  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), [])
  const push = useCallback(
    (message: string, tone: Toast['tone']) => {
      const id = nextId++
      setToasts((list) => [...list, { id, message, tone }])
      setTimeout(() => dismiss(id), 4500)
    },
    [dismiss],
  )
  const value = useMemo(() => ({ success: (m: string) => push(m, 'success'), error: (m: string) => push(m, 'error') }), [push])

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
              <FontAwesomeIcon icon={t.tone === 'success' ? faCircleCheck : faCircleExclamation} className={cn(t.tone === 'success' ? 'text-emerald-400' : 'text-brand-400')} />
              <span className="flex-1">{t.message}</span>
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
