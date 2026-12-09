/// <reference types="vite-plugin-pwa/react" />
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { useToast } from '@/components/ui/Toast'

// Enregistre le service worker (PWA) et propose de recharger quand une nouvelle version est disponible
export function UpdatePrompt() {
  const { t } = useTranslation()
  const toast = useToast()
  const toastId = useRef<number | null>(null)
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    // Vérifie une nouvelle version toutes les heures tant que l'application reste ouverte
    onRegisteredSW(_url, registration) {
      if (registration) setInterval(() => registration.update().catch(() => undefined), 60 * 60 * 1000)
    },
  })

  useEffect(() => {
    if (!needRefresh || toastId.current !== null) return
    toastId.current = toast.info(t('pwa.updateAvailable'), {
      duration: 0,
      action: { label: t('pwa.reload'), onClick: () => void updateServiceWorker(true) },
    })
    return () => {
      if (toastId.current !== null) {
        toast.dismiss(toastId.current)
        toastId.current = null
      }
      setNeedRefresh(false)
    }
  }, [needRefresh, setNeedRefresh, toast, t, updateServiceWorker])

  return null
}
