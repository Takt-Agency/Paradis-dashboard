import { faBuilding } from '@fortawesome/free-regular-svg-icons'
import { faBan, faCircleCheck, faCoins, faLockOpen, faMoneyBillTransfer, faTriangleExclamation, faUser } from '@fortawesome/free-solid-svg-icons'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'
import { Alert } from '@/components/ui/Alert'
import { StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { DescriptionList } from '@/components/ui/DescriptionList'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryState } from '@/components/ui/QueryState'
import { Skeleton } from '@/components/ui/Skeleton'
import { StatCard } from '@/components/ui/StatCard'
import { Tabs } from '@/components/ui/Tabs'
import type { Establishment, Listing, Payout, PdEvent } from '@/domain/types'
import { formatAmount, formatDate, formatDateRange } from '@/lib/format'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { AuditTrail } from '../components/AuditTrail'
import { AdminConfirm, ReasonDialog } from '../components/Dialogs'
import { ActivityBadges, CancellationCounter } from '../components/partners/badges'
import { withEventLabels } from '../components/partners/cancellationLabels'
import { CancellationsTable } from '../components/partners/CancellationsTable'
import { TextCell, ThumbCell } from '../components/Thumb'
import { ADMIN_QK, useAdminMutation, useCan, useDialog, useUrlFilters } from '../hooks'
import { ADMIN_PATHS } from '../nav'
import { blockPartner, fetchPartner, partnerName, suspendableCount, unblockPartner, validatePartner, type PartnerDetail } from '../services/partners'
import { currentSettings } from '../services/settings'

const TABS = ['establishments', 'events', 'listings', 'cancellations', 'payouts'] as const
type Tab = (typeof TABS)[number]

const BLOCK_REASONS = ['repeatedCancellations', 'fraud', 'nonCompliance', 'complaints', 'other'] as const

// Fiche partenaire : offres, annulations, pénalités, reversements ; validation, blocage, déblocage
export function PartnerDetailPage() {
  const { id = '' } = useParams()
  const query = useQuery({ queryKey: [ADMIN_QK, 'partners', id], queryFn: () => fetchPartner(id) })
  return (
    <QueryState query={query} skeleton={<Skeleton className="h-96 w-full" />}>
      {(data) => (data ? <PartnerView data={data} /> : <NotFoundPage inline />)}
    </QueryState>
  )
}

