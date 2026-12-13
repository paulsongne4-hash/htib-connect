import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth'
import { Logo } from '../ui'
import { PRIORITY_META, formatDateTime } from '../lib/constants'
import { PublicFooter, PublicNavbar } from '../components/PublicLayout'
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  CalendarIcon,
  ChatIcon,
  CheckBadgeIcon,
  GraduationCapIcon,
  NewspaperIcon,
  PinIcon,
  UsersIcon
} from '../components/Icons'

const HOMMAGE = [
  "Nous exprimons notre profonde gratitude au fondateur de HTIB ATLANTIS pour avoir eu la vision et le courage de créer cet institut.",
  "Grâce à cette initiative, de nombreux jeunes ont aujourd'hui la possibilité d'apprendre, de développer leurs compétences, de découvrir de nouvelles connaissances et de construire leur avenir professionnel.",
  "Derrière chaque étudiant qui apprend, chaque diplôme obtenu et chaque réussite se trouve une opportunité qui a commencé par une vision.",
  "Merci d'avoir créé cet établissement qui nous permet d'apprendre, de grandir et de croire en nos ambitions.",
  "Votre vision continue de vivre à travers chaque élève et chaque étudiant de HTIB ATLANTIS.",
  "Merci pour cette initiative. Merci pour cette opportunité. Merci pour l'avenir que vous contribuez à construire."
]

const FORMATIONS = [
  ['Secondaire', 'Seconde, Première et Terminale — séries F2, F3, F4, G1, G2, G3'],
  ['BTS', 'Brevet de technicien supérieur, 1re et 2e année'],
  ['Licence', 'Licence professionnelle, cours du jour et du soir'],
  ['Master', 'Master professionnel, formations modulaires et à la carte']
]

const DOMAINES = [
  "Sciences juridiques, politiques et de l'administration",
  "Sciences de l'homme et de la société",
  'Sciences économiques et de gestion',
  'Sciences et technologies'
]

const ESPACES = [
  ['Par niveau scolaire', 'Seconde, Première, Terminale : échanges ciblés par classe et série.'],
  ['Par filière supérieure', 'BTS, Licence, Master : suivi des promotions jour et soir.'],
  ['Entraide et cohésion', 'Partage de connaissances, conseils et vie étudiante à HTIB ATLANTIS.']
]

const PRIORITY_RANK = { urgente: 3, importante: 2, normale: 1 }

function getExcerpt(item) {
  if (item.summary?.trim()) return item.summary.trim()
  const txt = (item.content || '').trim()
  return txt.length > 150 ? `${txt.slice(0, 150)}…` : txt
}

