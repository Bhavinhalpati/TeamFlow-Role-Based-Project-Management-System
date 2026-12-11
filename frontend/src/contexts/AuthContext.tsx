import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { normalizeRole } from '../lib/permissions'
import { isSupabaseConfigured, requireSupabaseConfig, supabase } from '../lib/supabase'
import type { Profile } from '../types'
import { AuthContext, type AuthContextValue } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const profileRequest = useRef(0)
  const activeProfileUserId = useRef<string | null>(null)

  const loadProfile = useCallback(async (userId: string) => {
    const requestId = ++profileRequest.current
    const { data, error } = await supabase
      .from('profiles')
      .select('*, custom_role:custom_roles!profiles_custom_role_id_fkey(id, name, description, permissions)')
      .eq('id', userId)
      .maybeSingle()
    if (error) throw error
    if (!data) {
      if (requestId === profileRequest.current) setProfile(null)
      return
    }
    const normalizedRole = normalizeRole(data.role)
    const rolePermissions = normalizedRole === 'admin'
      ? null
      : await supabase.from('built_in_role_permissions').select('permissions').eq('role', normalizedRole).maybeSingle()
    if (rolePermissions?.error && !['42P01', 'PGRST205'].includes(rolePermissions.error.code ?? '')) throw rolePermissions.error
    if (requestId === profileRequest.current) {
      setProfile({ ...data, role: normalizedRole, role_permissions: rolePermissions?.data?.permissions } as Profile)
    }
  }, [])

  const refreshProfile = useCallback(async () => {
    if (session?.user.id) await loadProfile(session.user.id)
  }, [session, loadProfile])

  useEffect(() => {
    if (!isSupabaseConfigured) return

    let active = true
    supabase.auth.getSession().then(async ({ data, error }) => {
      if (error) console.error('Unable to restore session:', error.message)
      if (!active) return
      setSession(data.session)
      activeProfileUserId.current = data.session?.user.id ?? null
      if (data.session?.user) {
        try {
          await loadProfile(data.session.user.id)
        } catch (profileError) {
          console.error('Unable to load profile:', profileError)
        }
      }
      if (active) setLoading(false)
    }).catch((sessionError: unknown) => {
      console.error('Unable to restore session:', sessionError)
      if (active) setLoading(false)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      activeProfileUserId.current = nextSession?.user.id ?? null
      if (!nextSession) {
        profileRequest.current += 1
        setProfile(null)
        setLoading(false)
      } else {
        setLoading(true)
        queueMicrotask(() => loadProfile(nextSession.user.id)
          .catch((error) => console.error('Unable to load profile:', error))
          .finally(() => {
            if (activeProfileUserId.current === nextSession.user.id) setLoading(false)
          }))
      }
    })

    return () => {
      active = false
      profileRequest.current += 1
      subscription.unsubscribe()
    }
  }, [loadProfile])

  const value = useMemo<AuthContextValue>(() => ({
    session,
    user: session?.user ?? null,
    profile,
    loading,
    refreshProfile,
    signOut: async () => {
      requireSupabaseConfig()
      const { error } = await supabase.auth.signOut()
      if (error) throw error
    },
  }), [session, profile, loading, refreshProfile])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
