import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react'
import type { AuthUser } from '@/domain/types'
import i18n from '@/i18n'
import { fetchMe, logout as logoutRequest } from './authService'

type AuthContextValue = {
  user: AuthUser | null
  isLoading: boolean
  /** Enregistre l'utilisateur après connexion */
  setUser: (user: AuthUser) => void
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export const AUTH_QUERY_KEY = ['auth', 'me'] as const

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const { data, isLoading } = useQuery({ queryKey: AUTH_QUERY_KEY, queryFn: fetchMe, staleTime: Infinity })

  const setUser = useCallback(
    (user: AuthUser) => {
      queryClient.setQueryData(AUTH_QUERY_KEY, user)
      // Langue préférée enregistrée dans le profil (CDC §13.2)
      if (user.language !== i18n.resolvedLanguage) void i18n.changeLanguage(user.language)
    },
    [queryClient],
  )

  const logout = useCallback(async () => {
    await logoutRequest()
    // Vide tout le cache : aucune donnée d'un compte ne doit survivre à la déconnexion
    queryClient.clear()
    queryClient.setQueryData(AUTH_QUERY_KEY, null)
  }, [queryClient])

  const value = useMemo(() => ({ user: data ?? null, isLoading, setUser, logout }), [data, isLoading, setUser, logout])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth doit être utilisé dans <AuthProvider>')
  return ctx
}

/** Utilisateur connecté — à utiliser uniquement sous une route protégée */
export function useCurrentUser() {
  const { user } = useAuth()
  if (!user) throw new Error('useCurrentUser appelé hors d’une route protégée')
  return user
}