export default function Home() {
  const { session } = useAuth()
  const [announcements, setAnnouncements] = useState([])
  const [loadingNews, setLoadingNews] = useState(true)
  const [newsError, setNewsError] = useState('')

  const loadAnnouncements = useCallback(async () => {
    const { data, error } = await supabase
      .from('announcements')
      .select('*')
      .eq('published', true)
      .order('is_pinned', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(30)

    if (error) {
      setNewsError('Impossible de charger les actualités pour le moment.')
      setLoadingNews(false)
      return
    }

    setNewsError('')
    const sorted = [...(data || [])].sort((a, b) => {
      if (Boolean(b.is_pinned) !== Boolean(a.is_pinned)) return b.is_pinned ? 1 : -1
      const pa = PRIORITY_RANK[a.priority] || 1
      const pb = PRIORITY_RANK[b.priority] || 1
      if (pb !== pa) return pb - pa
      return new Date(b.created_at) - new Date(a.created_at)
    })
    setAnnouncements(sorted)
    setLoadingNews(false)
  }, [])

  useEffect(() => {
    loadAnnouncements()
    const ch = supabase
      .channel('home-announcements-rt')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'announcements' }, loadAnnouncements)
      .subscribe()
    return () => supabase.removeChannel(ch)
  }, [loadAnnouncements])

  const importantNotices = useMemo(
    () => announcements.filter(a => a.priority === 'urgente' || a.priority === 'importante' || a.is_pinned),
    [announcements]
  )
  const urgentTop = useMemo(
    () => announcements.find(a => a.priority === 'urgente'),
    [announcements]
  )
  const recentNews = useMemo(() => announcements.slice(0, 6), [announcements])

  return (
    <div className="min-h-screen bg-white text-slate-800 dark:bg-slate-950 dark:text-slate-100">
      <PublicNavbar />

      {urgentTop && (
        <div className="bg-red-700 px-4 py-2.5 text-center text-xs font-semibold text-white sm:text-sm">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-2">
            <AlertTriangleIcon className="h-4 w-4 shrink-0" />
            <span>URGENT : {urgentTop.title}</span>
            <Link to={`/actualites/${urgentTop.id}`} className="underline hover:text-blue-100">
              Lire le communiqué
            </Link>
          </div>
        </div>
      )}

      {/* Hero institutionnel */}
      <section className="relative overflow-hidden border-b border-slate-200/70 bg-gradient-to-b from-white via-sky to-white dark:border-slate-800 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 sm:px-6 md:grid-cols-12 md:py-20">
          <div className="rise md:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-royal/20 bg-white px-3.5 py-1 text-xs font-semibold text-royal shadow-sm dark:border-slate-700 dark:bg-slate-900 dark:text-blue-300">
              <GraduationCapIcon className="h-4 w-4" />
              Plateforme officielle · Adétikopé, Togo
            </div>
            <h1 className="mt-5 text-3xl font-extrabold tracking-tight text-navy dark:text-white sm:text-4xl lg:text-5xl">
              Bienvenue dans la communauté{' '}
              <span className="text-royal dark:text-blue-400">HTIB ATLANTIS</span>
            </h1>
            <p className="mt-4 text-lg font-medium text-royal/90 dark:text-blue-200">
              Un établissement, plusieurs parcours, une seule communauté.
            </p>
            <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
              HTIB CONNECT est l'espace numérique qui rapproche les élèves, les étudiants et les différentes promotions de HTIB ATLANTIS. Consultez les actualités officielles, échangez dans vos groupes de classe et construisons ensemble notre avenir.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                to={session ? '/app' : '/inscription'}
                className="inline-flex items-center gap-2 rounded-full bg-navy px-6 py-3 text-sm font-bold text-white shadow-md transition hover:bg-royal"
              >
                {session ? 'Accéder à mon espace' : 'Rejoindre HTIB CONNECT'}
                <ArrowRightIcon className="h-4 w-4" />
              </Link>
              <Link
                to="/actualites"
                className="inline-flex items-center gap-2 rounded-full border border-navy/25 bg-white px-6 py-3 text-sm font-semibold text-navy transition hover:bg-sky dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800"
              >
                <NewspaperIcon className="h-4 w-4" />
                Lire les actualités
              </Link>
            </div>
          </div>

          <div className="pop md:col-span-5">
            <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
              <div className="mx-auto w-32 rounded-2xl border border-slate-100 bg-white p-2 shadow-sm">
                <Logo className="h-28 w-full" />
              </div>
              <div className="mt-5 text-center">
                <div className="text-base font-extrabold text-navy dark:text-white">
                  Institut Supérieur HTIB ATLANTIS
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Enseignement Secondaire · BTS · Licence · Master
                </p>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3 text-left text-xs">
                <div className="rounded-2xl bg-sky p-3 dark:bg-slate-800">
                  <div className="font-bold text-navy dark:text-white">Cours Jour & Soir</div>
                  <div className="mt-0.5 text-slate-600 dark:text-slate-300">Parcours adaptés</div>
                </div>
                <div className="rounded-2xl bg-sky p-3 dark:bg-slate-800">
                  <div className="font-bold text-navy dark:text-white">Groupes dédiés</div>
                  <div className="mt-0.5 text-slate-600 dark:text-slate-300">Secondaire & Supérieur</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Présentation institutionnelle */}
      <section id="presentation" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-widest text-royal dark:text-blue-400">
            Présentation de l'établissement
          </p>
          <h2 className="mt-2 text-2xl font-extrabold text-navy dark:text-white sm:text-3xl">
            L'Institut Supérieur HTIB ATLANTIS
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600 dark:text-slate-300">
            Situé à Adétikopé au Togo, HTIB ATLANTIS forme ses élèves et étudiants le jour et le soir dans quatre grands domaines académiques et professionnels :
          </p>
        </div>
        <div className="mt-7 grid gap-4 sm:grid-cols-2">
          {DOMAINES.map(d => (
            <div
              key={d}
              className="flex items-start gap-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:border-royal/40 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="mt-0.5 rounded-xl bg-sky p-2.5 text-royal dark:bg-slate-800 dark:text-blue-300">
                <GraduationCapIcon className="h-5 w-5" />
              </div>
              <div className="font-semibold text-navy dark:text-white">{d}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Formations & niveaux scolaires */}
      <section id="formations" className="border-y border-slate-200/70 bg-sky py-16 dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <p className="text-xs font-bold uppercase tracking-widest text-royal dark:text-blue-400">
            Parcours académiques
          </p>
          <h2 className="mt-2 text-2xl font-extrabold text-navy dark:text-white sm:text-3xl">
            Nos formations et niveaux scolaires
          </h2>
          <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {FORMATIONS.map(([title, desc]) => (
              <div
                key={title}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/80 border-t-4 border-t-navy bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:border-t-blue-500 dark:bg-slate-950"
              >
                <div>
                  <h3 className="text-lg font-bold text-navy dark:text-white">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{desc}</p>
                </div>
                <Link
                  to={session ? '/groupes' : '/inscription'}
                  className="mt-5 inline-flex items-center gap-1.5 text-xs font-bold text-royal hover:underline dark:text-blue-400"
                >
                  Voir les groupes <ArrowRightIcon className="h-3.5 w-3.5" />
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Informations importantes */}
      {importantNotices.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pt-16 sm:px-6">
          <div className="rounded-3xl border border-navy/15 bg-navy p-6 text-white shadow-lg sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <AlertTriangleIcon className="h-6 w-6 text-brand" />
                <h2 className="text-xl font-extrabold sm:text-2xl">Informations importantes</h2>
              </div>
              <Link
                to="/actualites"
                className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-4 py-1.5 text-xs font-semibold text-white hover:bg-white/25"
              >
                Toutes les communications <ArrowRightIcon className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              {importantNotices.slice(0, 4).map(item => (
                <Link
                  key={item.id}
                  to={`/actualites/${item.id}`}
                  className="group rounded-2xl border border-white/15 bg-white/10 p-4 transition hover:bg-white/15"
                >
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                    {item.priority === 'urgente' && (
                      <span className="rounded-full bg-red-600 px-2.5 py-0.5 text-white">Urgente</span>
                    )}
                    {item.priority === 'importante' && (
                      <span className="rounded-full bg-brand px-2.5 py-0.5 text-white">Importante</span>
                    )}
                    {item.is_pinned && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5">
                        <PinIcon className="h-3 w-3" /> Épinglée
                      </span>
                    )}
                    <span className="ml-auto text-blue-200">{formatDateTime(item.created_at)}</span>
                  </div>
                  <h3 className="mt-2 font-bold group-hover:underline">{item.title}</h3>
                  <p className="mt-1 line-clamp-2 text-xs text-blue-100/85">{getExcerpt(item)}</p>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Actualités récentes */}
      <section id="actualites" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-royal dark:text-blue-400">
              Communication officielle
            </p>
            <h2 className="mt-1 text-2xl font-extrabold text-navy dark:text-white sm:text-3xl">
              ACTUALITÉS ET INFORMATIONS OFFICIELLES DE HTIB ATLANTIS
            </h2>
          </div>
          <Link
            to="/actualites"
            className="inline-flex items-center gap-2 rounded-full border border-navy/25 px-5 py-2 text-sm font-semibold text-navy transition hover:bg-sky dark:border-slate-700 dark:text-white dark:hover:bg-slate-800"
          >
            Toutes les actualités
            <ArrowRightIcon className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-7 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {newsError && (
            <p className="col-span-full rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
              {newsError}
            </p>
          )}
          {loadingNews && (
            <p className="col-span-full text-sm text-slate-500">Chargement des actualités…</p>
          )}
          {!loadingNews && recentNews.length === 0 && (
            <div className="col-span-full rounded-2xl border border-slate-200 bg-sky/40 p-8 text-center text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
              Les actualités et communiqués officiels publiés par l'administration apparaîtront ici automatiquement, sans inscription requise.
            </div>
          )}
          {recentNews.map(n => {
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
                    </div>

                    {n.category && (
                      <div className="mt-2.5 text-xs font-semibold text-royal dark:text-blue-400">
                        {n.category}
                      </div>
                    )}
                    <h3 className="mt-1 text-lg font-bold leading-snug text-navy dark:text-white">
                      <Link to={`/actualites/${n.id}`} className="hover:text-royal dark:hover:text-blue-300">
                        {n.title}
                      </Link>
                    </h3>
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
      </section>

      {/* Communauté étudiante */}
      <section id="communaute" className="bg-navy px-4 py-16 text-white sm:px-6">
        <div className="mx-auto max-w-6xl">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-widest text-blue-300">Vie étudiante</p>
              <h2 className="mt-1 text-2xl font-extrabold sm:text-3xl">La communauté étudiante HTIB CONNECT</h2>
              <p className="mt-3 text-sm leading-relaxed text-blue-100/85 sm:text-base">
                Inscrivez-vous en quelques secondes, recherchez votre classe ou votre filière parmi les groupes préconfigurés et échangez en temps réel avec vos camarades.
              </p>
            </div>
            <Link
              to={session ? '/groupes' : '/inscription'}
              className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-bold text-navy shadow transition hover:bg-sky"
            >
              <UsersIcon className="h-4 w-4" />
              {session ? 'Explorer tous les groupes' : 'Rejoindre un groupe'}
            </Link>
          </div>

          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {ESPACES.map(([title, desc]) => (
              <div key={title} className="rounded-2xl border border-white/15 bg-white/10 p-6">
                <ChatIcon className="h-6 w-6 text-brand" />
                <h3 className="mt-3 text-base font-bold">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-blue-100/85">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Hommage au fondateur (photo et texte conservés) */}
      <section id="hommage" className="bg-gradient-to-b from-sky to-white px-4 py-16 dark:from-slate-900 dark:to-slate-950 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <div className="text-center">
            <p className="text-xs font-bold uppercase tracking-[0.28em] text-royal dark:text-blue-400">
              Hommage au fondateur
            </p>
            <h2 className="mx-auto mt-2 max-w-2xl font-serif text-2xl font-bold text-navy dark:text-white md:text-4xl">
              À CELUI QUI A DONNÉ NAISSANCE À NOTRE AVENIR
            </h2>
          </div>

          <div className="mt-10 grid items-center gap-8 md:grid-cols-12">
            <div className="md:col-span-5">
              <div className="rounded-3xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-800 dark:bg-slate-900">
                <img
                  src="/brand/fondateur.jpg"
                  alt="Le fondateur de HTIB ATLANTIS"
                  className="aspect-[99/64] w-full rounded-2xl object-cover"
                />
              </div>
            </div>
            <div className="space-y-3 font-serif text-base leading-relaxed text-slate-700 dark:text-slate-200 md:col-span-7 md:text-lg">
              {HOMMAGE.map(p => (
                <p key={p}>{p}</p>
              ))}
              <p className="pt-2 text-right font-semibold italic text-navy dark:text-blue-300">
                Avec reconnaissance, la communauté des élèves et étudiants de HTIB ATLANTIS.
              </p>
            </div>
          </div>
        </div>
      </section>

      <PublicFooter />
    </div>
  )
}
