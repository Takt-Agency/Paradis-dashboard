import { useTranslation } from 'react-i18next'
import { useCurrentUser } from '@/auth/AuthProvider'
import { isPartnerPending, isPartnerReadOnly } from '@/auth/permissions'
import { AppShell } from '@/components/layout/AppShell'
import { Alert } from '@/components/ui/Alert'
import { PARTNER_NAV, PARTNER_PATHS } from './nav'

// Espace Partenaire avec le bandeau de statut du compte (en attente / bloqué)
export function PartnerLayout() {
  const { t } = useTranslation()
  const user = useCurrentUser()
  const banner = isPartnerReadOnly(user) ? (
    <Alert tone="danger" title={t('account.blockedTitle')}>{t('account.blockedBody')}</Alert>
  ) : isPartnerPending(user) ? (
    <Alert tone="warning" title={t('account.pendingTitle')}>{t('account.pendingBody')}</Alert>
  ) : undefined
  return <AppShell space="partner" nav={PARTNER_NAV} namespace="partner" profilePath={PARTNER_PATHS.profile} banner={banner} />
}
