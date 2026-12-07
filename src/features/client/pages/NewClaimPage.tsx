import { faCircleCheck } from '@fortawesome/free-regular-svg-icons'
import { faArrowLeft, faArrowRight, faCheck, faPaperPlane } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { useCurrentUser } from '@/auth/AuthProvider'
import { Field, inputClass } from '@/components/forms/Field'
import { TextArea, TextField } from '@/components/forms/inputs'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Card, CardBody } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/PageHeader'
import { useToast } from '@/components/ui/Toast'
import { RULES } from '@/domain/rules'
import type { Claim, ClaimCategory } from '@/domain/types'
import { cn } from '@/lib/cn'
import { AttachmentPicker } from '../components/AttachmentPicker'
import { toAttachments, type PickedFile } from '../lib/files'
import { CLIENT_PATHS } from '../nav'
import { fetchMyBookings } from '../services/bookings'
import { createClaim } from '../services/claims'
import { clientKeys, notificationsKey } from '../services/keys'
import { fetchMyRentals } from '../services/rentals'
import { fetchMyTickets } from '../services/tickets'

const CATEGORIES: ClaimCategory[] = ['stay', 'payment', 'refund', 'event', 'rental', 'partnerBehaviour', 'other']
const STEPS = ['category', 'related', 'details', 'files'] as const
type Step = (typeof STEPS)[number]
type Related = NonNullable<Claim['related']>

const SUBJECT = { min: 5, max: 120 }
const MESSAGE = { min: 20, max: 2000 }

