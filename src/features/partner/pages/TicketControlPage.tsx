import { faCamera, faCircleCheck, faCircleXmark, faClockRotateLeft, faStop, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { inputClass } from '@/components/forms/Field'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/PageHeader'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { AccessHint } from '../components/AccessHint'
import { usePartnerAccess } from '../hooks/usePartnerAccess'
import { errorMessage } from '../lib/errors'
import { checkTicket, demoTicketCodes } from '../services/events'
import type { TicketCheckResult } from '../types'

// API BarcodeDetector (Chrome Android…) — absente des types DOM standards
type Detector = { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> }
type DetectorCtor = new (options: { formats: string[] }) => Detector
const BarcodeDetectorApi = (globalThis as { BarcodeDetector?: DetectorCtor }).BarcodeDetector

type Checked = { code: string; at: Date; result: TicketCheckResult }

const RESULT_STYLE = {
  valid: { box: 'bg-emerald-600 text-white', icon: faCircleCheck },
  used: { box: 'bg-amber-500 text-white', icon: faTriangleExclamation },
  invalid: { box: 'bg-red-600 text-white', icon: faCircleXmark },
} as const

// Contrôle des billets à l'entrée, pensé pour smartphone (CDC §11.5)
export function TicketControlPage() {
  const { t } = useTranslation('partner')
  const { user, canEdit, editHint } = usePartnerAccess()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [code, setCode] = useState('')
  const [history, setHistory] = useState<Checked[]>([])
  const [camera, setCamera] = useState<'off' | 'starting' | 'on'>('off')
  const [cameraMessage, setCameraMessage] = useState<string>()
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const last = history[0]
  const demoCodes = demoTicketCodes(user.id)

  const mutation = useMutation({
    mutationFn: (value: string) => checkTicket(user.id, value),
    onSuccess: (result, value) => {
      setHistory((h) => [{ code: value, at: new Date(), result }, ...h].slice(0, 10))
      setCode('')
      if (result.result === 'valid') void queryClient.invalidateQueries({ queryKey: ['partner'] })
      // Retour haptique sur mobile
      navigator.vibrate?.(result.result === 'valid' ? 80 : [60, 60, 60])
      inputRef.current?.focus()
    },
    onError: (err) => toast.error(errorMessage(t, err)),
  })

  const verify = (value: string) => {
    const v = value.trim()
    if (v && canEdit && !mutation.isPending) mutation.mutate(v)
  }
  const verifyRef = useRef(verify)
  useEffect(() => {
    verifyRef.current = verify
  })

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    setCamera('off')
  }

  async function startCamera() {
    setCameraMessage(undefined)
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraMessage(t('ticketControl.camera.unsupported'))
      return
    }
    setCamera('starting')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      streamRef.current = stream
      setCamera('on')
      if (!BarcodeDetectorApi) setCameraMessage(t('ticketControl.camera.noDetector'))
    } catch {
      setCamera('off')
      setCameraMessage(t('ticketControl.camera.denied'))
    }
  }

  // Branche le flux vidéo et lit les QR codes si le navigateur sait le faire
  useEffect(() => {
    if (camera !== 'on' || !videoRef.current || !streamRef.current) return
    const video = videoRef.current
    video.srcObject = streamRef.current
    void video.play().catch(() => undefined)
    if (!BarcodeDetectorApi) return
    const detector = new BarcodeDetectorApi({ formats: ['qr_code'] })
    let busy = false
    const timer = window.setInterval(async () => {
      if (busy || video.readyState < 2) return
      busy = true
      try {
        const [found] = await detector.detect(video)
        if (found?.rawValue) {
          streamRef.current?.getTracks().forEach((track) => track.stop())
          streamRef.current = null
          setCamera('off')
          verifyRef.current(found.rawValue)
        }
      } catch {
        // image illisible : on réessaie au tour suivant
      } finally {
        busy = false
      }
    }, 400)
    return () => window.clearInterval(timer)
  }, [camera])

  // Coupe la caméra en quittant la page
  useEffect(() => () => streamRef.current?.getTracks().forEach((track) => track.stop()), [])

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    verify(code)
  }

  return (
    <>
      <PageHeader title={t('ticketControl.title')} subtitle={t('ticketControl.subtitle')} />
      <div className="mx-auto max-w-xl space-y-5">
        <AccessHint>{editHint}</AccessHint>
        <Card>
          <CardBody>
            <form onSubmit={onSubmit} className="space-y-3">
              <label htmlFor="ticket-code" className="text-sm font-semibold text-navy-700">
                {t('ticketControl.codeLabel')}
              </label>
              <input
                ref={inputRef}
                id="ticket-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder={t('ticketControl.codePlaceholder')}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                disabled={!canEdit}
                className={cn(inputClass, 'h-14 text-center font-mono text-lg tracking-wider uppercase')}
              />
              <div className="grid grid-cols-2 gap-3">
                <Button type="submit" size="lg" loading={mutation.isPending} disabled={!canEdit || !code.trim()}>
                  {t('ticketControl.verify')}
                </Button>
                {camera === 'off' ? (
                  <Button size="lg" variant="secondary" icon={faCamera} onClick={() => void startCamera()} disabled={!canEdit}>
                    {t('ticketControl.scan')}
                  </Button>
                ) : (
                  <Button size="lg" variant="outline" icon={faStop} onClick={stopCamera} loading={camera === 'starting'}>
                    {t('ticketControl.stopScan')}
                  </Button>
                )}
              </div>
            </form>
            {camera === 'on' && (
              <div className="relative mt-4 overflow-hidden rounded-2xl bg-navy-900">
                <video ref={videoRef} playsInline muted className="aspect-square w-full object-cover" aria-label={t('ticketControl.camera.preview')} />
                <span aria-hidden className="absolute inset-[18%] rounded-3xl border-4 border-white/80" />
              </div>
            )}
            {cameraMessage && <Alert tone="warning" className="mt-4">{cameraMessage}</Alert>}
          </CardBody>
        </Card>

        <div aria-live="assertive">
          {last && (
            <div className={cn('rounded-3xl p-6 text-center shadow-lg sm:p-8', RESULT_STYLE[last.result.result].box)}>
              <FontAwesomeIcon icon={RESULT_STYLE[last.result.result].icon} className="text-5xl sm:text-6xl" />
              <p className="mt-3 font-display text-3xl font-extrabold tracking-tight uppercase sm:text-4xl">{t(`ticketControl.result.${last.result.result}`)}</p>
              {last.result.result === 'valid' && (
                <div className="mt-3 space-y-0.5 text-base">
                  <p className="font-semibold">{last.result.holderName}</p>
                  <p>
                    {last.result.ticketTypeName} · {t('ticketControl.people', { count: last.result.quantity })}
                  </p>
                  <p className="text-sm opacity-80">
                    {last.result.reference} · {last.result.eventTitle}
                  </p>
                </div>
              )}
              {last.result.result === 'used' && (
                <div className="mt-3 text-base">
                  <p className="font-semibold">{last.result.holderName}</p>
                  <p className="text-sm opacity-90">{t('ticketControl.usedHint', { reference: last.result.reference })}</p>
                </div>
              )}
              {last.result.result === 'invalid' && <p className="mt-3 text-base opacity-90">{t('ticketControl.invalidHint', { code: last.code })}</p>}
            </div>
          )}
        </div>

        {demoCodes.length > 0 && (
          <Alert tone="info" title={t('ticketControl.demoTitle')}>
            <span className="flex flex-wrap gap-2">
              {demoCodes.map((c) => (
                <button key={c} type="button" onClick={() => setCode(c)} className="rounded-lg bg-white px-2 py-1 font-mono text-xs text-sky-800 ring-1 ring-sky-200 hover:bg-sky-100">
                  {c}
                </button>
              ))}
            </span>
          </Alert>
        )}

        {history.length > 0 && (
          <Card>
            <CardHeader title={t('ticketControl.history')} />
            <CardBody className="pt-3">
              <ul className="divide-y divide-navy-50">
                {history.map((h, i) => (
                  <li key={`${h.code}-${i}`} className="flex items-center gap-3 py-2.5 text-sm">
                    <FontAwesomeIcon
                      icon={h.result.result === 'valid' ? faCircleCheck : h.result.result === 'used' ? faClockRotateLeft : faCircleXmark}
                      className={h.result.result === 'valid' ? 'text-emerald-600' : h.result.result === 'used' ? 'text-amber-500' : 'text-red-600'}
                    />
                    <span className="min-w-0 flex-1 truncate font-mono text-navy-700">{h.code}</span>
                    <span className="font-semibold text-navy-600">{t(`ticketControl.result.${h.result.result}`)}</span>
                    <span className="text-xs text-navy-400">{h.at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>
        )}
      </div>
    </>
  )
}
