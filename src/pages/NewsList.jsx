import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { ANNOUNCEMENT_CATEGORIES, PRIORITY_META, formatDateTime, normalizeText } from '../lib/constants'
import { PublicFooter, PublicNavbar } from '../components/PublicLayout'
import {
  ArrowRightIcon,
  CalendarIcon,
  CheckBadgeIcon,
  PinIcon,
  SearchIcon
} from '../components/Icons'

const PRIORITY_RANK = { urgente: 3, importante: 2, normale: 1 }

function getExcerpt(item) {
  if (item.summary?.trim()) return item.summary.trim()
  const txt = (item.content || '').trim()
  return txt.length > 160 ? `${txt.slice(0, 160)}…` : txt
}

export default function NewsList() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('Toutes')
  const [onlyImportant, setOnlyImportant] = useState(false)

  const load = useCallback(async () => {
    setError('')
    const { data, error: fetchErr } = await supabase
      .from('announcements')
      .select('*')
      .eq('published', true)
      .order('is_pinned', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(100)

    if (fetchErr) {
      setError('Impossible de charger les actualités pour le moment.')
      setLoading(false)
      return
    }

    const sorted = [...(data || [])].sort((a, b) => {
      if (Boolean(b.is_pinned) !== Boolean(a.is_pinned)) return b.is_pinned ? 1 : -1
      const pa = PRIORITY_RANK[a.priority] || 1
      const pb = PRIORITY_RANK[b.priority] || 1
      if (pb !== pa) return pb - pa
      return new Date(b.created_at) - new Date(a.created_at)
    })
    setItems(sorted)
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
    const ch = supabase
      .channel('public-news-list-rt')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'announcements' }, load)
      .subscribe()
    return () => supabase.removeChannel(ch)
  }, [load])

  const categories = useMemo(() => {
    const used = new Set(items.map(i => i.category).filter(Boolean))
    const ordered = ANNOUNCEMENT_CATEGORIES.filter(c => used.has(c))
    for (const c of used) if (!ordered.includes(c)) ordered.push(c)
    return ['Toutes', ...ordered]
  }, [items])

  const filtered = useMemo(() => {
    const q = normalizeText(query)
    return items.filter(item => {
      if (category !== 'Toutes' && item.category !== category) return false
      if (onlyImportant && item.priority === 'normale' && !item.is_pinned) return false
      if (!q) return true
      const hay = normalizeText(`${item.title} ${item.summary || ''} ${item.content || ''} ${item.category || ''}`)
      return q.split(/\s+/).every(tok => hay.includes(tok))
    })
  }, [items, query, category, onlyImportant])

  return (
    <div className="min-h-screen bg-white text-slate-800 dark:bg-slate-950 dark:text-slate-100">
      <PublicNavbar />

      <section className="border-b border-slate-200/80 bg-sky/70 px-4 py-12 dark:border-slate-800 dark:bg-slate-900 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <p className="text-xs font-bold uppercase tracking-widest text-royal dark:text-blue-400">
            HTIB ATLANTIS · Information publique
          </p>
          <h1 className="mt-2 text-3xl font-extrabold text-navy dark:text-white sm:text-4xl">
            Actualités & Communiqués officiels
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-300 sm:text-base">
            Retrouvez toutes les publications officielles, calendriers d'examens, annonces administratives et événements de l'institut, librement accessibles sans connexion.
          </p>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <SearchIcon className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Rechercher une actualité, un communiqué, un examen..."
                className="w-full rounded-2xl border border-slate-200 bg-white py-3 pl-12 pr-4 text-sm outline-none transition focus:border-royal focus:ring-4 focus:ring-royal/10 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs font-semibold text-navy dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
              <input
                type="checkbox"
                checked={onlyImportant}
                onChange={e => setOnlyImportant(e.target.checked)}
              />
              Importantes & urgentes uniquement
            </label>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {categories.map(c => (
              <button
                key={c}
                onClick={() => setCategory(c)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  category === c
                    ? 'bg-navy text-white'
                    : 'bg-white text-slate-700 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        {error && (
          <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
            {error}
          </div>
        )}

        {loading ? (
          <p className="text-sm text-slate-500">Chargement des publications…</p>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-sky/30 p-10 text-center text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
            Aucune actualité publiée ne correspond à votre recherche.
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map(n => {
              const prio = PRIORITY_META[n.priority] || PRIORITY_META.normale
              return (
                <article
                  key={n.id}
                  className={`flex flex-col overflow-hidden rounded-2xl border bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:bg-slate-900 ${prio.border}`}
                >
                  {n.image_url && (
                    <Link to={`/actualites/${n.id}`} className="block aspect-[16/9] w-full overflow-hidden bg-slate-100">
                      <img
                        src={n.image_url}
                        alt={n.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-300 hover:scale-105"
                      />
                    </Link>
                  )}
                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                        {n.is_pinned && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-navy px-2.5 py-0.5 text-white">
                            <PinIcon className="h-3 w-3" /> Épinglée
                          </span>
                        )}
                        {n.is_official && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sky px-2.5 py-0.5 text-royal dark:bg-slate-800 dark:text-blue-300">
                            <CheckBadgeIcon className="h-3.5 w-3.5" /> Officielle
                          </span>
                        )}
                        {n.priority !== 'normale' && (
                          <span className={`rounded-full px-2.5 py-0.5 ${prio.badge}`}>{prio.label}</span>
                        )}
                        {n.video_url && (
                          <span className="rounded-full bg-navy/10 px-2.5 py-0.5 text-navy dark:bg-slate-800 dark:text-blue-200">
                            Vidéo
                          </span>
                        )}
                        {Array.isArray(n.media_urls) && n.media_urls.length > 0 && (
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            +{n.media_urls.length} photo{n.media_urls.length > 1 ? 's' : ''}
                          </span>
                        )}
                      </div>

                      {n.category && (
                        <div className="mt-2.5 text-xs font-semibold text-royal dark:text-blue-400">
                          {n.category}
                        </div>
                      )}
                      <h2 className="mt-1 text-lg font-bold leading-snug text-navy dark:text-white">
                        <Link to={`/actualites/${n.id}`} className="hover:text-royal dark:hover:text-blue-300">
                          {n.title}
                        </Link>
                      </h2>
                      <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                        {getExcerpt(n)}
                      </p>
                    </div>

                    <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                      <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                        <CalendarIcon className="h-3.5 w-3.5" />
                        {formatDateTime(n.created_at)}
                      </span>
                      <Link
                        to={`/actualites/${n.id}`}
                        className="inline-flex items-center gap-1 font-bold text-navy hover:text-royal dark:text-blue-300"
                      >
                        Lire la suite <ArrowRightIcon className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </main>

      <PublicFooter />
    </div>
  )
}