// Nouvelle réclamation en étapes (CDC §13.5) : catégorie, rattachement, message, pièces jointes → accusé de réception
export function NewClaimPage() {
  const { t } = useTranslation('client')
  const user = useCurrentUser()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [params] = useSearchParams()
  const headingRef = useRef<HTMLHeadingElement>(null)

  const bookings = useQuery({ queryKey: clientKeys.bookings(user.id), queryFn: () => fetchMyBookings(user.id) })
  const tickets = useQuery({ queryKey: clientKeys.tickets(user.id), queryFn: () => fetchMyTickets(user.id) })
  const rentals = useQuery({ queryKey: clientKeys.rentals(user.id), queryFn: () => fetchMyRentals(user.id) })

  const groups: { kind: Related['kind']; label: string; options: Related[] }[] = [
    { kind: 'booking', label: t('newClaim.related.bookings'), options: (bookings.data ?? []).map((b) => ({ kind: 'booking', id: b.id, label: `${b.reference} · ${b.establishmentName}` })) },
    { kind: 'ticket', label: t('newClaim.related.tickets'), options: (tickets.data ?? []).map((tk) => ({ kind: 'ticket', id: tk.id, label: `${tk.reference} · ${tk.eventTitle}` })) },
    { kind: 'lease', label: t('newClaim.related.leases'), options: (rentals.data?.leases ?? []).map((l) => ({ kind: 'lease', id: l.id, label: `${l.number} · ${l.listingTitle}` })) },
  ]

  // Pré-remplissage depuis une réservation, un billet ou un contrat (?reservation=, ?billet=, ?contrat=)
  const preset = (() => {
    const pairs = [
      ['reservation', 'booking', 'stay'],
      ['billet', 'ticket', 'event'],
      ['contrat', 'lease', 'rental'],
    ] as const
    for (const [param, kind, category] of pairs) {
      const id = params.get(param)
      if (id) return { kind, id, category }
    }
    return null
  })()

  const [step, setStep] = useState<Step>('category')
  const [category, setCategory] = useState<ClaimCategory | ''>(preset?.category ?? '')
  const [relatedKey, setRelatedKey] = useState(preset ? `${preset.kind}:${preset.id}` : '')
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [files, setFiles] = useState<PickedFile[]>([])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [created, setCreated] = useState<Claim | null>(null)

  const related = groups.flatMap((g) => g.options).find((o) => `${o.kind}:${o.id}` === relatedKey)
  const index = STEPS.indexOf(step)

  const create = useMutation({
    mutationFn: () => createClaim(user.id, { category: category as ClaimCategory, related, subject, message, attachments: toAttachments(files) }),
    onSuccess: (claim) => {
      void queryClient.invalidateQueries({ queryKey: clientKeys.all(user.id) })
      void queryClient.invalidateQueries({ queryKey: notificationsKey(user.id) })
      setCreated(claim)
      toast.success(t('newClaim.sentToast', { number: claim.number }))
    },
    onError: () => toast.error(t('errors.generic')),
  })

  const validate = (s: Step) => {
    const e: Record<string, string> = {}
    if (s === 'category' && !category) e.category = t('newClaim.errors.category')
    if (s === 'details') {
      const sub = subject.trim().length
      const msg = message.trim().length
      if (sub < SUBJECT.min) e.subject = t('newClaim.errors.subjectShort', { min: SUBJECT.min })
      if (sub > SUBJECT.max) e.subject = t('newClaim.errors.subjectLong', { max: SUBJECT.max })
      if (msg < MESSAGE.min) e.message = t('newClaim.errors.messageShort', { min: MESSAGE.min })
      if (msg > MESSAGE.max) e.message = t('newClaim.errors.messageLong', { max: MESSAGE.max })
    }
    setErrors(e)
    return Object.keys(e).length === 0
  }

  const goTo = (next: Step) => {
    setStep(next)
    headingRef.current?.focus()
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!validate(step)) return
    if (index < STEPS.length - 1) goTo(STEPS[index + 1])
    else create.mutate()
  }

  const header = <PageHeader title={t('newClaim.title')} breadcrumb={[{ label: t('nav.claims'), to: CLIENT_PATHS.claims }, { label: t('newClaim.crumb') }]} />

  if (created) {
    return (
      <>
        {header}
        <Card className="mx-auto max-w-2xl">
          <CardBody className="flex flex-col items-center py-10 text-center" role="status">
            <span className="grid size-16 place-items-center rounded-full bg-emerald-50 text-3xl text-emerald-600">
              <FontAwesomeIcon icon={faCircleCheck} />
            </span>
            <h2 className="mt-5 font-display text-2xl font-bold text-navy-700">{t('newClaim.success.title')}</h2>
            <p className="mt-2 text-navy-500">{t('newClaim.success.number')}</p>
            <p className="mt-1 rounded-xl bg-mist-blue px-4 py-2 font-display text-2xl font-bold tracking-wide text-navy-700">{created.number}</p>
            <p className="mt-5 max-w-md text-sm text-navy-500">{t('newClaim.success.body', { hours: RULES.claimFirstResponseHours })}</p>
            <div className="mt-7 flex flex-col gap-2 sm:flex-row">
              <Button to={CLIENT_PATHS.claim(created.id)}>{t('newClaim.success.open')}</Button>
              <Button to={CLIENT_PATHS.claims} variant="outline">
                {t('newClaim.success.back')}
              </Button>
            </div>
          </CardBody>
        </Card>
      </>
    )
  }

  return (
    <>
      {header}
      <div className="mx-auto max-w-3xl">
        {/* Progression */}
        <ol className="mb-6 grid grid-cols-4 gap-2" aria-label={t('newClaim.progress')}>
          {STEPS.map((s, i) => (
            <li key={s} aria-current={s === step ? 'step' : undefined} className="min-w-0">
              <div className={cn('h-1.5 rounded-full', i <= index ? 'bg-brand-500' : 'bg-navy-100')} />
              <p className={cn('mt-2 truncate text-xs font-semibold', i === index ? 'text-navy-700' : 'text-navy-400')}>
                <span className="sm:hidden">{i + 1}</span>
                <span className="max-sm:sr-only">
                  {i + 1}. {t(`newClaim.steps.${s}`)}
                </span>
              </p>
            </li>
          ))}
        </ol>

        <Card>
          <form onSubmit={submit} noValidate>
            <CardBody className="space-y-5">
              <h2 ref={headingRef} tabIndex={-1} className="font-display text-xl font-bold text-navy-700 outline-none">
                {t(`newClaim.headings.${step}`)}
              </h2>

              {step === 'category' && (
                <fieldset>
                  <legend className="sr-only">{t('newClaim.headings.category')}</legend>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {CATEGORIES.map((c) => (
                      <label
                        key={c}
                        className={cn(
                          'flex cursor-pointer items-center gap-3 rounded-xl p-4 ring-1 ring-inset transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-turquoise-500',
                          category === c ? 'bg-navy-700 text-white ring-navy-700' : 'bg-white text-navy-700 ring-navy-100 hover:bg-navy-50',
                        )}
                      >
                        <input type="radio" name="category" value={c} checked={category === c} onChange={() => setCategory(c)} className="sr-only" />
                        <span className={cn('grid size-5 shrink-0 place-items-center rounded-full ring-2', category === c ? 'bg-white text-navy-700 ring-white' : 'ring-navy-200')}>
                          {category === c && <FontAwesomeIcon icon={faCheck} className="text-[0.6rem]" />}
                        </span>
                        <span className="text-sm font-semibold">{t(`common:domain.claimCategories.${c}`)}</span>
                      </label>
                    ))}
                  </div>
                  {errors.category && (
                    <p className="mt-2 text-sm text-red-600" role="alert">
                      {errors.category}
                    </p>
                  )}
                </fieldset>
              )}

              {step === 'related' && (
                <Field label={t('newClaim.related.label')} hint={t('newClaim.related.hint')}>
                  {(a11y) => (
                    <select {...a11y} value={relatedKey} onChange={(e) => setRelatedKey(e.target.value)} className={cn(inputClass, 'h-11 pr-10')}>
                      <option value="">{t('newClaim.related.none')}</option>
                      {groups
                        .filter((g) => g.options.length > 0)
                        .map((g) => (
                          <optgroup key={g.kind} label={g.label}>
                            {g.options.map((o) => (
                              <option key={o.id} value={`${o.kind}:${o.id}`}>
                                {o.label}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                    </select>
                  )}
                </Field>
              )}

              {step === 'details' && (
                <>
                  <TextField
                    label={t('newClaim.subject')}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    maxLength={SUBJECT.max}
                    error={errors.subject}
                    placeholder={t('newClaim.subjectPlaceholder')}
                    required
                  />
                  <TextArea
                    label={t('newClaim.message')}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    rows={7}
                    maxLength={MESSAGE.max}
                    error={errors.message}
                    hint={t('newClaim.messageHint', { count: message.trim().length, max: MESSAGE.max })}
                    placeholder={t('newClaim.messagePlaceholder')}
                    required
                  />
                </>
              )}

              {step === 'files' && (
                <>
                  <p className="text-sm text-navy-500">{t('newClaim.filesIntro')}</p>
                  <AttachmentPicker files={files} onChange={setFiles} disabled={create.isPending} />
                  <div className="rounded-2xl bg-surface p-4 text-sm">
                    <p className="font-semibold text-navy-700">{t('newClaim.summary')}</p>
                    <dl className="mt-2 grid gap-1 text-navy-500 sm:grid-cols-[auto_1fr] sm:gap-x-4">
                      <dt className="font-medium">{t('claims.category')}</dt>
                      <dd>{category && t(`common:domain.claimCategories.${category}`)}</dd>
                      <dt className="font-medium">{t('newClaim.related.short')}</dt>
                      <dd>{related?.label ?? t('newClaim.related.none')}</dd>
                      <dt className="font-medium">{t('newClaim.subject')}</dt>
                      <dd className="break-words">{subject}</dd>
                    </dl>
                  </div>
                  {create.isError && <Alert tone="danger" title={t('errors.generic')} />}
                </>
              )}
            </CardBody>

            <div className="flex flex-col-reverse gap-2 border-t border-navy-50 px-5 py-4 sm:flex-row sm:justify-between sm:px-6">
              {index > 0 ? (
                <Button variant="ghost" icon={faArrowLeft} onClick={() => goTo(STEPS[index - 1])} disabled={create.isPending}>
                  {t('common:actions.previous')}
                </Button>
              ) : (
                <Button to={CLIENT_PATHS.claims} variant="ghost">
                  {t('common:actions.cancel')}
                </Button>
              )}
              {index < STEPS.length - 1 ? (
                <Button type="submit" iconRight={faArrowRight}>
                  {step === 'related' && !relatedKey ? t('newClaim.skip') : t('common:actions.next')}
                </Button>
              ) : (
                <Button type="submit" icon={faPaperPlane} loading={create.isPending}>
                  {t('newClaim.send')}
                </Button>
              )}
            </div>
          </form>
        </Card>
      </div>
    </>
  )
}
