import { useTranslation } from 'react-i18next'
import logo from '@/assets/brand/logo-horizontal-color.png'
import { Paragraphs } from './LangSwitch'

/** Remplace les variables {{nom}} par leur valeur (variable inconnue laissée telle quelle) */
export const renderTemplate = (text: string, values: Record<string, string>) =>
  text.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, name: string) => values[name] ?? match)

/** Variables utilisées dans le texte mais non proposées pour ce modèle */
export const unknownVariables = (text: string, allowed: string[]) =>
  [...new Set([...text.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]))].filter((v) => !allowed.includes(v))

// Aperçu d'un email système avec des valeurs d'exemple
export function EmailPreview({ subject, body, values }: { subject: string; body: string; values: Record<string, string> }) {
  const { t } = useTranslation('admin')
  return (
    <div className="overflow-hidden rounded-2xl bg-surface ring-1 ring-navy-100">
      <div className="border-b border-navy-100 bg-white px-5 py-3 text-sm">
        <p className="text-navy-400">
          {t('emails.preview.from')} <span className="font-medium text-navy-600">Paradis Direct &lt;no-reply@paradis-direct.bj&gt;</span>
        </p>
        <p className="mt-1 font-semibold text-navy-700">{renderTemplate(subject, values) || t('emails.preview.noSubject')}</p>
      </div>
      <div className="p-4 sm:p-6">
        <div className="mx-auto max-w-lg rounded-3xl bg-white p-6 shadow-card ring-1 ring-navy-100/40">
          <img src={logo} alt="Paradis Direct" className="mb-5 h-7 w-auto" />
          <Paragraphs text={renderTemplate(body, values)} />
          <p className="mt-6 border-t border-navy-50 pt-4 text-xs text-navy-300">{t('emails.preview.footer')}</p>
        </div>
      </div>
    </div>
  )
}
