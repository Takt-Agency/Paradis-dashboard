import { faPen, faPlus, faTrashCan, faWandMagicSparkles } from '@fortawesome/free-solid-svg-icons'
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { FilterSelect } from '@/components/forms/inputs'
import { SearchInput } from '@/components/forms/SearchInput'
import { Badge } from '@/components/ui/Badge'
import { Button, IconButton } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { formatDate, formatNumber, formatRelative } from '@/lib/format'
import { matches } from '@/lib/text'
import { KNOWLEDGE_CATEGORIES, type KnowledgeArticle, type UnansweredQuestion } from '../../demo/assistant'
import { ADMIN_QK, useAdminMutation, useCan, useDialog } from '../../hooks'
import { deleteKnowledge, fetchKnowledge, fetchUnanswered } from '../../services/assistant'
import { AdminConfirm, AdminModal } from '../Dialogs'
import { ListToolbar } from '../ListToolbar'
import { TextCell } from '../Thumb'
import { KnowledgeForm, type KnowledgeDraft } from './KnowledgeForm'
import { pick, useDataLang } from './LangSwitch'

/** Modale d'édition d'article, partagée par les deux onglets */
function KnowledgeModal({ draft, onClose }: { draft: KnowledgeDraft | null; onClose: () => void }) {
  const { t } = useTranslation('admin')
  return (
    <AdminModal open={draft !== null} onClose={onClose} size="lg" title={draft?.article ? t('assistant.knowledge.editTitle') : t('assistant.knowledge.new')}>
      {draft && <KnowledgeForm key={draft.article?.id ?? draft.fromQuestion?.id ?? 'new'} draft={draft} onDone={onClose} />}
    </AdminModal>
  )
}

// Onglet « Base de connaissances » : articles FAQ FR / EN
export function KnowledgeTab({ q, category, setFilter, onReset }: { q: string; category: string; setFilter: (key: 'q' | 'kcat', value: string) => void; onReset: () => void }) {
  const { t } = useTranslation('admin')
  const lang = useDataLang()
  const can = useCan()
  const manage = can('assistant', 'manage')
  const query = useQuery({ queryKey: [ADMIN_QK, 'assistant', 'knowledge'], queryFn: fetchKnowledge })
  const form = useDialog<KnowledgeDraft>()
  const removing = useDialog<KnowledgeArticle>()
  const remove = useAdminMutation((id: string, actor) => deleteKnowledge(id, actor), { success: t('assistant.knowledge.deleted'), onSuccess: removing.close })

  const rows = useMemo(
    () => query.data?.filter((a) => (!category || a.category === category) && matches(q, a.question.fr, a.question.en, a.answer.fr, a.answer.en)),
    [query.data, q, category],
  )

  const columns: Column<KnowledgeArticle>[] = [
    { key: 'question', header: t('assistant.knowledge.question'), cell: (a) => <TextCell title={pick(a.question, lang)} subtitle={pick(a.answer, lang)} />, sortValue: (a) => pick(a.question, lang), className: 'max-w-xl' },
    { key: 'category', header: t('assistant.knowledge.category'), cell: (a) => t(`assistant.knowledge.categories.${a.category}`), sortValue: (a) => a.category, hideBelow: 'md' },
    { key: 'updated', header: t('common.updatedAt'), cell: (a) => formatDate(a.updatedAt), sortValue: (a) => a.updatedAt, hideBelow: 'lg' },
    {
      key: 'published',
      header: t('common.status'),
      cell: (a) => <Badge tone={a.published ? 'success' : 'neutral'}>{t(a.published ? 'assistant.knowledge.isPublished' : 'assistant.knowledge.isDraft')}</Badge>,
      sortValue: (a) => Number(a.published),
    },
  ]
  if (manage)
    columns.push({
      key: 'actions',
      header: t('common.actions'),
      align: 'right',
      cell: (a) => (
        <div className="flex justify-end gap-1">
          <IconButton icon={faPen} label={t('common:actions.edit')} onClick={() => form.open({ article: a })} />
          <IconButton icon={faTrashCan} label={t('common:actions.delete')} onClick={() => removing.open(a)} className="hover:bg-red-50 hover:text-red-600" />
        </div>
      ),
    })

  return (
    <Card>
      <ListToolbar
        activeCount={[q, category].filter(Boolean).length}
        onReset={onReset}
        actions={
          manage && (
            <Button size="sm" icon={faPlus} onClick={() => form.open({})}>
              {t('assistant.knowledge.new')}
            </Button>
          )
        }
      >
        <SearchInput value={q} onChange={(v) => setFilter('q', v)} placeholder={t('assistant.knowledge.search')} />
        <FilterSelect
          label={t('assistant.knowledge.category')}
          value={category}
          onChange={(e) => setFilter('kcat', e.target.value)}
          options={[{ value: '', label: t('assistant.knowledge.allCategories') }, ...KNOWLEDGE_CATEGORIES.map((k) => ({ value: k, label: t(`assistant.knowledge.categories.${k}`) }))]}
        />
      </ListToolbar>
      <DataTable rows={rows} columns={columns} rowKey={(a) => a.id} loading={query.isPending} pageSize={15} />

      <KnowledgeModal draft={form.value} onClose={form.close} />
      <AdminConfirm
        open={removing.isOpen}
        onClose={removing.close}
        onConfirm={() => removing.value && remove.mutate(removing.value.id)}
        title={t('assistant.knowledge.deleteTitle')}
        tone="danger"
        confirmLabel={t('common:actions.delete')}
        loading={remove.isPending}
      >
        <p className="text-sm text-navy-500">{t('assistant.knowledge.deleteBody', { question: removing.value ? pick(removing.value.question, lang) : '' })}</p>
        <p className="mt-3 text-xs text-navy-400">{t('common.auditNotice')}</p>
      </AdminConfirm>
    </Card>
  )
}

