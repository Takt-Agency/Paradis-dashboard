import { downloadFile } from '@/lib/download'
import { events, tickets } from '@/mocks/db'
import { mockError, mockResponse, USE_MOCKS } from '@/mocks/mock'
import { downloadCsv } from '../utils/csv'

// Événements : exports propres à un événement (la liste et les décisions vivent dans ./catalog)

export type ParticipantsFormat = 'csv' | 'xlsx'

/** Liste des participants (`/admin/events/:id/participants.csv|.xlsx`) ; démo : CSV des billets de l'événement */
export async function downloadParticipants(eventId: string, format: ParticipantsFormat): Promise<string> {
  if (USE_MOCKS) {
    const ev = events.find((e) => e.id === eventId)
    if (!ev) return mockError('notFound')
    const rows = tickets.filter((tk) => tk.eventId === eventId)
    const name = `participants-${ev.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`
    downloadCsv(
      name,
      ['reference', 'holder', 'ticketType', 'quantity', 'total', 'status', 'purchasedAt'],
      rows.map((tk) => [tk.reference, tk.holderName, tk.ticketTypeName, tk.quantity, tk.total, tk.status, tk.purchasedAt]),
    )
    return mockResponse(name, 200)
  }
  return downloadFile(`/admin/events/${eventId}/participants.${format}`)
}
