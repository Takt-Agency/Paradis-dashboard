import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { PageHeader } from '@/components/ui/PageHeader'
import { Tabs } from '@/components/ui/Tabs'
import { AssistantConversations } from '../components/platform/AssistantConversations'
import { AssistantInsights } from '../components/platform/AssistantInsights'
import { KnowledgeTab, UnansweredTab } from '../components/platform/AssistantKnowledge'
import { AssistantSettingsPanel } from '../components/platform/AssistantSettingsPanel'
import { ADMIN_QK, useUrlFilters } from '../hooks'
import { fetchConversations, fetchUnanswered } from '../services/assistant'

const TABS = ['conversations', 'unanswered', 'knowledge', 'settings', 'insights'] as const
type Tab = (typeof TABS)[number]

// Assistant IA et messagerie : conversations, questions sans réponse, base de connaissances, paramètres, indicateurs
export function AssistantPage() {
  const { t } = useTranslation('admin')
  const { filters, setFilter } = useUrlFilters({ tab: 'conversations', q: '', status: '', transferred: '', conv: '', kcat: '' })
  const [, setParams] = useSearchParams()
  const tab: Tab = (TABS as readonly string[]).includes(filters.tab) ? (filters.tab as Tab) : 'conversations'
  const conversations = useQuery({ queryKey: [ADMIN_QK, 'assistant', 'conversations'], queryFn: fetchConversations })
  const unanswered = useQuery({ queryKey: [ADMIN_QK, 'assistant', 'unanswered'], queryFn: fetchUnanswered })

  // Changement d'onglet / réinitialisation : filtres vidés en une seule mise à jour de l'URL
  const goTo = (next: Tab) => setParams(next === 'conversations' ? {} : { tab: next }, { replace: true })

  return (
    <>
      <PageHeader title={t('assistant.title')} subtitle={t('assistant.subtitle')} />
      <Tabs
        className="mb-6"
        value={tab}
        onChange={goTo}
        items={TABS.map((key) => ({
          key,
          label: t(`assistant.tabs.${key}`),
          count:
            key === 'conversations'
              ? conversations.data?.filter((c) => c.status === 'waitingAgent').length
              : key === 'unanswered'
                ? unanswered.data?.length
                : undefined,
        }))}
      />
      {tab === 'conversations' && <AssistantConversations filters={filters} setFilter={setFilter} onReset={() => goTo('conversations')} />}
      {tab === 'unanswered' && <UnansweredTab />}
      {tab === 'knowledge' && <KnowledgeTab q={filters.q} category={filters.kcat} setFilter={setFilter} onReset={() => goTo('knowledge')} />}
      {tab === 'settings' && <AssistantSettingsPanel />}
      {tab === 'insights' && <AssistantInsights />}
    </>
  )
}
