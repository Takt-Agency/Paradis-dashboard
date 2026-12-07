import i18n from 'i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { initReactI18next } from 'react-i18next'
import adminEn from './locales/en/admin.json'
import clientEn from './locales/en/client.json'
import commonEn from './locales/en/common.json'
import partnerEn from './locales/en/partner.json'
import adminFr from './locales/fr/admin.json'
import clientFr from './locales/fr/client.json'
import commonFr from './locales/fr/common.json'
import partnerFr from './locales/fr/partner.json'

export const LANGUAGES = ['fr', 'en'] as const

// Un namespace par espace : common (partagé), client, partner, admin.
// Usage : useTranslation('client') → t('bookings.title') ; t('common:actions.save') pour le commun.
i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      fr: { common: commonFr, client: clientFr, partner: partnerFr, admin: adminFr },
      en: { common: commonEn, client: clientEn, partner: partnerEn, admin: adminEn },
    },
    ns: ['common', 'client', 'partner', 'admin'],
    defaultNS: 'common',
    fallbackNS: 'common',
    fallbackLng: 'fr',
    supportedLngs: LANGUAGES,
    interpolation: { escapeValue: false },
    detection: {
      order: ['localStorage', 'navigator'],
      // Même clé que le site public : la langue choisie suit l'utilisateur d'une application à l'autre
      lookupLocalStorage: 'paradis-lang',
      caches: ['localStorage'],
    },
  })

i18n.on('languageChanged', (lng) => {
  document.documentElement.lang = lng
})

export default i18n
