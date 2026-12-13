import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react'
import { supabase } from './lib/supabase'

const Ctx = createContext(null)
export const useAuth = () => useContext(Ctx)

export function AuthProvider({ children }) {
  const [status, setStatus] = useState('loading') // 'loading' | 'authenticated' | 'unauthenticated' | 'error'
  const [session, setSession] = useState(undefined)
  const [profile, setProfile] = useState(null)
  const [authError, setAuthError] = useState(null)
  const [adminRole, setAdminRole] = useState(null)
  const [permissions, setPermissions] = useState(null)

  const sessionRef = useRef(undefined)
  const syncedTokenRef = useRef(null)
  const mountedRef = useRef(true)

  const loadUserContext = useCallback(async targetSession => {
    const activeSession = targetSession ?? sessionRef.current

    if (!activeSession?.user?.id) {
      if (!mountedRef.current) return
      setProfile(null)
      setAdminRole(null)
      setPermissions(null)
      setAuthError(null)
      setStatus('unauthenticated')
      return
    }

    if (mountedRef.current) {
      setAuthError(null)
      // N'affiche l'écran de chargement que si aucun profil n'est encore chargé pour cet utilisateur
      setStatus(prev => (prev === 'authenticated' ? 'authenticated' : 'loading'))
    }

    try {
      // Reconnaissance admin (exécutée une seule fois par jeton d'accès)
      if (activeSession.access_token && syncedTokenRef.current !== activeSession.access_token) {
        syncedTokenRef.current = activeSession.access_token
        try {
          await fetch('/api/check-admin', {
            method: 'POST',
            headers: { Authorization: `Bearer ${activeSession.access_token}` }
          })
        } catch {
          // Ignorer si l'endpoint serveur n'est pas configuré
        }
      }

      let { data: prof, error: profErr } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', activeSession.user.id)
        .maybeSingle()

      if (!mountedRef.current) return

      if (profErr) {
        const msg =
          profErr.code === 'PGRST205' || profErr.message?.includes('profiles')
            ? 'La base de données Supabase n’est pas encore initialisée (table "profiles" introuvable). Exécutez supabase/schema.sql dans l’éditeur SQL de Supabase.'
            : profErr.message
        setAuthError(msg)
        setProfile(null)
        setStatus('error')
        return
      }

      if (!prof) {
        await new Promise(r => setTimeout(r, 350))
        if (!mountedRef.current) return
        const retry = await supabase
          .from('profiles')
          .select('*')
          .eq('id', activeSession.user.id)
          .maybeSingle()
        prof = retry.data
      }

      if (!prof) {
        const meta = activeSession.user.user_metadata || {}
        const { data: created, error: insertErr } = await supabase
          .from('profiles')
          .upsert(
            {
              id: activeSession.user.id,
              email: activeSession.user.email,
              first_name: meta.first_name || null,
              last_name: meta.last_name || null,
              role: 'member',
              welcome_seen: false
            },
            { onConflict: 'id' }
          )
          .select('*')
          .maybeSingle()

        if (!mountedRef.current) return
        if (insertErr) {
          setAuthError(`Impossible de créer ou charger votre profil : ${insertErr.message}`)
          setProfile(null)
          setStatus('error')
          return
        }
        prof = created
      }

      const { data: roleRow, error: roleErr } = await supabase
        .from('admin_roles')
        .select('*')
        .eq('user_id', activeSession.user.id)
        .maybeSingle()

      if (!mountedRef.current) return
      if (roleErr) {
        setAuthError(`Erreur de chargement des permissions : ${roleErr.message}`)
        setStatus('error')
        return
      }

      let permRow = null
      if (roleRow?.role) {
        const { data: p } = await supabase
          .from('role_permissions')
          .select('*')
          .eq('role', roleRow.role)
          .maybeSingle()
        permRow = p
      }

      if (!mountedRef.current) return
      setProfile(prof ?? null)
      setAdminRole(roleRow ?? null)
      setPermissions(permRow ?? null)
      setAuthError(null)
      setStatus(prof ? 'authenticated' : 'error')
    } catch (e) {
      if (!mountedRef.current) return
      setAuthError(e?.message || 'Erreur réseau lors du chargement de la session.')
      setStatus('error')
    }
  }, [])

  // Initialisation unique de la session + écoute onAuthStateChange sans boucle
  useEffect(() => {
    mountedRef.current = true

    const applySession = nextSession => {
      if (!mountedRef.current) return
      const prevUserId = sessionRef.current?.user?.id ?? null
      const nextUserId = nextSession?.user?.id ?? null
      const prevToken = sessionRef.current?.access_token ?? null
      const nextToken = nextSession?.access_token ?? null

      // Ignore les événements redondants avec la même session déjà appliquée
      if (sessionRef.current !== undefined && prevUserId === nextUserId && prevToken === nextToken) {
        return
      }

      sessionRef.current = nextSession ?? null
      setSession(nextSession ?? null)

      if (!nextUserId) {
        syncedTokenRef.current = null
        setProfile(null)
        setAdminRole(null)
        setPermissions(null)
        setAuthError(null)
        setStatus('unauthenticated')
        return
      }

      // Lors d'un simple TOKEN_REFRESHED pour le même utilisateur déjà authentifié, ne pas réinitialiser le profil
      if (prevUserId === nextUserId && prevToken && nextToken && prevToken !== nextToken) {
        return
      }

      loadUserContext(nextSession)
    }

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!mountedRef.current) return
        if (error) {
          setAuthError(error.message)
          setStatus('error')
          return
        }
        applySession(data.session)
      })
      .catch(err => {
        if (!mountedRef.current) return
        setAuthError(err?.message || 'Impossible de vérifier la session.')
        setStatus('error')
      })

    const { data: authSub } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'INITIAL_SESSION') return
      applySession(nextSession)
    })

    return () => {
      mountedRef.current = false
      authSub.subscription.unsubscribe()
    }
  }, [loadUserContext])

  // Abonnement temps réel uniquement sur l'identifiant utilisateur courant (primitive stable)
  const userId = session?.user?.id ?? null
  useEffect(() => {
    if (!userId) return
    const ch = supabase
      .channel(`auth-roles-${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'admin_roles', filter: `user_id=eq.${userId}` },
        () => loadUserContext()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'role_permissions' },
        () => loadUserContext()
      )
      .subscribe()

    return () => {
      supabase.removeChannel(ch)
    }
  }, [userId, loadUserContext])

  const reload = useCallback(async overrideSession => {
    if (overrideSession) {
      sessionRef.current = overrideSession
      setSession(overrideSession)
      await loadUserContext(overrideSession)
      return
    }
    await loadUserContext(sessionRef.current)
  }, [loadUserContext])

  const value = {
    status,
    session,
    profile,
    authError,
    adminRole,
    permissions,
    isAdmin: Boolean(adminRole),
    isAdminPrincipal: adminRole?.role === 'admin_principal',
    reload
  }

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
