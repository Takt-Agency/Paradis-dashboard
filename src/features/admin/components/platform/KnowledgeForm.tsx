import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Checkbox, SelectField, TextArea, TextField } from '@/components/forms/inputs'
import { Button } from '@/components/ui/Button'
import { KNOWLEDGE_CATEGORIES, type KnowledgeArticle, type KnowledgeCategory } from '../../demo/assistant'
import { useAdminMutation } from '../../hooks'
import { saveKnowledge, type KnowledgeInput } from '../../services/assistant'

/** Pré-remplissage : article existant, ou question sans réponse à transformer en article */
export type KnowledgeDraft = { article?: KnowledgeArticle; fromQuestion?: { id: string; text: string; language: 'fr' | 'en' } }

// Formulaire d'article de la base de connaissances (question / réponse FR et EN)
export function KnowledgeForm({ draft, onDone }: { draft: KnowledgeDraft; onDone: () => void }) {
  const { t } = useTranslation('admin')
  const { article, fromQuestion } = draft
  const [value, setValue] = useState<KnowledgeInput>(() => {
    if (article) return { id: article.id, category: article.category, question: { ...article.question }, answer: { ...article.answer }, published: article.published }
    const question = { fr: '', en: '' }
    if (fromQuestion) question[fromQuestion.language] = fromQuestion.text
    return { category: 'booking', question, answer: { fr: '', en: '' }, published: true, fromQuestionId: fromQuestion?.id }
  })
  const save = useAdminMutation(saveKnowledge, { success: t('assistant.knowledge.saved'), onSuccess: onDone })
  const set = (field: 'question' | 'answer', lang: 'fr' | 'en', text: string) => setValue((v) => ({ ...v, [field]: { ...v[field], [lang]: text } }))
  const valid = (['fr', 'en'] as const).every((l) => value.question[l].trim() && value.answer[l].trim())

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) save.mutate(value)
      }}
    >
      <SelectField
        label={t('assistant.knowledge.category')}
        required
        value={value.category}
        onChange={(e) => setValue({ ...value, category: e.target.value as KnowledgeCategory })}
        options={KNOWLEDGE_CATEGORIES.map((k) => ({ value: k, label: t(`assistant.knowledge.categories.${k}`) }))}
      />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <TextField label={t('assistant.knowledge.questionFr')} required value={value.question.fr} onChange={(e) => set('question', 'fr', e.target.value)} />
          <TextArea label={t('assistant.knowledge.answerFr')} required rows={6} value={value.answer.fr} onChange={(e) => set('answer', 'fr', e.target.value)} />
        </div>
        <div className="space-y-4">
          <TextField label={t('assistant.knowledge.questionEn')} required value={value.question.en} onChange={(e) => set('question', 'en', e.target.value)} />
          <TextArea label={t('assistant.knowledge.answerEn')} required rows={6} value={value.answer.en} onChange={(e) => set('answer', 'en', e.target.value)} />
        </div>
      </div>
      <Checkbox
        label={t('assistant.knowledge.published')}
        description={t('assistant.knowledge.publishedHint')}
        checked={value.published}
        onChange={(e) => setValue({ ...value, published: e.target.checked })}
      />
      <div className="flex flex-col-reverse gap-2 border-t border-navy-50 pt-4 sm:flex-row sm:justify-end">
        <Button variant="outline" onClick={onDone}>
          {t('common:actions.cancel')}
        </Button>
        <Button type="submit" loading={save.isPending} disabled={!valid}>
          {t('common:actions.save')}
        </Button>
      </div>
    </form>
  )
}
