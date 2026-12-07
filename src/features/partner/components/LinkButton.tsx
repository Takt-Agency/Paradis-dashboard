import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/Button'

type Props = {
  to: string
  disabled?: boolean
  title?: string
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'lg'
  icon?: IconDefinition
  className?: string
  children?: ReactNode
}

// Lien en forme de bouton, rendu désactivé (sans lien) quand l'action n'est pas permise
export function LinkButton({ to, disabled, title, ...rest }: Props) {
  if (disabled) return <Button {...rest} disabled title={title} />
  return <Button {...rest} to={to} />
}
