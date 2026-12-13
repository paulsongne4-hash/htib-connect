import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth'
import { normalizeText } from '../lib/constants'
import { ArrowRightIcon, SearchIcon, UsersIcon } from './Icons'

const QUICK_EXAMPLES = ['Première F2', 'Terminale G2', 'BTS 1re année', 'Licence 2e année']

export default function GroupsDirectory({ onOpenGroup, onMembershipsChange }) {
  const { session } = useAuth()
  const [groups, setGroups] = useState([])
  const [memberships, setMemberships] = useState([])
  const [memberCounts, setMemberCounts] = useState({})
  const [query, setQuery] = useState('')
  const [deptFilter, setDeptFilter] = useState('all')
  const [busyId, setBusyId] = useState(null)
  const [notice, setNotice] = useState('')
  const [err, setErr] = useState('')
  const [loading, setLoading] = useState(true)
  const onMembershipsChangeRef = useRef(onMembershipsChange)
  onMembershipsChangeRef.current = onMembershipsChange

  const load = useCallback(async () => {
    setLoading(true)
    const [gRes, mRes] = await Promise.all([
      supabase.from('groups').select('*').order('department').order('name'),
      supabase.from('group_members').select('group_id, user_id')
    ])

    if (gRes.error) {
      setErr(`Impossible de charger les groupes : ${gRes.error.message}`)
      setLoading(false)
      return
    }

    const allGroups = gRes.data || []
    const allMembers = mRes.data || []

    const counts = {}
    const mine = []
    for (const row of allMembers) {
      counts[row.group_id] = (counts[row.group_id] || 0) + 1
      if (row.user_id === session.user.id) mine.push(row.group_id)
    }

    setGroups(allGroups)
    setMemberCounts(counts)
    setMemberships(mine)
    setLoading(false)
    if (onMembershipsChangeRef.current) onMembershipsChangeRef.current(mine, allGroups)
  }, [session.user.id])

  useEffect(() => {
    load()
    const ch = supabase
      .channel('groups-directory-rt')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'groups' }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'group_members' }, load)
      .subscribe()
    return () => supabase.removeChannel(ch)
  }, [load])

  const joinGroup = async group => {
    setErr('')
    setNotice('')
    setBusyId(group.id)
    const { error } = await supabase
      .from('group_members')
      .insert({ group_id: group.id, user_id: session.user.id })

    if (error && error.code !== '23505') {
      setErr(`Impossible de rejoindre ce groupe : ${error.message}`)
    } else {
      setNotice(`Vous avez rejoint le groupe « ${group.name} ». Vous pouvez maintenant ouvrir la discussion.`)
      await load()
    }
    setBusyId(null)
  }

  const myGroups = useMemo(
    () => groups.filter(g => memberships.includes(g.id)),
    [groups, memberships]
  )

  const filtered = useMemo(() => {
    const q = normalizeText(query)
    return groups.filter(g => {
      if (deptFilter === 'secondaire' && g.department !== 'Enseignement secondaire') return false
      if (deptFilter === 'superieur' && g.department !== 'Enseignement supérieur') return false
      if (!q) return true
      const hay = normalizeText(`${g.name} ${g.level || ''} ${g.series || ''} ${g.department || ''} ${g.description || ''}`)
      return q.split(/\s+/).every(token => hay.includes(token))
    })
  }, [groups, query, deptFilter])

  return (
    <div className="space-y-6">
      {/* Rubrique Mes groupes */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-navy dark:text-white">Mes groupes ({myGroups.length})</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Vos classes et promotions rejointes. Vous pouvez appartenir à plusieurs groupes.
            </p>
          </div>
        </div>
        {myGroups.length === 0 ? (
          <p className="mt-3 rounded-xl bg-sky px-4 py-3 text-sm text-navy dark:bg-slate-800 dark:text-blue-200">
            Vous n'avez pas encore rejoint de groupe scolaire. Recherchez votre classe ci-dessous puis cliquez sur « Rejoindre le groupe ».
          </p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {myGroups.map(g => (
              <div
                key={g.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-sky/50 p-3.5 dark:border-slate-700 dark:bg-slate-800"
              >
                <div className="min-w-0">
                  <div className="truncate font-bold text-navy dark:text-white">{g.name}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {memberCounts[g.id] || 0} membre{(memberCounts[g.id] || 0) > 1 ? 's' : ''}
                  </div>
                </div>
                <button
                  onClick={() => onOpenGroup(g)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-navy px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-royal"
                >
                  Ouvrir mon groupe
                  <ArrowRightIcon className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Tous les groupes */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2.5">
          <div className="rounded-xl bg-sky p-2 text-royal dark:bg-slate-800 dark:text-blue-300">
            <UsersIcon className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-navy dark:text-white sm:text-2xl">Tous les groupes</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
              Groupes préconfigurés pour l'enseignement secondaire et l'enseignement supérieur.
            </p>
          </div>
        </div>

        <div className="mt-4">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              aria-label="Rechercher ma classe ou mon groupe"
              placeholder="Rechercher ma classe ou mon groupe..."
              value={query}
              onChange={e => setQuery(e.target.value)}
              className="w-full rounded-2xl border-2 border-navy/20 bg-sky/40 py-3.5 pl-12 pr-4 text-sm font-medium text-navy outline-none transition focus:border-royal focus:bg-white focus:ring-4 focus:ring-royal/10 dark:border-slate-700 dark:bg-slate-950 dark:text-white sm:text-base"
            />
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400">Exemples :</span>
            {QUICK_EXAMPLES.map(ex => (
              <button
                key={ex}
                type="button"
                onClick={() => setQuery(ex)}
                className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-medium text-slate-700 hover:border-royal hover:text-royal dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {ex}
              </button>
            ))}
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="ml-auto font-semibold text-royal hover:underline dark:text-blue-400"
              >
                Effacer
              </button>
            )}
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {[
              ['all', `Tous (${groups.length})`],
              ['secondaire', 'Enseignement secondaire'],
              ['superieur', 'Enseignement supérieur']
            ].map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setDeptFilter(k)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                  deptFilter === k
                    ? 'bg-navy text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {notice && (
          <div className="mt-4 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800 dark:border-green-900 dark:bg-green-950/40 dark:text-green-200">
            {notice}
          </div>
        )}
        {err && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
            {err}
          </div>
        )}

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {loading && <p className="text-sm text-slate-500">Chargement des groupes…</p>}
          {!loading && filtered.length === 0 && (
            <p className="col-span-full rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-500 dark:bg-slate-800 dark:text-slate-300">
              Aucun groupe ne correspond à « {query} ».
            </p>
          )}
          {filtered.map(g => {
            const joined = memberships.includes(g.id)
            const count = memberCounts[g.id] || 0
            return (
              <article
                key={g.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/90 p-4 transition hover:border-royal/50 dark:border-slate-700"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-bold text-navy dark:text-white">{g.name}</h3>
                    <span className="shrink-0 rounded-full bg-sky px-2.5 py-0.5 text-xs font-semibold text-navy dark:bg-slate-800 dark:text-blue-200">
                      {count} membre{count > 1 ? 's' : ''}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                    {g.level && (
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        Niveau : {g.level}
                      </span>
                    )}
                    {(g.series || g.department) && (
                      <span className="rounded-full bg-sky px-2.5 py-0.5 font-medium text-royal dark:bg-slate-800 dark:text-blue-300">
                        {g.series ? `Filière / Série : ${g.series}` : g.department}
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                    {g.description || 'Groupe de discussion et d’entraide de HTIB ATLANTIS.'}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <span className="truncate text-xs text-slate-400">{g.department || 'HTIB ATLANTIS'}</span>
                  {joined ? (
                    <button
                      onClick={() => onOpenGroup(g)}
                      className="shrink-0 rounded-full bg-navy px-4 py-2 text-xs font-semibold text-white transition hover:bg-royal"
                    >
                      Ouvrir mon groupe
                    </button>
                  ) : (
                    <button
                      disabled={busyId === g.id}
                      onClick={() => joinGroup(g)}
                      className="shrink-0 rounded-full bg-royal px-4 py-2 text-xs font-semibold text-white transition hover:bg-navy disabled:opacity-50"
                    >
                      {busyId === g.id ? 'Adhésion…' : 'Rejoindre le groupe'}
                    </button>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      </section>
    </div>
  )
}
