import { cn } from '@/lib/cn'

// Initiales sur fond bleu pervenche, ou photo si disponible
export function Avatar({ name, src, className }: { name: string; src?: string; className?: string }) {
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('')
  return src ? (
    <img src={src} alt="" className={cn('size-10 shrink-0 rounded-full object-cover', className)} />
  ) : (
    <span aria-hidden className={cn('grid size-10 shrink-0 place-items-center rounded-full bg-[#e3eaf8] text-sm font-bold text-navy-600 ring-1 ring-white', className)}>
      {initials}
    </span>
  )
}
