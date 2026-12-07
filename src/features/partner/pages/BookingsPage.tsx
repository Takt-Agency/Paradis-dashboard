import { faCalendarCheck } from '@fortawesome/free-solid-svg-icons'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SearchInput } from '@/components/forms/SearchInput'
import { StatusBadge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { Tabs } from '@/components/ui/Tabs'
import type { Booking } from '@/domain/types'
import { formatAmount, formatDateRange } from '@/lib/format'
import { matches } from '@/lib/text'
import { usePartnerAccess } from '../hooks/usePartnerAccess'
import { PARTNER_PATHS } from '../nav'
import { fetchMyBookings } from '../services/bookings'

type Tab = 'upcoming' | 'past' | 'cancelled' | 'all'

const isCancelled = (b: Booking) => b.status.startsWith('cancelled') || b.status === 'refunding' || b.status === 'refunded'

const FILTERS: Record<Tab, (b: Booking, now: string) => boolean> = {
  upcoming: (b, now) => !isCancelled(b) && b.checkOut >= now && b.status !== 'expired',
  past: (b, now) => !isCancelled(b) && (b.checkOut < now || b.status === 'completed' || b.status === 'expired'),
  cancelled: (b) => isCancelled(b),
  all: () => true,
}

// Réservations reçues (CDC §15.2)
export function BookingsPage() {
  const { t } = useTranslation('partner')
  const { user } = usePartnerAccess()
  const [tab, setTab] = useState<Tab>('upcoming')
  const [search, setSearch] = useState('')
  const query = useQuery({ queryKey: ['partner', 'bookings', user.id], queryFn: () => fetchMyBookings(user.id) })
  const [now] = useState(() => new Date().toISOString())

  const counts = useMemo(
    () => Object.fromEntries((Object.keys(FILTERS) as Tab[]).map((k) => [k, query.data?.filter((b) => FILTERS[k](b, now)).length])) as Record<Tab, number | undefined>,
    [query.data, now],
  )
  const rows = useMemo(() => {
    const list = query.data?.filter((b) => FILTERS[tab](b, now) && matches(search, b.reference, b.clientName, b.establishmentName))
    return tab === 'upcoming' ? list?.toSorted((a, b) => a.checkIn.localeCompare(b.checkIn)) : list
  }, [query.data, tab, search, now])

  const columns: Column<Booking>[] = [
    {
      key: 'reference',
      header: t('bookings.columns.reference'),
      sortValue: (b) => b.reference,
      cell: (b) => (
        <span>
          <span className="block font-semibold text-navy-700">{b.reference}</span>
          <span className="block text-xs text-navy-400 sm:hidden">{b.clientName}</span>
        </span>
      ),
    },
    { key: 'client', header: t('bookings.columns.client'), sortValue: (b) => b.clientName, cell: (b) => b.clientName, hideBelow: 'sm' },
    { key: 'establishment', header: t('bookings.columns.establishment'), cell: (b) => b.establishmentName, hideBelow: 'lg' },
    { key: 'dates', header: t('bookings.columns.dates'), sortValue: (b) => b.checkIn, cell: (b) => <span className="whitespace-nowrap">{formatDateRange(b.checkIn, b.checkOut)}</span> },
    { key: 'guests', header: t('bookings.columns.guests'), cell: (b) => b.guests, align: 'center', hideBelow: 'md' },
    { key: 'amount', header: t('bookings.columns.amount'), sortValue: (b) => b.stayAmount, cell: (b) => formatAmount(b.stayAmount), align: 'right', hideBelow: 'md' },
    { key: 'status', header: t('bookings.columns.status'), cell: (b) => <StatusBadge family="booking" status={b.status} /> },
  ]

  return (
    <>
      <PageHeader title={t('bookings.title')} subtitle={t('bookings.subtitle')} />
      <Card>
        <Tabs
          items={(Object.keys(FILTERS) as Tab[]).map((k) => ({ key: k, label: t(`bookings.tabs.${k}`), count: counts[k] }))}
          value={tab}
          onChange={setTab}
          className="px-4 pt-4"
        />
        <div className="border-b border-navy-50 p-4">
          <SearchInput value={search} onChange={setSearch} placeholder={t('bookings.search')} className="max-w-sm" />
        </div>
        <DataTable
          rows={rows}
          loading={query.isPending}
          columns={columns}
          rowKey={(b) => b.id}
          rowHref={(b) => PARTNER_PATHS.booking(b.id)}
          empty={<EmptyState icon={faCalendarCheck} title={search ? t('common:states.noResults') : t('bookings.empty')} />}
        />
      </Card>
    </>
  )
}
