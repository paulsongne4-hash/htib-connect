import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth'
import { Logo, ThemeToggle } from '../ui'
import { ADMIN_ROLE_LABELS, PRIORITY_META, formatDateTime } from '../lib/constants'
import {
  extractStoragePath,
  formatBytes,
  prepareChatFile,
  uploadWithProgress,
  validateChatFile
} from '../lib/media'
import GroupsDirectory from '../components/GroupsDirectory'
import NotificationsBell from '../components/NotificationsBell'
import AdminDashboard from '../components/AdminDashboard'
import ProfilePanel from '../components/ProfilePanel'
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  ChatIcon,
  FlagIcon,
  HomeIcon,
  ShieldIcon,
  UserIcon,
  UsersIcon
} from '../components/Icons'

const card = 'rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900'
const btn = 'inline-flex items-center justify-center rounded-full bg-navy px-5 py-2 text-sm font-semibold text-white transition hover:bg-royal disabled:opacity-50'
const field = 'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-royal focus:ring-2 focus:ring-royal/15 dark:border-slate-700 dark:bg-slate-800'

let profileColsCache = 'first_name,last_name,username,avatar_url'

async function runWithProfileCols(buildQuery) {
  let res = await buildQuery(profileColsCache)
  if (res.error && res.error.message?.includes('username')) {
    profileColsCache = 'first_name,last_name,avatar_url'
    res = await buildQuery(profileColsCache)
  }
  return res
}

const displayUser = p => {
  if (p?.username?.trim()) return `@${p.username.trim()}`
  return `${p?.first_name || ''} ${p?.last_name || ''}`.trim() || 'Membre'
}

function AvatarSmall({ profile }) {
  if (profile?.avatar_url) {
    return (
      <img
        src={profile.avatar_url}
        alt={displayUser(profile)}
        loading="lazy"
        className="h-7 w-7 shrink-0 rounded-full border border-slate-200 object-cover dark:border-slate-700"
      />
    )
  }
  const ch = (profile?.username || profile?.first_name || 'M')[0]?.toUpperCase() || 'M'
  return (
    <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-sky text-[11px] font-bold text-navy dark:bg-slate-800 dark:text-blue-200">
      {ch}
    </div>
  )
}

function deriveFileName(msg) {
  if (msg.attachment_name) return msg.attachment_name
  if (msg.content?.startsWith('📎 ')) return msg.content.slice(2).trim()
  const path = extractStoragePath(msg.attachment_url, 'chat-files') || msg.attachment_url || ''
  const base = path.split('/').pop() || 'Fichier'
  return base.replace(/^\d+-\d+-/, '')
}

function ChatAttachment({ msg, isMe }) {
  const [signedUrl, setSignedUrl] = useState('')
  const [loadErr, setLoadErr] = useState(false)

  useEffect(() => {
    let active = true
    if (!msg.attachment_url) return
    const path = extractStoragePath(msg.attachment_url, 'chat-files') || msg.attachment_url
    supabase.storage
      .from('chat-files')
      .createSignedUrl(path, 3600)
      .then(({ data, error }) => {
        if (!active) return
        if (error || !data?.signedUrl) setLoadErr(true)
        else setSignedUrl(data.signedUrl)
      })
    return () => {
      active = false
    }
  }, [msg.attachment_url])

  if (!msg.attachment_url) return null
  const fileName = deriveFileName(msg)

  if (loadErr) {
    return (
      <div className="mt-1.5 rounded-xl bg-black/10 px-3 py-2 text-xs opacity-80">
        Pièce jointe indisponible ({fileName})
      </div>
    )
  }

  if (!signedUrl) {
    return (
      <div className="mt-1.5 rounded-xl bg-black/10 px-3 py-2 text-xs opacity-75">
        Chargement du fichier…
      </div>
    )
  }

  if (msg.attachment_type === 'image') {
    return (
      <a href={signedUrl} target="_blank" rel="noreferrer" className="mt-1.5 block overflow-hidden rounded-xl">
        <img
          src={signedUrl}
          alt={fileName}
          loading="lazy"
          className="max-h-64 w-full rounded-xl object-cover"
        />
      </a>
    )
  }

  return (
    <a
      href={signedUrl}
      target="_blank"
      rel="noreferrer"
      download={fileName}
      className={`mt-1.5 flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
        isMe
          ? 'border-white/25 bg-white/10 text-white hover:bg-white/20'
          : 'border-slate-200 bg-white text-navy hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-blue-200'
      }`}
    >
      <span className="text-base">📄</span>
      <span className="min-w-0 flex-1 truncate">{fileName}</span>
      {msg.attachment_size ? (
        <span className="shrink-0 opacity-75">{formatBytes(msg.attachment_size)}</span>
      ) : null}
      <span className="shrink-0 underline">Ouvrir</span>
    </a>
  )
}

