import { cn } from '@/lib/cn'

export type TabItem<K extends string> = { key: K; label: string; count?: number }

// Onglets en pilule (même style que le sélecteur de période) : actif en navy souligné de corail
export function Tabs<K extends string>({ items, value, onChange, className }: { items: TabItem<K>[]; value: K; onChange: (key: K) => void; className?: string }) {
  return (
    <div className={cn('max-w-full', className)}>
      <div role="tablist" className="no-scrollbar inline-flex max-w-full gap-1 overflow-x-auto rounded-full bg-white p-1.5 shadow-card ring-1 ring-navy-100/50">
        {items.map((item) => {
          const active = item.key === value
          return (
            <button
              key={item.key}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => onChange(item.key)}
              className={cn(
                'relative flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold whitespace-nowrap transition-colors',
                active ? 'bg-navy-700 text-white shadow-md shadow-navy-700/25' : 'text-navy-500 hover:bg-navy-50 hover:text-navy-700',
              )}
            >
              {item.label}
              {item.count !== undefined && (
                <span className={cn('rounded-full px-2 py-0.5 text-xs', active ? 'bg-white/15 text-white' : 'bg-navy-50 text-navy-500')}>{item.count}</span>
              )}
              {active && <span aria-hidden className="absolute -bottom-0.5 left-1/2 h-1 w-6 -translate-x-1/2 rounded-full bg-brand-500" />}
            </button>
          )
        })}
      </div>
    </div>
  )
}
