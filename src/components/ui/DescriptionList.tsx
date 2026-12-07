import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

// Liste libellé / valeur pour les fiches de détail
export function DescriptionList({ items, className, columns = 2 }: { items: { label: string; value: ReactNode }[]; className?: string; columns?: 1 | 2 | 3 }) {
  return (
    <dl className={cn('grid gap-x-6 gap-y-4', columns === 2 && 'sm:grid-cols-2', columns === 3 && 'sm:grid-cols-2 lg:grid-cols-3', className)}>
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="text-xs font-medium tracking-wide text-navy-400 uppercase">{item.label}</dt>
          <dd className="mt-1 text-[0.9375rem] font-medium break-words text-navy-700">{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}
