import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { PRIORITY_META, formatDateTime } from '../lib/constants'
import { PublicFooter, PublicNavbar } from '../components/PublicLayout'
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CalendarIcon,
  CheckBadgeIcon,
  PinIcon
} from '../components/Icons'

export default function NewsDetail() {
  const { id } = useParams()
  const [article, setArticle] = useState(null)
  const [related, setRelated] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    setLoading(true)
    Promise.all([
      supabase.from('announcements').select('*').eq('id', id).eq('published', true).maybeSingle(),
      supabase
        .from('announcements')
        .select('*')
        .eq('published', true)
        .neq('id', id)
        .order('created_at', { ascending: false })
        .limit(3)
    ]).then(([artRes, relRes]) => {
      if (!active) return
      setArticle(artRes.data || null)
      setRelated(relRes.data || [])
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [id])

  const prio = PRIORITY_META[article?.priority] || PRIORITY_META.normale

  return (
    <div className="min-h-screen bg-white text-slate-800 dark:bg-slate-950 dark:text-slate-100">
      <PublicNavbar />

      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <Link
          to="/actualites"
          className="inline-flex items-center gap-2 text-sm font-semibold text-royal hover:underline dark:text-blue-400"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          Retour aux actualités
        </Link>

        {loading ? (
          <div className="mt-8 rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500 dark:border-slate-800">
            Chargement de l'article…
          </div>
        ) : !article ? (
          <div className="mt-8 rounded-2xl border border-slate-200 bg-sky/40 p-10 text-center dark:border-slate-800 dark:bg-slate-900">
            <h1 className="text-xl font-bold text-navy dark:text-white">Actualité introuvable</h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Cette publication n'existe pas ou n'est pas encore publiée.
            </p>
            <Link
              to="/actualites"
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-navy px-5 py-2 text-sm font-semibold text-white"
            >
              Voir toutes les actualités
            </Link>
          </div>
        ) : (
          <article className="mt-6 overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            {article.image_url && (
              <div className="aspect-[16/9] w-full overflow-hidden bg-slate-100">
                <img src={article.image_url} alt={article.title} className="h-full w-full object-cover" />
              </div>
            )}

            <div className="p-6 sm:p-10">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                {article.is_pinned && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-navy px-3 py-1 text-white">
                    <PinIcon className="h-3.5 w-3.5" /> Épinglée
                  </span>
                )}
                {article.is_official && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky px-3 py-1 text-royal dark:bg-slate-800 dark:text-blue-300">
                    <CheckBadgeIcon className="h-4 w-4" /> Information officielle
                  </span>
                )}
                {article.priority !== 'normale' && (
                  <span className={`rounded-full px-3 py-1 ${prio.badge}`}>{prio.label}</span>
                )}
                {article.category && (
                  <span className="rounded-full border border-slate-200 px-3 py-1 text-slate-600 dark:border-slate-700 dark:text-slate-300">
                    {article.category}
                  </span>
                )}
              </div>

              <h1 className="mt-4 text-2xl font-extrabold leading-tight text-navy dark:text-white sm:text-4xl">
                {article.title}
              </h1>

              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-slate-100 pb-5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <span className="font-semibold text-navy dark:text-blue-300">
                  {article.author_role || 'Administration HTIB'}
                  {article.author_name ? ` · ${article.author_name}` : ''}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CalendarIcon className="h-4 w-4" />
                  Publié le {formatDateTime(article.created_at)}
                </span>
              </div>

              {article.summary && (
                <p className="mt-6 rounded-2xl border-l-4 border-royal bg-sky/60 p-4 text-base font-medium leading-relaxed text-navy dark:bg-slate-800 dark:text-blue-100">
                  {article.summary}
                </p>
              )}

              <div className="mt-6 whitespace-pre-wrap text-base leading-relaxed text-slate-700 dark:text-slate-200">
                {article.content}
              </div>

              {article.video_url && (
                <div className="mt-8">
                  <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-navy dark:text-blue-300">
                    Vidéo associée
                  </h2>
                  <video
                    src={article.video_url}
                    controls
                    playsInline
                    preload="metadata"
                    className="max-h-[480px] w-full rounded-2xl border border-slate-200 bg-black dark:border-slate-800"
                  />
                </div>
              )}

              {Array.isArray(article.media_urls) && article.media_urls.length > 0 && (
                <div className="mt-8">
                  <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-navy dark:text-blue-300">
                    Galerie photos ({article.media_urls.length})
                  </h2>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {article.media_urls.map((url, idx) => (
                      <a
                        key={`${url}-${idx}`}
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="block overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-800"
                      >
                        <img
                          src={url}
                          alt={`${article.title} - photo ${idx + 1}`}
                          loading="lazy"
                          className="aspect-[16/10] w-full object-cover transition duration-300 hover:scale-105"
                        />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </article>
        )}

        {related.length > 0 && (
          <section className="mt-12">
            <h2 className="text-lg font-bold text-navy dark:text-white">Autres actualités récentes</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              {related.map(r => (
                <Link
                  key={r.id}
                  to={`/actualites/${r.id}`}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-royal/40 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="text-[11px] font-semibold text-royal dark:text-blue-400">{r.category}</div>
                  <h3 className="mt-1 line-clamp-2 text-sm font-bold text-navy dark:text-white">{r.title}</h3>
                  <div className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-royal dark:text-blue-300">
                    Lire <ArrowRightIcon className="h-3.5 w-3.5" />
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>

      <PublicFooter />
    </div>
  )
}
