import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { useCurrentUser } from '@/auth/AuthProvider'
import { canAdmin, type AccessLevel, type AdminModule } from '@/auth/permissions'
import { useToast } from '@/components/ui/Toast'
import type { Actor } from './types'

/** Racine des clés de cache du back-office : toute action invalide ['admin'] (la base de démo est partagée) */
export const ADMIN_QK = 'admin'

/** Administrateur connecté, sous la forme enregistrée dans le journal d'audit */
export function useActor(): Actor {
  const user = useCurrentUser()
  return useMemo(() => ({ id: user.id, name: `${user.firstName} ${user.lastName}` }), [user])
}

/** `can('partners', 'validate')` pour l'administrateur connecté */
export function useCan() {
  const user = useCurrentUser()
  return useCallback((module: AdminModule, level: AccessLevel = 'view') => canAdmin(user, module, level), [user])
}

/** Fonction à identité stable qui appelle toujours la dernière version de `fn` */
export function useStableCallback<A extends unknown[], R>(fn: (...args: A) => R) {
  const ref = useRef(fn)
  useLayoutEffect(() => {
    ref.current = fn
  })
  return useCallback((...args: A) => ref.current(...args), [])
}

type MutationOptions<TVars, TData> = {
  /** Message du toast de succès (défaut : « Action enregistrée ») */
  success?: string | ((data: TData, vars: TVars) => string)
  onSuccess?: (data: TData, vars: TVars) => void
}

/**
 * Mutation du back-office : passe l'auteur au service (journal d'audit), invalide le cache admin,
 * affiche un toast de succès ou d'erreur (code métier → `admin:errors.<code>`).
 */
export function useAdminMutation<TVars, TData = unknown>(fn: (vars: TVars, actor: Actor) => Promise<TData>, options: MutationOptions<TVars, TData> = {}) {
  const actor = useActor()
  const queryClient = useQueryClient()
  const toast = useToast()
  const { t } = useTranslation('admin')
  return useMutation({
    mutationFn: (vars: TVars) => fn(vars, actor),
    onSuccess: async (data, vars) => {
      await queryClient.invalidateQueries({ queryKey: [ADMIN_QK] })
      const msg = typeof options.success === 'function' ? options.success(data, vars) : options.success
      toast.success(msg ?? t('common.actionDone'))
      options.onSuccess?.(data, vars)
    },
    onError: (error) => {
      const code = (error as { code?: string }).code
      toast.error(code ? t(`errors.${code}`, { defaultValue: t('common.actionError') }) : t('common.actionError'))
    },
  })
}

/**
 * Filtres de liste conservés dans l'URL (?status=pending&q=…) : lien partageable, retour arrière conservé.
 * Une valeur vide ou égale à la valeur par défaut est retirée de l'URL.
 */
export function useUrlFilters<K extends string>(defaults: Record<K, string>) {
  const [params, setParams] = useSearchParams()
  const defaultsRef = useRef(defaults)
  const keys = Object.keys(defaults) as K[]
  const filters = Object.fromEntries(keys.map((k) => [k, params.get(k) ?? defaults[k]])) as Record<K, string>

  const setFilter = useCallback(
    (key: K, value: string) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (!value || value === defaultsRef.current[key]) next.delete(key)
          else next.set(key, value)
          return next
        },
        { replace: true },
      ),
    [setParams],
  )

  /** Plusieurs filtres en une seule mise à jour (React Router ne cumule pas deux setSearchParams du même événement) */
  const setFilters = useCallback(
    (patch: Partial<Record<K, string>>) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          for (const [key, value] of Object.entries(patch) as [K, string | undefined][]) {
            if (!value || value === defaultsRef.current[key]) next.delete(key)
            else next.set(key, value)
          }
          return next
        },
        { replace: true },
      ),
    [setParams],
  )

  const reset = useCallback(
    () =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          Object.keys(defaultsRef.current).forEach((k) => next.delete(k))
          return next
        },
        { replace: true },
      ),
    [setParams],
  )

  const activeCount = keys.filter((k) => filters[k] !== defaults[k]).length
  return { filters, setFilter, setFilters, reset, activeCount }
}

/**
 * État d'une boîte de dialogue portant une valeur (ligne ciblée, type d'action…).
 * `close` est stable : à passer tel quel en `onClose` (la Modal partagée se ré-initialise si onClose change).
 */
export function useDialog<T = true>() {
  const [value, setValue] = useState<T | null>(null)
  const open = useCallback((v: T) => setValue(() => v), [])
  const close = useCallback(() => setValue(null), [])
  return { value, isOpen: value !== null, open, close }
}
