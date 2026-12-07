// Clés TanStack Query de l'Espace Client : tout est rangé sous ['client', userId] pour invalider d'un coup
export const clientKeys = {
  all: (userId: string) => ['client', userId] as const,
  bookings: (userId: string) => ['client', userId, 'bookings'] as const,
  booking: (userId: string, id: string) => ['client', userId, 'bookings', id] as const,
  tickets: (userId: string) => ['client', userId, 'tickets'] as const,
  rentals: (userId: string) => ['client', userId, 'rentals'] as const,
  claims: (userId: string) => ['client', userId, 'claims'] as const,
  claim: (userId: string, id: string) => ['client', userId, 'claims', id] as const,
  payments: (userId: string) => ['client', userId, 'payments'] as const,
  conversations: (userId: string) => ['client', userId, 'conversations'] as const,
  favorites: (userId: string) => ['client', userId, 'favorites'] as const,
  profile: (userId: string) => ['client', userId, 'profile'] as const,
}

/** Clé partagée avec la cloche de l'en-tête (NotificationsMenu) */
export const notificationsKey = (userId: string) => ['notifications', userId] as const