export default function Dashboard({ initialTab = 'feed' }) {
  const { adminRole, isAdmin } = useAuth()
  const [tab, setTab] = useState(initialTab)
  const [group, setGroup] = useState(null)
  const [toast, setToast] = useState(null)
  const toastTimerRef = useRef(null)

  useEffect(() => {
    setTab(initialTab)
  }, [initialTab])

  useEffect(() => () => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
  }, [])

  const showToast = useCallback(notif => {
    setToast(notif)
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    toastTimerRef.current = setTimeout(() => {
      setToast(curr => (curr?.id === notif.id ? null : curr))
    }, 7000)
  }, [])

  const tabs = [
    ['feed', HomeIcon, 'Actualités'],
    ['groups', UsersIcon, 'Groupes'],
    ['chat', ChatIcon, 'Messages'],
    ...(isAdmin ? [['admin', ShieldIcon, 'Admin']] : []),
    ['me', UserIcon, 'Profil']
  ]

  return (
    <div className="min-h-screen bg-sky pb-24 dark:bg-slate-950 dark:text-white md:pb-10">
      <header className="sticky top-0 z-20 bg-navy text-white shadow">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5 sm:px-6">
          <Link to="/" className="flex min-w-0 items-center gap-2.5">
            <Logo className="h-9 w-9 shrink-0 bg-white p-0.5" />
            <b className="truncate text-sm sm:text-base">HTIB CONNECT</b>
          </Link>
          {isAdmin && (
            <span className="hidden rounded-full bg-brand px-2.5 py-0.5 text-[11px] font-bold sm:inline-block">
              {adminRole?.title || ADMIN_ROLE_LABELS[adminRole?.role]}
            </span>
          )}

          {/* Navigation Desktop */}
          <nav className="ml-4 hidden items-center gap-1 md:flex">
            {tabs.map(([k, Icon, label]) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  tab === k ? 'bg-white text-navy' : 'text-blue-100 hover:bg-white/10'
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}
          </nav>

          <div className="flex-1" />
          <Link to="/actualites" className="hidden rounded-full border border-white/30 px-3 py-1 text-xs font-medium hover:bg-white/10 sm:inline-block">
            Site public
          </Link>
          <NotificationsBell onToast={showToast} />
          <ThemeToggle className="text-white hover:bg-white/10" />
        </div>
      </header>

      {toast && (
        <div className="mx-auto mt-3 max-w-4xl px-4">
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-red-400 bg-red-600 px-4 py-3 text-sm text-white shadow-lg">
            <div className="flex items-center gap-2.5">
              <AlertTriangleIcon className="h-5 w-5 shrink-0" />
              <div>
                <b>{toast.title || 'Nouvelle information importante'}</b>
                {toast.body && <p className="text-xs text-white/90">{toast.body}</p>}
              </div>
            </div>
            <button onClick={() => setToast(null)} className="rounded-full bg-white/20 px-3 py-1 text-xs font-bold">
              Fermer
            </button>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-4xl p-4 sm:p-6">
        {tab === 'feed' && (
          <Feed
            onOpenGroups={() => setTab('groups')}
            onOpenGroup={g => {
              setGroup(g)
              setTab('chat')
            }}
          />
        )}
        {tab === 'groups' && (
          <GroupsDirectory
            onOpenGroup={g => {
              setGroup(g)
              setTab('chat')
            }}
          />
        )}
        {tab === 'chat' && <Chat initial={group} onOpenGroups={() => setTab('groups')} />}
        {tab === 'admin' && isAdmin && <AdminDashboard />}
        {tab === 'me' && (
          <ProfilePanel
            onOpenGroups={() => setTab('groups')}
            onOpenGroup={g => {
              setGroup(g)
              setTab('chat')
            }}
          />
        )}
      </main>

      {/* Navigation Mobile / Android */}
      <nav
        className="fixed inset-x-0 bottom-0 z-20 grid border-t border-slate-200 bg-white shadow-lg dark:border-slate-800 dark:bg-slate-900 md:hidden"
        style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
      >
        {tabs.map(([k, Icon, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`flex flex-col items-center justify-center gap-1 py-2 text-[11px] transition ${
              tab === k ? 'font-bold text-navy dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Icon className="h-5 w-5" />
            <span className="max-w-full truncate px-1">{label}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}

const FEED_PAGE_SIZE = 15

function Feed({ onOpenGroups, onOpenGroup }) {
  const { session, isAdmin } = useAuth()
  const [posts, setPosts] = useState([])
  const [hasMore, setHasMore] = useState(false)
  const [officialNews, setOfficialNews] = useState([])
  const [myGroups, setMyGroups] = useState([])
  const [txt, setTxt] = useState('')
  const [official, setOfficial] = useState(false)
  const [err, setErr] = useState('')
  const [info, setInfo] = useState('')

  const load = useCallback(async (limitCount = FEED_PAGE_SIZE) => {
    const [pRes, aRes, gmRes] = await Promise.all([
      runWithProfileCols(cols =>
        supabase
          .from('posts')
          .select(`*, profiles(${cols}), reactions(user_id), comments(count)`)
          .order('created_at', { ascending: false })
          .limit(limitCount + 1)
      ),
      supabase
        .from('announcements')
        .select('*')
        .eq('published', true)
        .order('is_pinned', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(3),
      supabase
        .from('group_members')
        .select('groups(id,name,level,series)')
        .eq('user_id', session.user.id)
    ])
    if (pRes.error) setErr(pRes.error.message)
    const rows = pRes.data || []
    setHasMore(rows.length > limitCount)
    setPosts(rows.slice(0, limitCount))
    setOfficialNews(aRes.data || [])
    setMyGroups((gmRes.data || []).map(x => x.groups).filter(Boolean))
  }, [session.user.id])

  useEffect(() => {
    load(FEED_PAGE_SIZE)
    const ch = supabase
      .channel('feed-rt')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'posts' }, () => load(FEED_PAGE_SIZE))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'announcements' }, () => load(FEED_PAGE_SIZE))
      .subscribe()
    return () => {
      supabase.removeChannel(ch)
    }
  }, [load])

  const publish = async () => {
    if (!txt.trim()) return
    setErr('')
    setInfo('')
    const { error } = await supabase.from('posts').insert({
      user_id: session.user.id,
      category: official && isAdmin ? 'actualites' : 'etudiants',
      content: txt.trim(),
      is_official: isAdmin ? official : false
    })
    if (error) setErr(error.message)
    else {
      setTxt('')
      load(posts.length || FEED_PAGE_SIZE)
    }
  }

  const like = async p => {
    const reactions = p.reactions || []
    const mine = reactions.some(r => r.user_id === session.user.id)
    if (mine) await supabase.from('reactions').delete().eq('post_id', p.id).eq('user_id', session.user.id)
    else await supabase.from('reactions').insert({ user_id: session.user.id, post_id: p.id })
    load(posts.length || FEED_PAGE_SIZE)
  }

  const remove = async p => {
    const { error } = await supabase.from('posts').delete().eq('id', p.id)
    if (error) setErr(error.message)
    else load(posts.length || FEED_PAGE_SIZE)
  }

  const reportPost = async p => {
    const reason = window.prompt('Motif du signalement :')
    if (!reason?.trim()) return
    const { error } = await supabase.from('reports').insert({
      reporter_id: session.user.id,
      post_id: p.id,
      reason: reason.trim()
    })
    if (error) setErr(error.message)
    else setInfo('Signalement transmis aux responsables.')
  }

  return (
    <div className="space-y-4">
      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-navy dark:text-white">Mes groupes ({myGroups.length})</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {myGroups.length === 0
                ? 'Rejoignez votre classe ou promotion pour échanger avec vos camarades.'
                : 'Accédez directement à vos espaces de discussion.'}
            </p>
          </div>
          <button onClick={onOpenGroups} className={btn}>
            {myGroups.length === 0 ? 'Rejoindre un groupe' : 'Tous les groupes'}
          </button>
        </div>
        {myGroups.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {myGroups.map(g => (
              <button
                key={g.id}
                onClick={() => onOpenGroup(g)}
                className="inline-flex items-center gap-1.5 rounded-full border border-navy/15 bg-sky px-3.5 py-1.5 text-xs font-semibold text-navy hover:border-royal dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <ChatIcon className="h-3.5 w-3.5 text-royal dark:text-blue-400" />
                {g.name}
              </button>
            ))}
          </div>
        )}
      </section>

      {officialNews.length > 0 && (
        <section className="rounded-2xl border border-royal/25 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold uppercase tracking-wide text-navy dark:text-white">
              Informations officielles récentes
            </h2>
            <Link to="/actualites" className="inline-flex items-center gap-1 text-xs font-semibold text-royal hover:underline dark:text-blue-400">
              Tout voir <ArrowRightIcon className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="mt-3 space-y-2.5">
            {officialNews.map(n => {
              const prio = PRIORITY_META[n.priority] || PRIORITY_META.normale
              return (
                <Link
                  key={n.id}
                  to={`/actualites/${n.id}`}
                  className={`block rounded-xl border p-3 text-sm transition hover:bg-sky/40 dark:hover:bg-slate-800 ${prio.border}`}
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`rounded-full px-2 py-0.5 font-semibold ${prio.badge}`}>{prio.label}</span>
                    <span className="text-slate-500">{n.category}</span>
                    <span className="ml-auto text-slate-400">{formatDateTime(n.created_at)}</span>
                  </div>
                  <div className="mt-1 font-bold text-navy dark:text-white">{n.title}</div>
                  <p className="mt-0.5 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                    {n.summary || n.content}
                  </p>
                </Link>
              )
            })}
          </div>
        </section>
      )}

      <div className={card}>
        <textarea
          className={field}
          rows={3}
          placeholder="Partagez une actualité ou un conseil avec la communauté…"
          value={txt}
          onChange={e => setTxt(e.target.value)}
        />
        {err && <p className="mt-2 text-xs text-red-600">{err}</p>}
        {info && <p className="mt-2 text-xs text-green-700 dark:text-green-300">{info}</p>}
        <div className="mt-3 flex items-center justify-between">
          {isAdmin ? (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={official} onChange={e => setOfficial(e.target.checked)} /> Annonce officielle
            </label>
          ) : (
            <span />
          )}
          <button className={btn} onClick={publish}>
            Publier
          </button>
        </div>
      </div>

      {posts.map(p => (
        <article key={p.id} className={card}>
          <div className="flex items-center gap-2.5 text-sm">
            <AvatarSmall profile={p.profiles} />
            <b className="text-navy dark:text-white">{displayUser(p.profiles)}</b>
            {p.is_official && <span className="rounded-full bg-navy px-2.5 py-0.5 text-xs font-semibold text-white">Officiel</span>}
            <span className="ml-auto text-xs text-slate-500">{new Date(p.created_at).toLocaleDateString('fr-FR')}</span>
          </div>
          <p className="mt-2.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-200">{p.content}</p>
          <div className="mt-3 flex items-center gap-4 text-xs font-semibold text-slate-500">
            <button onClick={() => like(p)} className="hover:text-navy dark:hover:text-white">
              {(p.reactions || []).some(r => r.user_id === session.user.id) ? '❤️' : '🤍'} {(p.reactions || []).length}
            </button>
            <span>💬 {p.comments?.[0]?.count || 0}</span>
            {p.user_id !== session.user.id && (
              <button className="inline-flex items-center gap-1 hover:text-royal" onClick={() => reportPost(p)}>
                <FlagIcon className="h-3.5 w-3.5" /> Signaler
              </button>
            )}
            {(p.user_id === session.user.id || isAdmin) && (
              <button className="ml-auto text-red-600 hover:underline" onClick={() => remove(p)}>
                Supprimer
              </button>
            )}
          </div>
        </article>
      ))}

      {hasMore && (
        <div className="text-center">
          <button
            onClick={() => load(posts.length + FEED_PAGE_SIZE)}
            className="rounded-full border border-navy/25 bg-white px-5 py-2 text-xs font-semibold text-navy hover:bg-sky dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            Charger plus de publications
          </button>
        </div>
      )}

      {posts.length === 0 && (
        <p className="text-center text-sm text-slate-500">Aucune publication communautaire pour le moment.</p>
      )}
    </div>
  )
}

const CHAT_PAGE_SIZE = 30

function Chat({ initial, onOpenGroups }) {
  const { session, isAdminPrincipal, permissions } = useAuth()
  const [groups, setGroups] = useState([])
  const [g, setG] = useState(initial)
  const [msgs, setMsgs] = useState([])
  const [hasOlder, setHasOlder] = useState(false)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [txt, setTxt] = useState('')
  const [pendingFiles, setPendingFiles] = useState([]) // [{ file, previewUrl, name, size, isImage }]
  const [sending, setSending] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [uploadLabel, setUploadLabel] = useState('')
  const [err, setErr] = useState('')
  const [notice, setNotice] = useState('')
  const [confirmDeleteMsg, setConfirmDeleteMsg] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [openMenuId, setOpenMenuId] = useState(null)

  const fileInputRef = useRef(null)
  const folderInputRef = useRef(null)
  const end = useRef(null)

  const canModerate = isAdminPrincipal || Boolean(permissions?.can_manage_reports)

  useEffect(() => {
    if (initial) setG(initial)
  }, [initial])

  useEffect(() => {
    supabase
      .from('group_members')
      .select('groups(id,name)')
      .eq('user_id', session.user.id)
      .then(({ data }) => {
        const l = (data || []).map(x => x.groups).filter(Boolean)
        setGroups(l)
        setG(prev => prev || l[0] || null)
      })
  }, [session.user.id])

  useEffect(() => {
    return () => {
      for (const item of pendingFiles) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl)
      }
    }
  }, [pendingFiles])

  const groupId = g?.id ?? null

  const loadRecent = useCallback(async () => {
    if (!groupId) return
    setErr('')
    const { data, error } = await runWithProfileCols(cols =>
      supabase
        .from('messages')
        .select(`*, profiles(${cols})`)
        .eq('group_id', groupId)
        .order('created_at', { ascending: false })
        .limit(CHAT_PAGE_SIZE + 1)
    )

    if (error) {
      setErr(error.message)
      return
    }
    const rows = data || []
    setHasOlder(rows.length > CHAT_PAGE_SIZE)
    setMsgs(rows.slice(0, CHAT_PAGE_SIZE).reverse())
  }, [groupId])

  const loadOlder = async () => {
    if (!groupId || !msgs.length || loadingOlder) return
    setLoadingOlder(true)
    const oldest = msgs[0].created_at
    const { data, error } = await runWithProfileCols(cols =>
      supabase
        .from('messages')
        .select(`*, profiles(${cols})`)
        .eq('group_id', groupId)
        .lt('created_at', oldest)
        .order('created_at', { ascending: false })
        .limit(CHAT_PAGE_SIZE + 1)
    )

    if (!error && data) {
      setHasOlder(data.length > CHAT_PAGE_SIZE)
      const olderChunk = data.slice(0, CHAT_PAGE_SIZE).reverse()
      setMsgs(prev => [...olderChunk, ...prev])
    }
    setLoadingOlder(false)
  }

  useEffect(() => {
    loadRecent()
    if (!groupId) return
    const ch = supabase
      .channel('msg-' + groupId)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `group_id=eq.${groupId}` },
        async payload => {
          const newMsg = payload.new
          const { data: prof } = await runWithProfileCols(cols =>
            supabase.from('profiles').select(cols).eq('id', newMsg.user_id).maybeSingle()
          )
          setMsgs(prev => (prev.some(m => m.id === newMsg.id) ? prev : [...prev, { ...newMsg, profiles: prof }]))
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'messages', filter: `group_id=eq.${groupId}` },
        payload => {
          if (payload.old?.id) {
            setMsgs(prev => prev.filter(m => m.id !== payload.old.id))
          }
        }
      )
      .subscribe()
    return () => {
      supabase.removeChannel(ch)
    }
  }, [loadRecent, groupId])

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth' })
  }, [msgs.length])

  const handleSelectFiles = e => {
    const selected = Array.from(e.target.files || [])
    e.target.value = ''
    if (!selected.length) return
    setErr('')

    if (selected.length + pendingFiles.length > 10) {
      setErr('Maximum 10 fichiers par envoi (pour un gros dossier, compressez-le en .zip).')
      return
    }

    const validItems = []
    for (const file of selected) {
      const vErr = validateChatFile(file)
      if (vErr) {
        setErr(vErr)
        continue
      }
      const isImage = file.type?.startsWith('image/')
      validItems.push({
        file,
        name: file.webkitRelativePath || file.name,
        size: file.size,
        isImage,
        previewUrl: isImage ? URL.createObjectURL(file) : null
      })
    }

    if (validItems.length > 0) {
      setPendingFiles(prev => [...prev, ...validItems])
    }
  }

  const removePendingFile = idx => {
    setPendingFiles(prev => {
      const target = prev[idx]
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl)
      return prev.filter((_, i) => i !== idx)
    })
  }

  const insertMessageWithFallback = async payload => {
    let res = await runWithProfileCols(cols =>
      supabase.from('messages').insert(payload).select(`*, profiles(${cols})`).single()
    )

    if (res.error && /(attachment_name|attachment_size|attachment_type)/.test(res.error.message || '')) {
      const { attachment_name: _n, attachment_size: _s, ...legacy } = payload
      if (legacy.attachment_type === 'file') legacy.attachment_type = 'pdf'
      if (!legacy.content && payload.attachment_name) {
        legacy.content = `📎 ${payload.attachment_name}`
      }
      res = await runWithProfileCols(cols =>
        supabase.from('messages').insert(legacy).select(`*, profiles(${cols})`).single()
      )
    }
    return res
  }

  const send = async e => {
    e.preventDefault()
    if ((!txt.trim() && pendingFiles.length === 0) || !groupId || sending) return
    setErr('')
    setNotice('')
    setSending(true)

    try {
      const textBody = txt.trim()

      if (pendingFiles.length === 0) {
        const { data, error } = await insertMessageWithFallback({
          group_id: groupId,
          user_id: session.user.id,
          content: textBody
        })
        if (error) throw new Error(error.message)
        setTxt('')
        if (data) setMsgs(prev => (prev.some(m => m.id === data.id) ? prev : [...prev, data]))
      } else {
        for (let i = 0; i < pendingFiles.length; i++) {
          const item = pendingFiles[i]
          setUploadLabel(`Envoi ${i + 1}/${pendingFiles.length} : ${item.name}`)
          setUploadProgress(5)

          const prep = await prepareChatFile(item.file)
          const safeBase = item.name.replace(/[^\w.-]+/g, '_').slice(-60)
          const path = `${session.user.id}/${groupId}/${Date.now()}-${i}-${safeBase}.${prep.ext}`

          await uploadWithProgress({
            bucket: 'chat-files',
            path,
            file: prep.uploadBlob,
            contentType: prep.contentType,
            onProgress: setUploadProgress
          })

          const caption = i === 0 && textBody ? textBody : null
          const { data, error } = await insertMessageWithFallback({
            group_id: groupId,
            user_id: session.user.id,
            content: caption,
            attachment_url: path,
            attachment_type: prep.attachmentType,
            attachment_name: item.name,
            attachment_size: prep.size
          })
          if (error) throw new Error(error.message)
          if (data) setMsgs(prev => (prev.some(m => m.id === data.id) ? prev : [...prev, data]))
        }

        for (const item of pendingFiles) {
          if (item.previewUrl) URL.revokeObjectURL(item.previewUrl)
        }
        setPendingFiles([])
        setTxt('')
        setUploadLabel('')
        setUploadProgress(0)
      }
    } catch (error) {
      setErr(`Envoi impossible : ${error.message}`)
      setUploadLabel('')
    } finally {
      setSending(false)
    }
  }

  const executeDeleteMessage = async () => {
    if (!confirmDeleteMsg) return
    const target = confirmDeleteMsg
    const isOwner = target.user_id === session.user.id
    if (!isOwner && !canModerate) {
      setErr('Vous ne pouvez supprimer que vos propres messages.')
      setConfirmDeleteMsg(null)
      return
    }

    setDeleting(true)
    setErr('')
    setNotice('')

    try {
      let delQuery = supabase.from('messages').delete().eq('id', target.id)
      if (!canModerate) delQuery = delQuery.eq('user_id', session.user.id)
      const { error } = await delQuery
      if (error) throw new Error(error.message)

      if (target.attachment_url) {
        const path = extractStoragePath(target.attachment_url, 'chat-files') || target.attachment_url
        if (path) await supabase.storage.from('chat-files').remove([path])
      }

      setMsgs(prev => prev.filter(m => m.id !== target.id))
      setNotice('Message supprimé avec succès.')
      setConfirmDeleteMsg(null)
    } catch (error) {
      setErr(`Suppression impossible : ${error.message}`)
    } finally {
      setDeleting(false)
    }
  }

  if (!groups.length) {
    return (
      <div className={`${card} space-y-3 py-10 text-center`}>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Rejoignez d'abord un groupe scolaire dans « Groupes » pour accéder à l'espace de discussion.
        </p>
        <button onClick={onOpenGroups} className={btn}>
          Explorer tous les groupes
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <select className={`${field} sm:max-w-xs`} value={g?.id || ''} onChange={e => setG(groups.find(x => x.id === e.target.value))}>
          {groups.map(x => (
            <option key={x.id} value={x.id}>{x.name}</option>
          ))}
        </select>
        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          Conservation : 7 jours · Images, fichiers et dossiers acceptés
        </span>
      </div>

      {notice && (
        <div className="rounded-xl border border-green-200 bg-green-50 px-3 py-2 text-xs text-green-800 dark:border-green-900 dark:bg-green-950/40 dark:text-green-200">
          {notice}
        </div>
      )}
      {err && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
          {err}
        </div>
      )}

      <div className="h-[52vh] space-y-2.5 overflow-y-auto rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {hasOlder && (
          <div className="pb-2 text-center">
            <button
              type="button"
              disabled={loadingOlder}
              onClick={loadOlder}
              className="rounded-full border border-slate-200 px-4 py-1 text-xs font-semibold text-navy hover:bg-sky dark:border-slate-700 dark:text-blue-300"
            >
              {loadingOlder ? 'Chargement…' : 'Charger les messages précédents'}
            </button>
          </div>
        )}

        {msgs.length === 0 && (
          <p className="py-10 text-center text-sm text-slate-400">
            Aucun message dans {g?.name}. Lancez la discussion !
          </p>
        )}

        {msgs.map(m => {
          const me = m.user_id === session.user.id
          const canDelete = me || canModerate
          const showText = m.content && !(m.attachment_url && m.content.startsWith('📎 '))
          return (
            <div key={m.id} className={`flex items-end gap-2 ${me ? 'justify-end' : ''}`}>
              {!me && <AvatarSmall profile={m.profiles} />}
              <div className={`relative max-w-[82%] break-words rounded-2xl px-3.5 py-2 text-sm ${me ? 'bg-navy text-white' : 'bg-sky text-slate-800 dark:bg-slate-800 dark:text-slate-100'}`}>
                <div className="flex items-center justify-between gap-3">
                  <span className={`text-[11px] font-bold ${me ? 'text-blue-200' : 'text-royal dark:text-blue-300'}`}>
                    {me ? 'Vous' : displayUser(m.profiles)}
                  </span>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => setOpenMenuId(openMenuId === m.id ? null : m.id)}
                      aria-label="Options du message"
                      className={`rounded px-1 text-xs opacity-75 hover:opacity-100 ${me ? 'text-blue-100' : 'text-slate-500'}`}
                    >
                      •••
                    </button>
                  )}
                </div>

                {showText && <div className="mt-0.5 whitespace-pre-wrap">{m.content}</div>}
                <ChatAttachment msg={m} isMe={me} />

                <div className={`mt-1 text-[10px] ${me ? 'text-right text-blue-200/80' : 'text-slate-400'}`}>
                  {new Date(m.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                </div>

                {openMenuId === m.id && canDelete && (
                  <div className="mt-2 flex justify-end border-t border-black/10 pt-1.5 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenuId(null)
                        setConfirmDeleteMsg(m)
                      }}
                      className="rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-700"
                    >
                      {me ? 'Supprimer mon message' : 'Supprimer (Modération)'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )
        })}
        <div ref={end} />
      </div>

      {/* Fichiers en attente d'envoi */}
      {pendingFiles.length > 0 && (
        <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
          {pendingFiles.map((item, idx) => (
            <div key={`${item.name}-${idx}`} className="flex items-center gap-2 rounded-xl bg-sky px-2.5 py-1.5 text-xs dark:bg-slate-800">
              {item.previewUrl ? (
                <img src={item.previewUrl} alt={item.name} className="h-8 w-8 rounded object-cover" />
              ) : (
                <span>📄</span>
              )}
              <div className="max-w-[160px]">
                <div className="truncate font-semibold text-navy dark:text-white">{item.name}</div>
                <div className="text-[10px] text-slate-500">{formatBytes(item.size)}</div>
              </div>
              <button type="button" onClick={() => removePendingFile(idx)} className="ml-1 font-bold text-red-600">
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      {uploadLabel && (
        <div className="rounded-xl bg-white p-2.5 shadow-sm dark:bg-slate-900">
          <div className="flex justify-between text-xs font-semibold text-navy dark:text-blue-200">
            <span className="truncate">{uploadLabel}</span>
            <span>{uploadProgress}%</span>
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
            <div className="h-full bg-navy transition-all duration-200" style={{ width: `${uploadProgress}%` }} />
          </div>
        </div>
      )}

      <form onSubmit={send} className="flex flex-wrap items-center gap-2">
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.rar,.7z"
          onChange={handleSelectFiles}
          className="hidden"
        />
        <input
          ref={folderInputRef}
          type="file"
          multiple
          webkitdirectory=""
          directory=""
          onChange={handleSelectFiles}
          className="hidden"
        />

        <button
          type="button"
          disabled={sending}
          onClick={() => fileInputRef.current?.click()}
          title="Envoyer une image ou un fichier"
          className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-navy hover:bg-sky dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        >
          📎 Image / Fichier
        </button>
        <button
          type="button"
          disabled={sending}
          onClick={() => folderInputRef.current?.click()}
          title="Envoyer les fichiers d'un dossier"
          className="hidden rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-navy hover:bg-sky dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:inline-flex"
        >
          📁 Dossier
        </button>
        <input
          className={`${field} flex-1 min-w-[160px]`}
          placeholder="Écrivez un message…"
          value={txt}
          onChange={e => setTxt(e.target.value)}
        />
        <button disabled={sending} className={btn}>
          {sending ? 'Envoi…' : 'Envoyer'}
        </button>
      </form>

      {/* Fenêtre de confirmation de suppression */}
      {confirmDeleteMsg && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <h3 className="text-lg font-bold text-navy dark:text-white">Confirmer la suppression</h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Voulez-vous vraiment supprimer ce message ? Cette action supprimera également sa pièce jointe associée.
            </p>
            <div className="mt-3 rounded-xl bg-slate-50 p-3 text-xs italic text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              « {(confirmDeleteMsg.content || deriveFileName(confirmDeleteMsg)).slice(0, 120)} »
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDeleteMsg(null)}
                className="rounded-full border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={executeDeleteMessage}
                className="rounded-full bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {deleting ? 'Suppression…' : 'Supprimer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