// Onglet « Questions sans réponse » : à transformer en articles
export function UnansweredTab() {
  const { t } = useTranslation('admin')
  const can = useCan()
  const manage = can('assistant', 'manage')
  const query = useQuery({ queryKey: [ADMIN_QK, 'assistant', 'unanswered'], queryFn: fetchUnanswered })
  const form = useDialog<KnowledgeDraft>()

  const columns: Column<UnansweredQuestion>[] = [
    { key: 'question', header: t('assistant.knowledge.question'), cell: (u) => <TextCell title={u.question} subtitle={t(`assistant.pages.${u.page}`)} />, sortValue: (u) => u.question, className: 'max-w-xl' },
    { key: 'language', header: t('assistant.unanswered.language'), cell: (u) => u.language.toUpperCase(), sortValue: (u) => u.language, hideBelow: 'sm' },
    { key: 'occurrences', header: t('assistant.unanswered.occurrences'), cell: (u) => formatNumber(u.occurrences), sortValue: (u) => u.occurrences, align: 'right' },
    { key: 'last', header: t('assistant.unanswered.lastAsked'), cell: (u) => formatRelative(u.lastAskedAt), sortValue: (u) => u.lastAskedAt, hideBelow: 'md' },
  ]
  if (manage)
    columns.push({
      key: 'actions',
      header: t('common.actions'),
      align: 'right',
      cell: (u) => (
        <Button size="sm" variant="outline" icon={faWandMagicSparkles} onClick={() => form.open({ fromQuestion: { id: u.id, text: u.question, language: u.language } })}>
          {t('assistant.unanswered.createArticle')}
        </Button>
      ),
    })

  return (
    <Card>
      <p className="border-b border-navy-50 px-5 py-4 text-sm text-navy-500">{t('assistant.unanswered.intro')}</p>
      <DataTable rows={query.data} columns={columns} rowKey={(u) => u.id} loading={query.isPending} pageSize={15} />
      <KnowledgeModal draft={form.value} onClose={form.close} />
    </Card>
  )
}