function PartnerView({ data }: { data: PartnerDetail }) {
  const { t } = useTranslation('admin')
  const can = useCan()
  const { filters, setFilter } = useUrlFilters({ tab: 'establishments' })
  const tab = (TABS as readonly string[]).includes(filters.tab) ? (filters.tab as Tab) : 'establishments'

  const { user } = data
  const profile = user.partner
  const name = partnerName(user)
  const count = profile?.cancellationCount ?? 0
  const tolerance = profile?.cancellationTolerance ?? currentSettings().partnerCancellationTolerance
  const suspendable = suspendableCount(data)
  const suspended = data.establishments.filter((e) => e.status === 'suspended').length

  const validateDialog = useDialog()
  const blockDialog = useDialog()
  const unblockDialog = useDialog()
  const validate = useAdminMutation((_: void, actor) => validatePartner(user.id, actor), { success: t('partners.validated'), onSuccess: validateDialog.close })
  const block = useAdminMutation(blockPartner, { success: t('partners.blocked'), onSuccess: blockDialog.close })
  const unblock = useAdminMutation(unblockPartner, { success: t('partners.unblocked'), onSuccess: unblockDialog.close })

  const canUnblock = can('partnerUnblock', 'manage')
  const penaltiesWaived = data.cancellations.filter((c) => c.penaltyWaived).reduce((s, c) => s + c.penalty, 0)
  const paidOut = data.payouts.filter((p) => p.status === 'done').reduce((s, p) => s + p.net, 0)

  const estColumns: Column<Establishment>[] = [
    { key: 'name', header: t('common.name'), sortValue: (e) => e.name, cell: (e) => <ThumbCell src={e.coverUrl} title={e.name} subtitle={t(`common:domain.categories.${e.category}`)} /> },
    { key: 'city', header: t('common.city'), hideBelow: 'sm', sortValue: (e) => e.city, cell: (e) => e.city },
    { key: 'price', header: t('partners.columns.pricePerNight'), align: 'right', hideBelow: 'md', sortValue: (e) => e.pricePerNight, cell: (e) => formatAmount(e.pricePerNight) },
    { key: 'status', header: t('common.status'), cell: (e) => <StatusBadge family="establishment" status={e.status} /> },
  ]
  const eventColumns: Column<PdEvent>[] = [
    { key: 'title', header: t('partners.columns.event'), sortValue: (e) => e.title, cell: (e) => <ThumbCell src={e.coverUrl} title={e.title} subtitle={`${e.venue} · ${e.city}`} /> },
    { key: 'dates', header: t('common.date'), hideBelow: 'sm', sortValue: (e) => e.startAt, cell: (e) => formatDateRange(e.startAt, e.endAt) },
    {
      key: 'sold',
      header: t('partners.columns.ticketsSold'),
      align: 'right',
      hideBelow: 'md',
      cell: (e) => `${e.ticketTypes.reduce((s, tt) => s + tt.sold, 0)} / ${e.ticketTypes.reduce((s, tt) => s + tt.capacity, 0)}`,
    },
    { key: 'status', header: t('common.status'), cell: (e) => <StatusBadge family="event" status={e.status} /> },
  ]
  const listingColumns: Column<Listing>[] = [
    { key: 'title', header: t('partners.columns.listing'), sortValue: (l) => l.title, cell: (l) => <ThumbCell src={l.coverUrl} title={l.title} subtitle={`${l.district} · ${l.city}`} /> },
    { key: 'type', header: t('partners.columns.type'), hideBelow: 'md', cell: (l) => t(`common:domain.propertyTypes.${l.type}`) },
    { key: 'rent', header: t('partners.columns.rent'), align: 'right', hideBelow: 'sm', sortValue: (l) => l.rent, cell: (l) => formatAmount(l.rent) },
    { key: 'status', header: t('common.status'), cell: (l) => <StatusBadge family="listing" status={l.status} /> },
  ]
  const payoutColumns: Column<Payout>[] = [
    { key: 'ref', header: t('common.reference'), sortValue: (p) => p.reference, cell: (p) => <TextCell title={p.reference} subtitle={p.objectLabel} /> },
    { key: 'kind', header: t('partners.columns.type'), hideBelow: 'md', cell: (p) => t(`common:domain.payoutKinds.${p.kind}`) },
    { key: 'date', header: t('common.date'), hideBelow: 'sm', sortValue: (p) => p.scheduledAt, cell: (p) => formatDate(p.executedAt ?? p.scheduledAt) },
    {
      key: 'net',
      header: t('partners.columns.net'),
      align: 'right',
      sortValue: (p) => p.net,
      cell: (p) => (
        <div>
          <p className="font-semibold">{formatAmount(p.net)}</p>
          {p.penalties > 0 && <p className="text-xs text-red-600">− {formatAmount(p.penalties)}</p>}
        </div>
      ),
    },
    { key: 'status', header: t('common.status'), cell: (p) => <StatusBadge family="payout" status={p.status} /> },
  ]

  const tabCounts: Record<Tab, number> = {
    establishments: data.establishments.length,
    events: data.events.length,
    listings: data.listings.length,
    cancellations: data.cancellations.length,
    payouts: data.payouts.length,
  }

  return (
    <>
      <PageHeader
        title={name}
        breadcrumb={[{ label: t('partners.title'), to: ADMIN_PATHS.partners }, { label: name }]}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge family="account" status={user.status} />
            {profile && <ActivityBadges activities={profile.activities} />}
          </span>
        }
        actions={
          <>
            {can('users') && (
              <Button variant="outline" icon={faUser} to={ADMIN_PATHS.user(user.id)}>
                {t('partners.actions.openAccount')}
              </Button>
            )}
            {user.status === 'pending' && can('partners', 'validate') && (
              <Button icon={faCircleCheck} onClick={() => validateDialog.open(true)}>
                {t('partners.actions.validate')}
              </Button>
            )}
            {user.status === 'active' && can('partners', 'manage') && (
              <Button variant="danger" icon={faBan} onClick={() => blockDialog.open(true)}>
                {t('partners.actions.block')}
              </Button>
            )}
            {user.status === 'blocked' && canUnblock && (
              <Button icon={faLockOpen} onClick={() => unblockDialog.open(true)}>
                {t('partners.actions.unblock')}
              </Button>
            )}
          </>
        }
      />

      {user.status === 'blocked' && (
        <Alert tone="danger" className="mb-6" title={t('partners.blockedAlertTitle')}>
          {t('partners.blockedAlertBody')} {!canUnblock && t('partners.unblockReserved')}
        </Alert>
      )}
      {user.status === 'pending' && (
        <Alert tone="warning" className="mb-6" title={t('partners.pendingAlertTitle')}>
          {t('partners.pendingAlertBody')}
        </Alert>
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t('partners.stats.establishments')} value={data.establishments.length} icon={faBuilding} hint={t('partners.stats.suspended', { count: suspended })} />
        <StatCard
          label={t('partners.stats.cancellations', { months: currentSettings().partnerCancellationWindowMonths })}
          value={`${count} / ${tolerance}`}
          icon={faTriangleExclamation}
          tone={count >= tolerance ? 'danger' : count >= tolerance - 1 ? 'warning' : 'default'}
          to={can('penalties') ? `${ADMIN_PATHS.penalties}?tab=cancellations` : undefined}
        />
        <StatCard
          label={t('partners.stats.penaltiesDue')}
          value={formatAmount(data.penaltiesDue)}
          icon={faCoins}
          hint={penaltiesWaived > 0 ? t('partners.stats.waived', { amount: formatAmount(penaltiesWaived) }) : undefined}
        />
        <StatCard label={t('partners.stats.paidOut')} value={formatAmount(paidOut)} icon={faMoneyBillTransfer} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Card>
            <Tabs
              className="px-3 pt-4 sm:px-4"
              items={TABS.map((k) => ({ key: k, label: t(`partners.tabs.${k}`), count: tabCounts[k] }))}
              value={tab}
              onChange={(k) => setFilter('tab', k)}
            />
            {tab === 'establishments' && (
              <DataTable
                rows={data.establishments}
                columns={estColumns}
                rowKey={(e) => e.id}
                rowHref={can('catalog') ? (e) => ADMIN_PATHS.establishment(e.id) : undefined}
                empty={<EmptyState title={t('partners.empty.establishments')} className="py-8" />}
              />
            )}
            {tab === 'events' && (
              <DataTable
                rows={data.events}
                columns={eventColumns}
                rowKey={(e) => e.id}
                rowHref={can('catalog') ? (e) => `${ADMIN_PATHS.events}?q=${encodeURIComponent(e.title)}` : undefined}
                empty={<EmptyState title={t('partners.empty.events')} className="py-8" />}
              />
            )}
            {tab === 'listings' && (
              <DataTable
                rows={data.listings}
                columns={listingColumns}
                rowKey={(l) => l.id}
                rowHref={can('rentals') ? () => `${ADMIN_PATHS.rentals}?tab=listings` : undefined}
                empty={<EmptyState title={t('partners.empty.listings')} className="py-8" />}
              />
            )}
            {tab === 'cancellations' && (
              <CancellationsTable
                rows={withEventLabels(data.cancellations, t)}
                counterOf={() => ({ count, tolerance, blocked: user.status === 'blocked' })}
              />
            )}
            {tab === 'payouts' && (
              <DataTable
                rows={data.payouts}
                columns={payoutColumns}
                rowKey={(p) => p.id}
                rowHref={can('payments') ? () => `${ADMIN_PATHS.payments}?tab=payouts` : undefined}
                empty={<EmptyState title={t('partners.empty.payouts')} className="py-8" />}
              />
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title={t('partners.info')} />
            <CardBody className="space-y-5">
              <DescriptionList
                columns={1}
                items={[
                  { label: t('partners.columns.contact'), value: `${user.firstName} ${user.lastName}` },
                  { label: t('common.email'), value: user.email },
                  { label: t('common.phone'), value: user.phone ?? t('common.none') },
                  {
                    label: t('partners.payoutMethod'),
                    value: profile?.payoutMethod
                      ? `${t(`partners.payoutKinds.${profile.payoutMethod.kind}`)} · ${profile.payoutMethod.label}`
                      : t('partners.noPayoutMethod'),
                  },
                  { label: t('partners.columns.createdAt'), value: formatDate(user.createdAt) },
                ]}
              />
              <div>
                <p className="mb-2 text-xs font-medium tracking-wide text-navy-400 uppercase">{t('partners.counter')}</p>
                <CancellationCounter count={count} tolerance={tolerance} className="w-full" />
                <p className="mt-2 text-xs text-navy-400">{t('partners.counterHint', { tolerance, next: tolerance + 1 })}</p>
              </div>
            </CardBody>
          </Card>
          <AuditTrail objectId={user.id} />
        </div>
      </div>

      <AdminConfirm
        open={validateDialog.isOpen}
        onClose={validateDialog.close}
        onConfirm={() => validate.mutate()}
        title={t('partners.dialogs.validateTitle', { name })}
        confirmLabel={t('partners.actions.validate')}
        loading={validate.isPending}
      >
        <p className="text-sm text-navy-500">{t('partners.dialogs.validateBody')}</p>
        <p className="mt-3 text-xs text-navy-400">{t('common.auditNotice')}</p>
      </AdminConfirm>

      <ReasonDialog
        open={blockDialog.isOpen}
        onClose={blockDialog.close}
        onConfirm={(reason) => block.mutate({ id: user.id, reason })}
        title={t('partners.dialogs.blockTitle', { name })}
        confirmLabel={t('partners.actions.block')}
        tone="danger"
        loading={block.isPending}
        presets={BLOCK_REASONS.map((r) => ({ value: r, label: t(`partners.blockReasons.${r}`) }))}
      >
        <p>{t('partners.dialogs.blockBody')}</p>
        <p className="mt-2 font-semibold text-red-700">
          {suspendable > 0 ? t('partners.dialogs.blockEffect', { count: suspendable }) : t('partners.dialogs.blockNoEffect')}
        </p>
      </ReasonDialog>

      <ReasonDialog
        open={unblockDialog.isOpen}
        onClose={unblockDialog.close}
        onConfirm={(reason) => unblock.mutate({ id: user.id, reason })}
        title={t('partners.dialogs.unblockTitle', { name })}
        confirmLabel={t('partners.actions.unblock')}
        loading={unblock.isPending}
      >
        <p>{t('partners.dialogs.unblockBody', { count, tolerance })}</p>
        {suspended > 0 && <p className="mt-2 font-semibold text-navy-700">{t('partners.dialogs.unblockEffect', { count: suspended })}</p>}
      </ReasonDialog>
    </>
  )
}
