import { faImage } from '@fortawesome/free-regular-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useState } from 'react'
import { cn } from '@/lib/cn'

// Photo de couverture (hébergement, événement, bien) avec repli si l'image manque
export function Cover({ src, alt = '', className }: { src?: string; alt?: string; className?: string }) {
  const [failed, setFailed] = useState(false)
  if (!src || failed) {
    return (
      <div aria-hidden className={cn('grid place-items-center bg-navy-50 text-2xl text-navy-200', className)}>
        <FontAwesomeIcon icon={faImage} />
      </div>
    )
  }
  return <img src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} className={cn('object-cover', className)} />
}
