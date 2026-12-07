import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/cn'
import { Spinner } from './Spinner'

type Variant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger'
type Size = 'sm' | 'md' | 'lg'

const VARIANTS: Record<Variant, string> = {
  // Corail : action principale de l'écran (une seule par zone)
  primary: 'bg-brand-500 text-white hover:bg-brand-600 shadow-sm shadow-brand-500/20',
  secondary: 'bg-navy-700 text-white hover:bg-navy-800',
  outline: 'bg-white text-navy-700 ring-1 ring-inset ring-navy-100 hover:bg-navy-50',
  ghost: 'text-navy-600 hover:bg-navy-50 hover:text-navy-700',
  danger: 'bg-red-600 text-white hover:bg-red-700',
}

const SIZES: Record<Size, string> = {
  sm: 'h-9 gap-2 rounded-full px-4 text-sm',
  md: 'h-11 gap-2 rounded-full px-5 text-[0.9375rem]',
  lg: 'h-13 gap-2.5 rounded-full px-7 text-base',
}

type CommonProps = {
  variant?: Variant
  size?: Size
  icon?: IconDefinition
  iconRight?: IconDefinition
  loading?: boolean
  className?: string
  children?: ReactNode
}

type Props = CommonProps &
  (({ to: string } & { onClick?: never; type?: never; disabled?: never }) | ({ to?: undefined } & ButtonHTMLAttributes<HTMLButtonElement>))

export function buttonClass({ variant = 'primary', size = 'md', className }: Pick<CommonProps, 'variant' | 'size' | 'className'>) {
  return cn(
    'inline-flex shrink-0 items-center justify-center font-semibold whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-50',
    VARIANTS[variant],
    SIZES[size],
    className,
  )
}

// Bouton de la charte ; avec `to`, rendu comme lien interne
export function Button({ variant, size, icon, iconRight, loading, className, children, ...rest }: Props) {
  const content = (
    <>
      {loading ? <Spinner className="size-4" /> : icon && <FontAwesomeIcon icon={icon} className="text-[0.9em]" />}
      {children}
      {iconRight && <FontAwesomeIcon icon={iconRight} className="text-[0.85em]" />}
    </>
  )
  if (rest.to !== undefined) {
    return (
      <Link to={rest.to} className={buttonClass({ variant, size, className })}>
        {content}
      </Link>
    )
  }
  const { type = 'button', disabled, ...buttonProps } = rest
  return (
    <button type={type} disabled={disabled || loading} aria-busy={loading || undefined} className={buttonClass({ variant, size, className })} {...buttonProps}>
      {content}
    </button>
  )
}

/** Bouton icône seule — `label` obligatoire (lecteurs d'écran) */
export function IconButton({
  icon,
  label,
  className,
  ...rest
}: { icon: IconDefinition; label: string } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        'grid size-10 shrink-0 place-items-center rounded-full text-navy-500 transition-colors hover:bg-navy-50 hover:text-navy-700 disabled:opacity-40',
        className,
      )}
      {...rest}
    >
      <FontAwesomeIcon icon={icon} />
    </button>
  )
}
