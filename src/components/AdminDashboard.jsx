import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth'
import {
  ADMIN_ROLE_LABELS,
  ANNOUNCEMENT_CATEGORIES,
  PRIORITY_META,
  formatDateTime
} from '../lib/constants'
import {
  compressNewsImage,
  extractStoragePath,
  formatBytes,
  uploadWithProgress,
  validateNewsImage,
  validateNewsVideo
} from '../lib/media'
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  CheckBadgeIcon,
  FlagIcon,
  NewspaperIcon,
  PinIcon,
  ShieldIcon,
  UsersIcon
} from './Icons'

const card = 'rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900'
const field = 'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-royal focus:ring-2 focus:ring-royal/15 dark:border-slate-700 dark:bg-slate-800'
const btnPrimary = 'inline-flex items-center justify-center rounded-full bg-navy px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-royal disabled:opacity-50'
const btnSecondary = 'inline-flex items-center justify-center rounded-full border border-navy/25 bg-white px-5 py-2.5 text-sm font-semibold text-navy transition hover:bg-sky dark:border-slate-700 dark:bg-slate-800 dark:text-white'

export default function AdminDashboard() {
  const { session, adminRole, permissions, isAdminPrincipal, reload } = useAuth()
  const [subTab, setSubTab] = useState('overview')

  // Statistiques globales
  const [stats, setStats] = useState({
    users: 0,
    publishedNews: 0,
    draftNews: 0,
    importantNews: 0,
    groups: 0,
    openReports: 0
  })

  // Gestion des ressources HTIB (données réelles Supabase)
  const [resourceStats, setResourceStats] = useState(null)
  const [resourceErr, setResourceErr] = useState('')
  const [cleaningNow, setCleaningNow] = useState(false)

  // Publications multimédia
  const [announcements, setAnnouncements] = useState([])
  const [filterStatus, setFilterStatus] = useState('all')
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState({
    title: '',
    summary: '',
    content: '',
    category: ANNOUNCEMENT_CATEGORIES[0],
    priority: 'normale',
    image_url: '',
    media_urls: [],
    video_url: '',
    media_paths: [],
    is_official: true,
    is_pinned: false
  })
  const [uploadProgress, setUploadProgress] = useState(0)
  const [uploadLabel, setUploadLabel] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  // Signalements
  const [reports, setReports] = useState([])

  // Groupes & Spécialités
  const [groups, setGroups] = useState([])
  const [editingGroup, setEditingGroup] = useState(null)

  // Utilisateurs, Comptes & Droits
  const [adminUsers, setAdminUsers] = useState([])
  const [allProfiles, setAllProfiles] = useState([])
  const [userSearch, setUserSearch] = useState('')
  const [rolePerms, setRolePerms] = useState([])
  const [assignEmail, setAssignEmail] = useState('')
  const [assignRole, setAssignRole] = useState('admin_surveillant')

  const allowedCategories = useMemo(() => {
    if (isAdminPrincipal) return ANNOUNCEMENT_CATEGORIES
    if (permissions?.allowed_categories?.length) return permissions.allowed_categories
    return ANNOUNCEMENT_CATEGORIES
  }, [isAdminPrincipal, permissions])

  const canPublish = isAdminPrincipal || permissions?.can_publish !== false
  const canPin = isAdminPrincipal || Boolean(permissions?.can_pin)
  const canMarkOfficial = isAdminPrincipal || permissions?.can_mark_official !== false
  const canMarkUrgent = isAdminPrincipal || Boolean(permissions?.can_mark_urgent)
  const canManageGroups = isAdminPrincipal || Boolean(permissions?.can_manage_groups)
  const canManageReports = isAdminPrincipal || Boolean(permissions?.can_manage_reports)
  const canManageUsers = isAdminPrincipal || Boolean(permissions?.can_manage_users)

  useEffect(() => {
    if (allowedCategories.length && !allowedCategories.includes(form.category)) {
      setForm(f => ({ ...f, category: allowedCategories[0] }))
    }
  }, [allowedCategories, form.category])

  const loadOverviewAndNews = useCallback(async () => {
    const [annRes, usrCountRes, grpCountRes, repCountRes] = await Promise.all([
      supabase.from('announcements').select('*').order('is_pinned', { ascending: false }).order('created_at', { ascending: false }),
      supabase.from('profiles').select('id', { count: 'exact', head: true }),
      supabase.from('groups').select('id', { count: 'exact', head: true }),
      canManageReports
        ? supabase.from('reports').select('id', { count: 'exact', head: true }).eq('status', 'open')
        : Promise.resolve({ count: 0 })
    ])

    const list = annRes.data || []
    setAnnouncements(list)
    setStats({
      users: usrCountRes.count || 0,
      publishedNews: list.filter(a => a.published).length,
      draftNews: list.filter(a => !a.published).length,
      importantNews: list.filter(a => a.priority === 'importante' || a.priority === 'urgente').length,
      groups: grpCountRes.count || 0,
      openReports: repCountRes.count || 0
    })
  }, [canManageReports])

  const loadResourceStats = useCallback(async () => {
    setResourceErr('')
    const { data, error } = await supabase.rpc('get_htib_resource_stats')
    if (error) {
      setResourceErr('Exécutez la migration 003_profiles_media_retention.sql pour activer le suivi temps réel des ressources.')
    } else {
      setResourceStats(data)
    }
  }, [])

  const loadReports = useCallback(async () => {
    if (!canManageReports) return
    const { data } = await supabase
      .from('reports')
      .select('*, profiles:reporter_id(first_name,last_name,email)')
      .order('created_at', { ascending: false })
    setReports(data || [])
  }, [canManageReports])

  const loadGroups = useCallback(async () => {
    if (!canManageGroups) return
    const { data } = await supabase.from('groups').select('*').order('department').order('name')
    setGroups(data || [])
  }, [canManageGroups])

  const loadUsersAndRoles = useCallback(async () => {
    if (!isAdminPrincipal && !canManageUsers) return
    const tasks = [
      supabase.from('profiles').select('id,first_name,last_name,username,email,role,created_at').order('created_at', { ascending: false }).limit(200)
    ]
    if (isAdminPrincipal) {
      tasks.push(
        supabase.from('admin_roles').select('*, profiles(first_name,last_name,email)').order('created_at'),
        supabase.from('role_permissions').select('*').order('role')
      )
    }
    const [pr, ar, rp] = await Promise.all(tasks)
    setAllProfiles(pr.data || [])
    if (ar) setAdminUsers(ar.data || [])
    if (rp) setRolePerms(rp.data || [])
  }, [isAdminPrincipal, canManageUsers])

  useEffect(() => {
    loadOverviewAndNews()
    loadResourceStats()
    loadReports()
    loadGroups()
    loadUsersAndRoles()
  }, [loadOverviewAndNews, loadResourceStats, loadReports, loadGroups, loadUsersAndRoles])

  const resetForm = () => {
    setEditingId(null)
    setForm({
      title: '',
      summary: '',
      content: '',
      category: allowedCategories[0] || ANNOUNCEMENT_CATEGORIES[0],
      priority: 'normale',
      image_url: '',
      media_urls: [],
      video_url: '',
      media_paths: [],
      is_official: canMarkOfficial,
      is_pinned: false
    })
    setUploadProgress(0)
    setUploadLabel('')
  }

  const handleCoverUpload = async e => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setErr('')
    const vErr = validateNewsImage(file)
    if (vErr) {
      setErr(vErr)
      return
    }
    try {
      setUploadLabel('Compression et envoi de la couverture…')
      setUploadProgress(5)
      const compressed = await compressNewsImage(file)
      const path = `${session.user.id}/cover-${Date.now()}.${compressed.ext}`
      const { publicUrl } = await uploadWithProgress({
        bucket: 'news-media',
        path,
        file: compressed.blob,
        contentType: compressed.contentType,
        onProgress: setUploadProgress
      })
      setForm(f => ({
        ...f,
        image_url: publicUrl,
        media_paths: [...new Set([...(f.media_paths || []), path])]
      }))
      setUploadLabel('')
    } catch (error) {
      setErr(`Téléversement couverture impossible : ${error.message}`)
      setUploadLabel('')
    }
  }

  const handleGalleryUpload = async e => {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (!files.length) return
    setErr('')
    for (const file of files) {
      const vErr = validateNewsImage(file)
      if (vErr) {
        setErr(`${file.name} : ${vErr}`)
        return
      }
    }

    try {
      const addedUrls = []
      const addedPaths = []
      for (let i = 0; i < files.length; i++) {
        setUploadLabel(`Envoi photo ${i + 1}/${files.length}…`)
        setUploadProgress(5)
        const compressed = await compressNewsImage(files[i])
        const path = `${session.user.id}/img-${Date.now()}-${i}.${compressed.ext}`
        const { publicUrl } = await uploadWithProgress({
          bucket: 'news-media',
          path,
          file: compressed.blob,
          contentType: compressed.contentType,
          onProgress: setUploadProgress
        })
        addedUrls.push(publicUrl)
        addedPaths.push(path)
      }
      setForm(f => ({
        ...f,
        media_urls: [...(f.media_urls || []), ...addedUrls],
        media_paths: [...new Set([...(f.media_paths || []), ...addedPaths])]
      }))
      setUploadLabel('')
    } catch (error) {
      setErr(`Envoi galerie impossible : ${error.message}`)
      setUploadLabel('')
    }
  }

  const handleVideoUpload = async e => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setErr('')
    const vErr = validateNewsVideo(file)
    if (vErr) {
      setErr(vErr)
      return
    }

    try {
      setUploadLabel('Envoi de la vidéo…')
      setUploadProgress(2)
      const ext = file.type === 'video/webm' ? 'webm' : 'mp4'
      const path = `${session.user.id}/video-${Date.now()}.${ext}`
      const { publicUrl } = await uploadWithProgress({
        bucket: 'news-media',
        path,
        file,
        contentType: file.type,
        onProgress: setUploadProgress
      })
      setForm(f => ({
        ...f,
        video_url: publicUrl,
        media_paths: [...new Set([...(f.media_paths || []), path])]
      }))
      setUploadLabel('')
    } catch (error) {
      setErr(`Envoi vidéo impossible : ${error.message}`)
      setUploadLabel('')
    }
  }

  const removeMediaItem = async (urlToRemove, kind) => {
    const path = extractStoragePath(urlToRemove, 'news-media')
    if (path) {
      await supabase.storage.from('news-media').remove([path])
    }
    setForm(f => ({
      ...f,
      ...(kind === 'cover' ? { image_url: '' } : {}),
      ...(kind === 'video' ? { video_url: '' } : {}),
      ...(kind === 'gallery' ? { media_urls: f.media_urls.filter(u => u !== urlToRemove) } : {}),
      media_paths: (f.media_paths || []).filter(p => p !== path)
    }))
  }

  const saveAnnouncement = async publishNow => {
    setErr('')
    setMsg('')
    if (!form.title.trim() || !form.content.trim()) {
      setErr('Veuillez renseigner un titre et un contenu complet.')
      return
    }
    setBusy(true)
    const payload = {
      title: form.title.trim(),
      summary: form.summary.trim() || null,
      content: form.content.trim(),
      category: form.category,
      priority: canMarkUrgent || form.priority !== 'urgente' ? form.priority : 'importante',
      image_url: form.image_url.trim() || null,
      media_urls: form.media_urls || [],
      video_url: form.video_url.trim() || null,
      media_paths: form.media_paths || [],
      is_official: canMarkOfficial ? form.is_official : false,
      is_pinned: canPin ? form.is_pinned : false,
      published: publishNow
    }

    const sendWrite = async body => {
      if (editingId) return supabase.from('announcements').update(body).eq('id', editingId)
      return supabase.from('announcements').insert({
        ...body,
        author_id: session.user.id,
        created_by: session.user.id
      })
    }

    let res = await sendWrite(payload)
    // Fallback si certaines colonnes de migration 003 ne sont pas encore créées sur Supabase
    if (res.error && /(summary|media_urls|video_url|media_paths)/.test(res.error.message || '')) {
      const { summary: _s, media_urls: _m, video_url: _v, media_paths: _mp, ...minimal } = payload
      res = await sendWrite(minimal)
    }

    if (res.error) {
      setErr(`Erreur lors de l'enregistrement : ${res.error.message}`)
    } else {
      setMsg(
        editingId
          ? 'Actualité mise à jour avec succès.'
          : publishNow
            ? 'Actualité publiée et visible sur la page publique.'
            : 'Brouillon enregistré (non visible aux visiteurs).'
      )
      resetForm()
      await loadOverviewAndNews()
      await loadResourceStats()
    }
    setBusy(false)
  }

  const startEdit = item => {
    setEditingId(item.id)
    setForm({
      title: item.title || '',
      summary: item.summary || '',
      content: item.content || '',
      category: item.category || allowedCategories[0],
      priority: item.priority || 'normale',
      image_url: item.image_url || '',
      media_urls: Array.isArray(item.media_urls) ? item.media_urls : [],
      video_url: item.video_url || '',
      media_paths: Array.isArray(item.media_paths) ? item.media_paths : [],
      is_official: Boolean(item.is_official),
      is_pinned: Boolean(item.is_pinned)
    })
    setSubTab('publications')
    setMsg('')
    setErr('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const togglePublish = async item => {
    const { error } = await supabase.from('announcements').update({ published: !item.published }).eq('id', item.id)
    if (error) setErr(error.message)
    else loadOverviewAndNews()
  }

  const togglePin = async item => {
    const { error } = await supabase.from('announcements').update({ is_pinned: !item.is_pinned }).eq('id', item.id)
    if (error) setErr(error.message)
    else loadOverviewAndNews()
  }

  const deleteAnnouncement = async item => {
    if (!window.confirm('Supprimer définitivement cette publication et ses médias associés ?')) return
    const paths = new Set(item.media_paths || [])
    const cPath = extractStoragePath(item.image_url, 'news-media')
    const vPath = extractStoragePath(item.video_url, 'news-media')
    if (cPath) paths.add(cPath)
    if (vPath) paths.add(vPath)
    for (const u of item.media_urls || []) {
      const p = extractStoragePath(u, 'news-media')
      if (p) paths.add(p)
    }

    const { error } = await supabase.from('announcements').delete().eq('id', item.id)
    if (error) {
      setErr(error.message)
      return
    }
    if (paths.size > 0) {
      await supabase.storage.from('news-media').remove(Array.from(paths))
    }
    if (editingId === item.id) resetForm()
    await loadOverviewAndNews()
    await loadResourceStats()
  }

  const runManualCleanup = async () => {
    if (!isAdminPrincipal) return
    if (!window.confirm('Supprimer maintenant tous les messages de groupe datant de plus de 7 jours et leurs pièces jointes associées ?')) return
    setCleaningNow(true)
    setErr('')
    setMsg('')
    try {
      let handled = false
      try {
        const res = await fetch('/api/cleanup-messages', {
          method: 'POST',
          headers: { Authorization: `Bearer ${session.access_token}` }
        })
        const data = await res.json().catch(() => ({}))
        if (res.ok && data.ok) {
          handled = true
          setMsg(
            `Nettoyage exécuté : ${data.deleted_messages} message(s) supprimé(s) et ${data.removed_files} fichier(s) Storage nettoyé(s).`
          )
        }
      } catch {
        // Fallback RPC direct si API serveur indisponible
      }

      if (!handled) {
        const { data, error } = await supabase.rpc('cleanup_old_group_messages', { retention_days: 7 })
        if (error) throw new Error(error.message)
        setMsg(
          `Nettoyage SQL exécuté : ${data?.deleted_messages || 0} message(s) > 7 jours supprimé(s). (${(data?.orphaned_attachments || []).length} fichier(s) chat-files journalisé(s) pour suppression serveur.)`
        )
      }
      await loadResourceStats()
    } catch (error) {
      setErr(`Erreur lors du nettoyage : ${error.message}`)
    } finally {
      setCleaningNow(false)
    }
  }

  const resolveReport = async id => {
    const { error } = await supabase
      .from('reports')
      .update({ status: 'resolved', handled_by: session.user.id, updated_at: new Date().toISOString() })
      .eq('id', id)
    if (error) setErr(error.message)
    else {
      loadReports()
      loadOverviewAndNews()
    }
  }

  const saveGroupSpecialty = async e => {
    e.preventDefault()
    if (!editingGroup) return
    const { error } = await supabase
      .from('groups')
      .update({
        name: editingGroup.name,
        level: editingGroup.level,
        series: editingGroup.series,
        department: editingGroup.department,
        description: editingGroup.description
      })
      .eq('id', editingGroup.id)
    if (error) setErr(error.message)
    else {
      setMsg(`Groupe « ${editingGroup.name} » mis à jour.`)
      setEditingGroup(null)
      loadGroups()
    }
  }

  const handleAssignRole = async e => {
    e.preventDefault()
    setErr('')
    setMsg('')
    const { error } = await supabase.rpc('assign_admin_role', {
      target_email: assignEmail.trim(),
      target_role: assignRole
    })
    if (error) setErr(error.message)
    else {
      setMsg(`Rôle ${ADMIN_ROLE_LABELS[assignRole]} attribué à ${assignEmail.trim()}.`)
      setAssignEmail('')
      await loadUsersAndRoles()
    }
  }

  const handleRevokeRole = async userId => {
    setErr('')
    const { error } = await supabase.rpc('remove_admin_role', { target_user_id: userId })
    if (error) setErr(error.message)
    else {
      setMsg('Rôle administrateur retiré.')
      await loadUsersAndRoles()
    }
  }

  const updatePermissionField = (roleName, key, value) => {
    setRolePerms(prev => prev.map(rp => (rp.role === roleName ? { ...rp, [key]: value } : rp)))
  }

  const toggleCategoryForRole = (roleName, cat) => {
    setRolePerms(prev =>
      prev.map(rp => {
        if (rp.role !== roleName) return rp
        const curr = rp.allowed_categories || []
        const next = curr.includes(cat) ? curr.filter(c => c !== cat) : [...curr, cat]
        return { ...rp, allowed_categories: next }
      })
    )
  }

  const savePermissions = async rp => {
    setErr('')
    setMsg('')
    const { error } = await supabase
      .from('role_permissions')
      .update({
        allowed_categories: rp.allowed_categories,
        can_publish: rp.can_publish,
        can_pin: rp.can_pin,
        can_mark_official: rp.can_mark_official,
        can_mark_urgent: rp.can_mark_urgent,
        can_manage_groups: rp.can_manage_groups,
        can_manage_reports: rp.can_manage_reports,
        updated_at: new Date().toISOString()
      })
      .eq('role', rp.role)
    if (error) setErr(error.message)
    else {
      setMsg(`Permissions mises à jour pour ${rp.label}.`)
      await reload()
    }
  }

  const filteredAnnouncements = announcements.filter(a => {
    if (filterStatus === 'published') return a.published
    if (filterStatus === 'drafts') return !a.published
    if (filterStatus === 'important') return a.priority === 'importante' || a.priority === 'urgente' || a.is_pinned
    return true
  })

  const filteredUsers = allProfiles.filter(u => {
    const q = userSearch.trim().toLowerCase()
    if (!q) return true
    return `${u.first_name || ''} ${u.last_name || ''} ${u.username || ''} ${u.email || ''}`.toLowerCase().includes(q)
  })

  const navTabs = [
    ['overview', 'Vue générale'],
    ['publications', 'Actualités & Médias'],
    ['resources', 'Ressources HTIB'],
    ...(canManageReports ? [['reports', `Signalements (${stats.openReports})`]] : []),
    ...(canManageGroups ? [['groups', 'Groupes']] : []),
    ...(isAdminPrincipal || canManageUsers ? [['users', 'Utilisateurs']] : []),
    ...(isAdminPrincipal ? [['roles', 'Rôles & Permissions']] : [])
  ]

  return (
    <div className="space-y-5">
      <div className="rounded-3xl bg-gradient-to-r from-navy to-royal p-6 text-white shadow-md">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
              <ShieldIcon className="h-3.5 w-3.5" />
              {adminRole?.title || ADMIN_ROLE_LABELS[adminRole?.role] || 'Administration'}
            </span>
            <h1 className="mt-2.5 text-2xl font-extrabold">Tableau de bord Administrateur</h1>
            <p className="mt-1 text-sm text-blue-100">
              {permissions?.description || 'Gérez les actualités multimédia, les groupes, les ressources et votre périmètre HTIB.'}
            </p>
          </div>
          <Link
            to="/actualites"
            className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-4 py-2 text-xs font-semibold text-white hover:bg-white/25"
          >
            Voir la page Actualités <ArrowRightIcon className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          {navTabs.map(([k, lbl]) => (
            <button
              key={k}
              onClick={() => setSubTab(k)}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                subTab === k ? 'bg-white text-navy shadow-sm' : 'bg-white/15 text-white hover:bg-white/25'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {msg && (
        <div className="rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800 dark:border-green-900 dark:bg-green-950/40 dark:text-green-200">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
          {err}
        </div>
      )}

      {/* VUE GÉNÉRALE */}
      {subTab === 'overview' && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className={card}>
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Utilisateurs inscrits</span>
                <UsersIcon className="h-4 w-4 text-royal" />
              </div>
              <div className="mt-2 text-3xl font-extrabold text-navy dark:text-white">{stats.users}</div>
            </div>
            <div className={card}>
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Actualités publiées</span>
                <NewspaperIcon className="h-4 w-4 text-royal" />
              </div>
              <div className="mt-2 text-3xl font-extrabold text-navy dark:text-white">{stats.publishedNews}</div>
              <div className="mt-1 text-xs text-slate-400">{stats.draftNews} brouillon(s)</div>
            </div>
            <div className={card}>
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Annonces importantes</span>
                <AlertTriangleIcon className="h-4 w-4 text-brand" />
              </div>
              <div className="mt-2 text-3xl font-extrabold text-navy dark:text-white">{stats.importantNews}</div>
            </div>
            <div className={card}>
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Groupes scolaires</span>
                <FlagIcon className="h-4 w-4 text-royal" />
              </div>
              <div className="mt-2 text-3xl font-extrabold text-navy dark:text-white">{stats.groups}</div>
              {canManageReports && (
                <div className="mt-1 text-xs text-slate-400">{stats.openReports} signalement(s) ouvert(s)</div>
              )}
            </div>
          </div>

          <div className={card}>
            <h2 className="text-base font-bold text-navy dark:text-white">Actions rapides</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {canPublish && (
                <button
                  onClick={() => {
                    resetForm()
                    setSubTab('publications')
                  }}
                  className={btnPrimary}
                >
                  + Rédiger une actualité multimédia
                </button>
              )}
              <button onClick={() => setSubTab('resources')} className={btnSecondary}>
                Gestion des ressources HTIB
              </button>
              {canManageReports && (
                <button onClick={() => setSubTab('reports')} className={btnSecondary}>
                  Signalements ({stats.openReports})
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* GESTION DES RESSOURCES HTIB (DONNÉES RÉELLES SUPABASE) */}
      {subTab === 'resources' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-extrabold text-navy dark:text-white">
                Gestion des ressources HTIB (Administration)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Indicateurs mesurés en direct depuis PostgreSQL et Supabase Storage.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={loadResourceStats} className={btnSecondary}>
                Actualiser
              </button>
              {isAdminPrincipal && (
                <button disabled={cleaningNow} onClick={runManualCleanup} className={btnPrimary}>
                  {cleaningNow ? 'Nettoyage…' : 'Exécuter le nettoyage (> 7 j)'}
                </button>
              )}
            </div>
          </div>

          {resourceErr && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              {resourceErr}
            </div>
          )}

          {resourceStats && (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className={card}>
                  <div className="text-xs font-bold uppercase tracking-wider text-royal dark:text-blue-400">
                    Base de données
                  </div>
                  <div className="mt-2 text-2xl font-extrabold text-navy dark:text-white">
                    {formatBytes(resourceStats.db_bytes)}
                  </div>
                  <div className="mt-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Suivi · Consommation et capacité
                  </div>
                  <div className="mt-2 text-[11px] text-slate-500">
                    {resourceStats.users_count} profil(s) · {resourceStats.news_count} actualité(s) · {resourceStats.groups_count} groupe(s)
                  </div>
                </div>

                <div className={card}>
                  <div className="text-xs font-bold uppercase tracking-wider text-royal dark:text-blue-400">
                    Stockage
                  </div>
                  <div className="mt-2 text-2xl font-extrabold text-navy dark:text-white">
                    {formatBytes(resourceStats.storage_bytes)}
                  </div>
                  <div className="mt-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Suivi · Photos et vidéos
                  </div>
                  <div className="mt-2 text-[11px] text-slate-500">
                    {resourceStats.storage_files} fichier(s) dans Storage
                  </div>
                </div>

                <div className={card}>
                  <div className="text-xs font-bold uppercase tracking-wider text-royal dark:text-blue-400">
                    Messages
                  </div>
                  <div className="mt-2 text-2xl font-extrabold text-navy dark:text-white">
                    7 jours
                  </div>
                  <div className="mt-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Durée de conservation
                  </div>
                  <div className="mt-2 text-[11px] text-slate-500">
                    {resourceStats.messages_total} actif(s) · {resourceStats.messages_expired} &gt; 7 jours
                  </div>
                </div>

                <div className={card}>
                  <div className="text-xs font-bold uppercase tracking-wider text-royal dark:text-blue-400">
                    Nettoyage
                  </div>
                  <div className="mt-2 text-2xl font-extrabold text-navy dark:text-white">
                    Hebdomadaire
                  </div>
                  <div className="mt-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Exécution automatique
                  </div>
                  <div className="mt-2 text-[11px] text-slate-500">
                    {resourceStats.cron_scheduled
                      ? 'pg_cron actif (dimanche 03:00 UTC)'
                      : resourceStats.cron_available
                        ? 'pg_cron disponible (non planifié)'
                        : 'pg_cron indisponible : utiliser /api/cleanup-messages ou Edge Function'}
                  </div>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className={card}>
                  <h3 className="text-sm font-bold text-navy dark:text-white">Répartition par bucket Storage</h3>
                  <div className="mt-3 space-y-2 text-xs">
                    {(resourceStats.buckets || []).map(b => (
                      <div key={b.bucket} className="flex items-center justify-between rounded-xl bg-sky/50 px-3 py-2 dark:bg-slate-800">
                        <div>
                          <b className="text-navy dark:text-white">{b.bucket}</b>
                          <span className="ml-2 text-slate-500">({b.is_public ? 'public' : 'privé'})</span>
                        </div>
                        <span className="font-semibold text-navy dark:text-blue-200">
                          {b.file_count} fichier(s) · {formatBytes(b.total_bytes)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className={card}>
                  <h3 className="text-sm font-bold text-navy dark:text-white">Historique des nettoyages</h3>
                  <div className="mt-3 max-h-60 space-y-2 overflow-y-auto text-xs">
                    {(!resourceStats.cleanup_logs || resourceStats.cleanup_logs.length === 0) && (
                      <p className="text-slate-500">Aucun nettoyage exécuté pour le moment.</p>
                    )}
                    {(resourceStats.cleanup_logs || []).map(log => (
                      <div key={log.id} className="rounded-xl border border-slate-100 p-2.5 dark:border-slate-800">
                        <div className="flex items-center justify-between font-semibold">
                          <span>{log.deleted_messages} message(s) supprimé(s)</span>
                          <span className="text-slate-400">{formatDateTime(log.executed_at)}</span>
                        </div>
                        <div className="mt-1 text-slate-500">{log.details}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ACTUALITÉS MULTIMÉDIA */}
      {subTab === 'publications' && (
        <div className="space-y-5">
          {canPublish ? (
            <div className={card}>
              <h2 className="text-lg font-bold text-navy dark:text-white">
                {editingId ? 'Modifier la publication' : 'Créer une actualité multimédia'}
              </h2>
              <div className="mt-4 space-y-3">
                <input
                  className={field}
                  placeholder="Titre de l'actualité"
                  value={form.title}
                  onChange={e => setForm({ ...form, title: e.target.value })}
                />
                <input
                  className={field}
                  placeholder="Description / résumé court (affiché sur la page d'accueil et la liste)"
                  value={form.summary}
                  onChange={e => setForm({ ...form, summary: e.target.value })}
                />
                <textarea
                  className={field}
                  rows={5}
                  placeholder="Contenu complet de l'article…"
                  value={form.content}
                  onChange={e => setForm({ ...form, content: e.target.value })}
                />

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-500">Catégorie</label>
                    <select className={field} value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}>
                      {allowedCategories.map(c => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-500">Priorité</label>
                    <select className={field} value={form.priority} onChange={e => setForm({ ...form, priority: e.target.value })}>
                      <option value="normale">Normale</option>
                      <option value="importante">Importante</option>
                      {canMarkUrgent && <option value="urgente">Urgente (bandeau prioritaire)</option>}
                    </select>
                  </div>
                </div>

                {/* Image de couverture */}
                <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
                  <div className="text-xs font-bold uppercase tracking-wide text-navy dark:text-blue-300">
                    Image de couverture (JPG, PNG, WebP · max 5 Mo)
                  </div>
                  <div className="mt-2 grid gap-3 sm:grid-cols-2">
                    <input
                      className={field}
                      placeholder="URL de couverture (facultatif)"
                      value={form.image_url}
                      onChange={e => setForm({ ...form, image_url: e.target.value })}
                    />
                    <input
                      type="file"
                      accept="image/jpeg,image/jpg,image/png,image/webp"
                      onChange={handleCoverUpload}
                      className="block w-full text-xs text-slate-500 file:mr-3 file:rounded-full file:border-0 file:bg-sky file:px-3 file:py-2 file:font-semibold file:text-navy"
                    />
                  </div>
                  {form.image_url && (
                    <div className="mt-3 flex items-center gap-3">
                      <img src={form.image_url} alt="Couverture" className="h-24 w-40 rounded-xl object-cover border border-slate-200" />
                      <button
                        type="button"
                        onClick={() => removeMediaItem(form.image_url, 'cover')}
                        className="rounded-full bg-red-50 px-3 py-1 text-xs font-semibold text-red-600"
                      >
                        Retirer la couverture
                      </button>
                    </div>
                  )}
                </div>

                {/* Galerie d'images multiples */}
                <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wide text-navy dark:text-blue-300">
                      Galerie d'images supplémentaires (max 5 Mo / image)
                    </span>
                    <input
                      type="file"
                      multiple
                      accept="image/jpeg,image/jpg,image/png,image/webp"
                      onChange={handleGalleryUpload}
                      className="text-xs text-slate-500 file:mr-3 file:rounded-full file:border-0 file:bg-sky file:px-3 file:py-1.5 file:font-semibold file:text-navy"
                    />
                  </div>
                  {form.media_urls.length > 0 && (
                    <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {form.media_urls.map((u, idx) => (
                        <div key={`${u}-${idx}`} className="relative overflow-hidden rounded-xl border border-slate-200">
                          <img src={u} alt={`Média ${idx + 1}`} className="aspect-square w-full object-cover" />
                          <button
                            type="button"
                            onClick={() => removeMediaItem(u, 'gallery')}
                            className="absolute right-1 top-1 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white"
                          >
                            ✕
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Vidéo MP4 / WebM */}
                <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
                  <div className="text-xs font-bold uppercase tracking-wide text-navy dark:text-blue-300">
                    Vidéo (MP4 ou WebM · max 20 Mo)
                  </div>
                  <div className="mt-2 grid gap-3 sm:grid-cols-2">
                    <input
                      className={field}
                      placeholder="URL vidéo (facultatif)"
                      value={form.video_url}
                      onChange={e => setForm({ ...form, video_url: e.target.value })}
                    />
                    <input
                      type="file"
                      accept="video/mp4,video/webm"
                      onChange={handleVideoUpload}
                      className="block w-full text-xs text-slate-500 file:mr-3 file:rounded-full file:border-0 file:bg-sky file:px-3 file:py-2 file:font-semibold file:text-navy"
                    />
                  </div>
                  {form.video_url && (
                    <div className="mt-3 space-y-2">
                      <video src={form.video_url} controls preload="metadata" className="max-h-56 w-full rounded-xl bg-black" />
                      <button
                        type="button"
                        onClick={() => removeMediaItem(form.video_url, 'video')}
                        className="rounded-full bg-red-50 px-3 py-1 text-xs font-semibold text-red-600"
                      >
                        Retirer la vidéo
                      </button>
                    </div>
                  )}
                </div>

                {uploadLabel && (
                  <div className="rounded-xl bg-sky p-3 dark:bg-slate-800">
                    <div className="flex justify-between text-xs font-semibold text-navy dark:text-blue-200">
                      <span>{uploadLabel}</span>
                      <span>{uploadProgress}%</span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                      <div className="h-full bg-navy transition-all duration-200" style={{ width: `${uploadProgress}%` }} />
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-5 pt-1 text-sm">
                  {canMarkOfficial && (
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={form.is_official} onChange={e => setForm({ ...form, is_official: e.target.checked })} />
                      Badge « Information officielle »
                    </label>
                  )}
                  {canPin && (
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={form.is_pinned} onChange={e => setForm({ ...form, is_pinned: e.target.checked })} />
                      Épingler en haut des actualités
                    </label>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 pt-2">
                  <button disabled={busy || Boolean(uploadLabel)} onClick={() => saveAnnouncement(true)} className={btnPrimary}>
                    {editingId ? 'Mettre à jour et publier' : 'Publier immédiatement'}
                  </button>
                  <button disabled={busy || Boolean(uploadLabel)} onClick={() => saveAnnouncement(false)} className={btnSecondary}>
                    Enregistrer comme brouillon
                  </button>
                  {editingId && (
                    <button onClick={resetForm} className="rounded-full px-4 py-2 text-sm text-slate-500 hover:underline">
                      Annuler
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className={card}>
              <p className="text-sm text-slate-500">La permission de publication est actuellement désactivée pour votre rôle.</p>
            </div>
          )}

          {/* Liste des publications */}
          <div className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-navy dark:text-white">
                Publications existantes ({filteredAnnouncements.length})
              </h2>
              <div className="flex flex-wrap gap-1.5 text-xs">
                {[
                  ['all', 'Toutes'],
                  ['published', 'Publiées'],
                  ['drafts', 'Brouillons'],
                  ['important', 'Importantes / Épinglées']
                ].map(([k, lbl]) => (
                  <button
                    key={k}
                    onClick={() => setFilterStatus(k)}
                    className={`rounded-full px-3 py-1 font-semibold ${
                      filterStatus === k ? 'bg-navy text-white' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 space-y-3">
              {filteredAnnouncements.length === 0 && (
                <p className="text-sm text-slate-500">Aucune publication dans cette vue.</p>
              )}
              {filteredAnnouncements.map(a => {
                const canEditThis = isAdminPrincipal || a.author_id === session.user.id
                const prio = PRIORITY_META[a.priority] || PRIORITY_META.normale
                return (
                  <div key={a.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className={`rounded-full px-2.5 py-0.5 font-semibold ${a.published ? 'bg-green-100 text-green-800' : 'bg-slate-200 text-slate-700'}`}>
                        {a.published ? 'Publiée' : 'Brouillon'}
                      </span>
                      <span className={`rounded-full px-2.5 py-0.5 font-semibold ${prio.badge}`}>{prio.label}</span>
                      {a.is_pinned && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-navy px-2.5 py-0.5 text-white">
                          <PinIcon className="h-3 w-3" /> Épinglée
                        </span>
                      )}
                      {a.is_official && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky px-2.5 py-0.5 text-royal">
                          <CheckBadgeIcon className="h-3.5 w-3.5" /> Officielle
                        </span>
                      )}
                      {a.video_url && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">Vidéo</span>}
                      <span className="text-slate-500">{a.category}</span>
                      <span className="ml-auto text-slate-400">{formatDateTime(a.created_at)}</span>
                    </div>

                    <h3 className="mt-2 font-bold text-navy dark:text-white">{a.title}</h3>
                    {a.summary && <p className="mt-0.5 text-xs font-medium text-royal dark:text-blue-300">{a.summary}</p>}
                    <p className="mt-1 line-clamp-2 text-sm text-slate-600 dark:text-slate-300">{a.content}</p>
                    <div className="mt-2 text-xs text-slate-400">
                      Par : {a.author_role || 'Admin'} {a.author_name ? `(${a.author_name})` : ''}
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2 text-xs">
                      {a.published && (
                        <Link to={`/actualites/${a.id}`} className="rounded-full border border-slate-200 px-3 py-1 font-semibold text-navy hover:bg-sky dark:border-slate-700 dark:text-blue-300">
                          Voir en ligne
                        </Link>
                      )}
                      {canEditThis && (
                        <>
                          <button onClick={() => startEdit(a)} className="rounded-full bg-sky px-3 py-1 font-semibold text-navy dark:bg-slate-800 dark:text-white">
                            Modifier
                          </button>
                          <button onClick={() => togglePublish(a)} className="rounded-full bg-slate-100 px-3 py-1 font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            {a.published ? 'Passer en brouillon' : 'Publier'}
                          </button>
                          {canPin && (
                            <button onClick={() => togglePin(a)} className="rounded-full bg-slate-100 px-3 py-1 font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                              {a.is_pinned ? 'Désépingler' : 'Épingler'}
                            </button>
                          )}
                          <button onClick={() => deleteAnnouncement(a)} className="ml-auto rounded-full bg-red-50 px-3 py-1 font-semibold text-red-600 dark:bg-red-950/40 dark:text-red-300">
                            Supprimer
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* SIGNALEMENTS */}
      {subTab === 'reports' && canManageReports && (
        <div className={card}>
          <h2 className="text-lg font-bold text-navy dark:text-white">Gestion des signalements</h2>
          <div className="mt-4 space-y-3">
            {reports.length === 0 && <p className="text-sm text-slate-500">Aucun signalement enregistré.</p>}
            {reports.map(r => (
              <div key={r.id} className="rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700">
                <div className="flex items-center justify-between gap-2">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${r.status === 'open' ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
                    {r.status === 'open' ? 'Ouvert' : 'Traité'}
                  </span>
                  <span className="text-xs text-slate-400">{formatDateTime(r.created_at)}</span>
                </div>
                <p className="mt-2 font-medium">{r.reason}</p>
                <div className="mt-1 text-xs text-slate-500">
                  Signalé par : {r.profiles?.first_name} {r.profiles?.last_name} ({r.profiles?.email || 'membre'})
                </div>
                {r.status === 'open' && (
                  <button onClick={() => resolveReport(r.id)} className="mt-2 rounded-full bg-navy px-3 py-1 text-xs font-semibold text-white">
                    Marquer comme traité
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* GROUPES */}
      {subTab === 'groups' && canManageGroups && (
        <div className={card}>
          <h2 className="text-lg font-bold text-navy dark:text-white">Gestion des groupes & spécialités ({groups.length})</h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-300">
            Les 25 groupes de base sont préconfigurés automatiquement. Vous pouvez configurer leurs spécialités et descriptions.
          </p>

          {editingGroup && (
            <form onSubmit={saveGroupSpecialty} className="mt-4 space-y-2 rounded-xl border border-royal/30 bg-sky/50 p-4 dark:bg-slate-800">
              <div className="text-sm font-bold">Modifier : {editingGroup.name}</div>
              <div className="grid gap-2 sm:grid-cols-2">
                <input className={field} value={editingGroup.name} onChange={e => setEditingGroup({ ...editingGroup, name: e.target.value })} placeholder="Nom du groupe" />
                <input className={field} value={editingGroup.level || ''} onChange={e => setEditingGroup({ ...editingGroup, level: e.target.value })} placeholder="Niveau" />
                <input className={field} value={editingGroup.series || ''} onChange={e => setEditingGroup({ ...editingGroup, series: e.target.value })} placeholder="Filière / Série / Spécialité" />
                <select className={field} value={editingGroup.department || 'Enseignement supérieur'} onChange={e => setEditingGroup({ ...editingGroup, department: e.target.value })}>
                  <option value="Enseignement secondaire">Enseignement secondaire</option>
                  <option value="Enseignement supérieur">Enseignement supérieur</option>
                </select>
              </div>
              <textarea className={field} rows={2} value={editingGroup.description || ''} onChange={e => setEditingGroup({ ...editingGroup, description: e.target.value })} placeholder="Description" />
              <div className="flex gap-2">
                <button className={btnPrimary}>Enregistrer</button>
                <button type="button" onClick={() => setEditingGroup(null)} className="text-xs text-slate-500">Annuler</button>
              </div>
            </form>
          )}

          <div className="mt-4 max-h-96 space-y-2 overflow-y-auto">
            {groups.map(g => (
              <div key={g.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700">
                <div>
                  <b>{g.name}</b>
                  <div className="text-xs text-slate-500">{g.department} · {g.series || 'Sans série'}</div>
                </div>
                <button onClick={() => setEditingGroup(g)} className="rounded-full bg-sky px-3 py-1 text-xs font-semibold text-navy dark:bg-slate-800 dark:text-white">
                  Configurer
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* UTILISATEURS */}
      {subTab === 'users' && (isAdminPrincipal || canManageUsers) && (
        <div className={card}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-navy dark:text-white">Gestion des utilisateurs ({allProfiles.length})</h2>
            <input
              type="search"
              placeholder="Filtrer par nom, pseudo ou e-mail…"
              value={userSearch}
              onChange={e => setUserSearch(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="mt-4 max-h-96 space-y-2 overflow-y-auto text-xs">
            {filteredUsers.map(u => (
              <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-800/40">
                <div>
                  <b className="text-sm text-navy dark:text-white">
                    {u.first_name} {u.last_name} {u.username ? `(@${u.username})` : ''}
                  </b>
                  <div className="text-slate-500">{u.email || '—'} · inscrit le {new Date(u.created_at).toLocaleDateString('fr-FR')}</div>
                </div>
                <span className="rounded-full bg-sky px-2.5 py-0.5 font-semibold text-navy dark:bg-slate-700 dark:text-blue-200">
                  {u.role}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* RÔLES & PERMISSIONS */}
      {subTab === 'roles' && isAdminPrincipal && (
        <div className="space-y-5">
          <div className={card}>
            <h2 className="text-lg font-bold text-navy dark:text-white">Comptes administrateurs</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-300">
              Attribuez les rôles Surveillant, Censeur, Secrétaire ou Principal (vérifiés côté serveur par RLS).
            </p>

            <form onSubmit={handleAssignRole} className="mt-3 flex flex-wrap gap-2">
              <input
                required
                type="email"
                placeholder="E-mail du compte utilisateur"
                className="min-w-[200px] flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                value={assignEmail}
                onChange={e => setAssignEmail(e.target.value)}
              />
              <select
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                value={assignRole}
                onChange={e => setAssignRole(e.target.value)}
              >
                <option value="admin_principal">Admin Principal</option>
                <option value="admin_surveillant">Admin Surveillant</option>
                <option value="admin_censeur">Admin Censeur</option>
                <option value="admin_secretaire">Admin Secrétaire</option>
              </select>
              <button className={btnPrimary}>Attribuer le rôle</button>
            </form>

            <div className="mt-4 space-y-2">
              {adminUsers.map(a => (
                <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700">
                  <div>
                    <b>{a.title || ADMIN_ROLE_LABELS[a.role]}</b>
                    <div className="text-xs text-slate-500">
                      {a.profiles?.first_name} {a.profiles?.last_name} · {a.profiles?.email}
                    </div>
                  </div>
                  {a.user_id !== session.user.id ? (
                    <button onClick={() => handleRevokeRole(a.user_id)} className="rounded-full bg-red-50 px-3 py-1 text-xs font-semibold text-red-600">
                      Retirer
                    </button>
                  ) : (
                    <span className="rounded-full bg-sky px-3 py-1 text-xs font-semibold text-navy dark:bg-slate-800 dark:text-blue-200">
                      Vous (Principal)
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className={card}>
            <h2 className="text-lg font-bold text-navy dark:text-white">Permissions configurables par rôle</h2>
            <div className="mt-4 space-y-4">
              {rolePerms
                .filter(rp => rp.role !== 'admin_principal')
                .map(rp => (
                  <div key={rp.role} className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-bold text-navy dark:text-white">{rp.label}</h3>
                        <p className="text-xs text-slate-500">{rp.description}</p>
                      </div>
                      <button onClick={() => savePermissions(rp)} className={btnPrimary}>
                        Enregistrer
                      </button>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                      {[
                        ['can_publish', 'Publier actualités'],
                        ['can_pin', 'Épingler en accueil'],
                        ['can_mark_official', 'Badge officiel'],
                        ['can_mark_urgent', 'Marquer urgente'],
                        ['can_manage_groups', 'Gérer les groupes'],
                        ['can_manage_reports', 'Gérer signalements']
                      ].map(([k, lbl]) => (
                        <label key={k} className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={Boolean(rp[k])}
                            onChange={e => updatePermissionField(rp.role, k, e.target.checked)}
                          />
                          {lbl}
                        </label>
                      ))}
                    </div>

                    <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                      <div className="mb-1.5 text-xs font-semibold text-slate-500">Catégories autorisées :</div>
                      <div className="flex flex-wrap gap-2 text-xs">
                        {ANNOUNCEMENT_CATEGORIES.map(cat => {
                          const active = (rp.allowed_categories || []).includes(cat)
                          return (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => toggleCategoryForRole(rp.role, cat)}
                              className={`rounded-full px-3 py-1 font-medium transition ${
                                active ? 'bg-navy text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                              }`}
                            >
                              {cat}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
