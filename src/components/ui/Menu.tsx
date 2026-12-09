import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useRef, useState, type ReactNode } from 'react'
import { useDismiss } from '@/hooks/useDismiss'
import { cn } from '@/lib/cn'

// Menu déroulant / popover ancré sous son déclencheur
export function Menu({
  trigger,
  children,
  align = 'right',
  up = false,
  className,
}: {
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode
  children: (close: () => void) => ReactNode
  align?: 'left' | 'right'
  /** Ouvre le menu au-dessus du déclencheur */
  up?: boolean
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const close = useCallback(() => setOpen(false), [])
  useDismiss(ref, open, close)

  return (
    <div ref={ref} className="relative">
      {trigger({ open, toggle: () => setOpen((o) => !o) })}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: up ? -6 : 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: up ? -6 : 6, scale: 0.98 }}
            transition={{ duration: 0.15 }}
            className={cn(
              'absolute z-40 min-w-56 rounded-2xl bg-white p-1.5 shadow-xl ring-1 shadow-navy-700/10 ring-navy-100',
              up ? 'bottom-full mb-2' : 'top-full mt-2',
              align === 'right' ? (up ? 'right-0 origin-bottom-right' : 'right-0 origin-top-right') : up ? 'left-0 origin-bottom-left' : 'left-0 origin-top-left',
              className,
            )}
          >
            {children(close)}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function MenuItem({ children, onClick, className, danger }: { children: ReactNode; onClick?: () => void; className?: string; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors', danger ? 'text-red-600 hover:bg-red-50' : 'text-navy-600 hover:bg-navy-50 hover:text-navy-700', className)}
    >
      {children}
    </button>
  )
}
