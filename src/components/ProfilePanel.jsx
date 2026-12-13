import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth'
import { ADMIN_ROLE_LABELS } from '../lib/constants'
import {
  extractStoragePath,
  processAvatarImage,
  uploadWithProgress,
  validateAvatarFile
} from '../lib/media'

const card = 'rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900'
const field = 'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-royal focus:ring-2 focus:ring-royal/15 dark:border-slate-700 dark:bg-slate-800'
const btnPrimary = 'inline-flex items-center justify-center rounded-full bg-navy px-5 py-2 text-sm font-semibold text-white transition hover:bg-royal disabled:opacity-50'
const btnSecondary = 'inline-flex items-center justify-center rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-navy transition hover:bg-sky dark:border-slate-700 dark:bg-slate-800 dark:text-white'

function getInitials(profile) {
  const f = (profile?.first_name || '').trim()[0] || ''
  const l = (profile?.last_name || '').trim()[0] || ''
  const u = (profile?.username || '').trim()[0] || ''
  return (f + l || u || 'H').toUpperCase()
}

export default function ProfilePanel({ onOpenGroups, onOpenGroup }) {
  const { session, profile, adminRole, reload } = useAuth()
  const nav = useNavigate()
  const fileRef = useRef(null)

  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState({
    first_name: profile?.first_name || '',
    last_name: profile?.last_name || '',
    username: profile?.username || '',
    bio: profile?.bio || ''
  })

  const [classLabel, setClassLabel] = useState('')
  const [myGroups, setMyGroups] = useState([])
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  // Gestion photo avec recadrage et prévisualisation avant validation
  const [pendingAvatar, setPendingAvatar] = useState(null) // { blob, ext, contentType, previewUrl }
  const [uploadProgress, setUploadProgress] = useState(0)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)

  useEffect(() => {
    setForm({
      first_name: profile?.first_name || '',
      last_name: profile?.last_name || '',
      username: profile?.username || '',
      bio: profile?.bio || ''
    })
  }, [profile?.first_name, profile?.last_name, profile?.username, profile?.bio])

  useEffect(() => {
    supabase
      .from('group_members')
      .select('groups(id,name,department)')
      .eq('user_id', session.user.id)
      .then(({ data }) => setMyGroups((data || []).map(x => x.groups).filter(Boolean)))

    if (profile?.class_id) {
      supabase
        .from('classes')
        .select('level_name,series,study_year')
        .eq('id', profile.class_id)
        .maybeSingle()
        .then(({ data }) => {
          if (data) setClassLabel([data.level_name, data.series, data.study_year].filter(Boolean).join(' '))
        })
    }
  }, [session.user.id, profile?.class_id])

  useEffect(() => {
    return () => {
      if (pendingAvatar?.previewUrl) URL.revokeObjectURL(pendingAvatar.previewUrl)
    }
  }, [pendingAvatar])

  const handleSelectPhoto = async e => {
    const file = e.target.files?.[0]
    if (fileRef.current) fileRef.current.value = ''
    if (!file) return
    setErr('')
    setMsg('')

    const validationErr = validateAvatarFile(file)
    if (validationErr) {
      setErr(validationErr)
      return
    }

    try {
      const processed = await processAvatarImage(file)
      if (pendingAvatar?.previewUrl) URL.revokeObjectURL(pendingAvatar.previewUrl)
      setPendingAvatar(processed)
    } catch (error) {
      setErr(error.message || 'Erreur lors du traitement de la photo.')
    }
  }

  const cancelPendingAvatar = () => {
    if (pendingAvatar?.previewUrl) URL.revokeObjectURL(pendingAvatar.previewUrl)
    setPendingAvatar(null)
    setUploadProgress(0)
  }

  const confirmUploadAvatar = async () => {
    if (!pendingAvatar) return
    setErr('')
    setMsg('')
    setUploadingAvatar(true)
    setUploadProgress(5)

    try {
      const oldPath = extractStoragePath(profile?.avatar_url, 'avatars')
      const newPath = `${session.user.id}/avatar-${Date.now()}.${pendingAvatar.ext}`

      const { publicUrl } = await uploadWithProgress({
        bucket: 'avatars',
        path: newPath,
        file: pendingAvatar.blob,
        contentType: pendingAvatar.contentType,
        onProgress: setUploadProgress
      })

      const { error: updErr } = await supabase
        .from('profiles')
        .update({ avatar_url: publicUrl })
        .eq('id', session.user.id)

      if (updErr) throw new Error(updErr.message)

      // Nettoyage de l'ancienne photo pour éviter les fichiers orphelins
      if (oldPath && oldPath !== newPath) {
        await supabase.storage.from('avatars').remove([oldPath])
      }

      cancelPendingAvatar()
      await reload()
      setMsg('Photo de profil enregistrée et optimisée avec succès.')
    } catch (error) {
      setErr(error.message || 'Échec du téléversement de la photo.')
    } finally {
      setUploadingAvatar(false)
    }
  }

  const removePhoto = async () => {
    if (!profile?.avatar_url) return
    if (!window.confirm('Supprimer votre photo de profil ?')) return
    setErr('')
    setMsg('')
    setBusy(true)
    try {
      const oldPath = extractStoragePath(profile.avatar_url, 'avatars')
      if (oldPath) {
        await supabase.storage.from('avatars').remove([oldPath])
      }
      const { error } = await supabase
        .from('profiles')
        .update({ avatar_url: null })
        .eq('id', session.user.id)

      if (error) throw new Error(error.message)
      await reload()
      setMsg('Photo de profil supprimée.')
    } catch (error) {
      setErr(error.message || 'Impossible de supprimer la photo.')
    } finally {
      setBusy(false)
    }
  }

  const saveProfile = async e => {
    e.preventDefault()
    setErr('')
    setMsg('')

    const cleanUsername = form.username.trim()
    if (cleanUsername) {
      if (!/^[a-zA-Z0-9_.-]{3,30}$/.test(cleanUsername)) {
        setErr('Le pseudonyme doit contenir 3 à 30 caractères (lettres, chiffres, _ . -).')
        return
      }
    }

    setBusy(true)
    try {
      const baseFields = {
        first_name: form.first_name.trim() || null,
        last_name: form.last_name.trim() || null,
        bio: form.bio.trim() || null
      }
      let { error } = await supabase
        .from('profiles')
        .update({
          ...baseFields,
          username: cleanUsername || null
        })
        .eq('id', session.user.id)

      // Fallback si la migration 003 (colonne username) n'a pas encore été exécutée
      let missingUsernameCol = false
      if (error && error.message?.includes('username') && !error.message?.includes('unique')) {
        missingUsernameCol = true
        const retry = await supabase
          .from('profiles')
          .update(baseFields)
          .eq('id', session.user.id)
        error = retry.error
      }

      if (error) {
        if (error.code === '23505' || error.message?.includes('username')) {
          setErr('Ce pseudonyme est déjà utilisé par un autre membre. Choisissez-en un autre.')
        } else {
          setErr(error.message)
        }
        return
      }

      await reload()
      setEditing(false)
      setMsg(
        missingUsernameCol
          ? 'Profil mis à jour (exécutez la migration 003 dans Supabase pour activer le pseudonyme).'
          : 'Profil mis à jour avec succès.'
      )
    } finally {
      setBusy(false)
    }
  }

  const signOut = async () => {
    await supabase.auth.signOut()
    nav('/')
  }

  const fullName = `${profile?.first_name || ''} ${profile?.last_name || ''}`.trim() || 'Membre HTIB'

  return (
    <div className="space-y-4">
      <div className={card}>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl border-2 border-navy/20 bg-sky text-2xl font-extrabold text-navy shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white">
            {pendingAvatar?.previewUrl || profile?.avatar_url ? (
              <img
                src={pendingAvatar?.previewUrl || profile.avatar_url}
                alt={fullName}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="grid h-full w-full place-items-center">{getInitials(profile)}</div>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-extrabold text-navy dark:text-white">{fullName}</h2>
              {profile?.username && (
                <span className="rounded-full bg-sky px-3 py-0.5 text-xs font-bold text-royal dark:bg-slate-800 dark:text-blue-300">
                  @{profile.username}
                </span>
              )}
              {adminRole && (
                <span className="rounded-full bg-navy px-3 py-0.5 text-xs font-bold text-white">
                  {adminRole.title || ADMIN_ROLE_LABELS[adminRole.role]}
                </span>
              )}
            </div>

            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {session.user.email} · Inscrit le {new Date(profile?.created_at || Date.now()).toLocaleDateString('fr-FR')}
            </p>
            {(classLabel || myGroups.length > 0) && (
              <p className="mt-1 text-xs font-medium text-royal dark:text-blue-300">
                Classe / Niveau : {classLabel || myGroups.map(g => g.name).join(', ')}
              </p>
            )}

            <div className="mt-3 flex flex-wrap gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/jpg,image/png,image/webp"
                onChange={handleSelectPhoto}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingAvatar || busy}
                onClick={() => fileRef.current?.click()}
                className={btnSecondary}
              >
                Changer ma photo
              </button>
              {profile?.avatar_url && !pendingAvatar && (
                <button
                  type="button"
                  disabled={busy || uploadingAvatar}
                  onClick={removePhoto}
                  className="rounded-full border border-red-200 px-4 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50 dark:border-red-900 dark:text-red-300"
                >
                  Supprimer ma photo
                </button>
              )}
              <button
                type="button"
                onClick={() => setEditing(!editing)}
                className={btnPrimary}
              >
                {editing ? 'Fermer l’édition' : 'Modifier mon profil'}
              </button>
            </div>
          </div>
        </div>

        {/* Prévisualisation & barre de progression avant validation */}
        {pendingAvatar && (
          <div className="mt-4 rounded-2xl border border-royal/25 bg-sky/60 p-4 dark:border-slate-700 dark:bg-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-navy dark:text-white">
                  Aperçu recadré (format carré optimisé)
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-300">
                  Taille après compression : {(pendingAvatar.blob.size / 1024).toFixed(1)} Ko
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={uploadingAvatar}
                  onClick={confirmUploadAvatar}
                  className={btnPrimary}
                >
                  {uploadingAvatar ? 'Envoi…' : 'Enregistrer la photo'}
                </button>
                <button
                  type="button"
                  disabled={uploadingAvatar}
                  onClick={cancelPendingAvatar}
                  className={btnSecondary}
                >
                  Annuler
                </button>
              </div>
            </div>

            {uploadingAvatar && (
              <div className="mt-3">
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                  <div
                    className="h-full bg-navy transition-all duration-200"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
                <div className="mt-1 text-right text-[11px] font-semibold text-navy dark:text-blue-300">
                  {uploadProgress}%
                </div>
              </div>
            )}
          </div>
        )}

        {msg && (
          <div className="mt-4 rounded-xl border border-green-200 bg-green-50 px-4 py-2.5 text-sm text-green-800 dark:border-green-900 dark:bg-green-950/40 dark:text-green-200">
            {msg}
          </div>
        )}
        {err && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
            {err}
          </div>
        )}

        {!editing ? (
          <div className="mt-5 border-t border-slate-100 pt-4 text-sm dark:border-slate-800">
            <div className="text-xs font-bold uppercase tracking-wide text-slate-400">Biographie</div>
            <p className="mt-1 whitespace-pre-wrap text-slate-700 dark:text-slate-300">
              {profile?.bio || 'Aucune biographie renseignée pour le moment.'}
            </p>
            <div className="mt-4">
              <button
                onClick={signOut}
                className="rounded-full border border-slate-300 px-5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Déconnexion
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={saveProfile} className="mt-5 space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500">Nom</label>
                <input
                  required
                  className={field}
                  value={form.last_name}
                  onChange={e => setForm({ ...form, last_name: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500">Prénom</label>
                <input
                  required
                  className={field}
                  value={form.first_name}
                  onChange={e => setForm({ ...form, first_name: e.target.value })}
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-500">
                Pseudonyme (affiché dans les discussions de groupe)
              </label>
              <input
                className={field}
                placeholder="Ex: jean_f2 (3 à 30 caractères, unique)"
                value={form.username}
                onChange={e => setForm({ ...form, username: e.target.value })}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-500">Biographie</label>
              <textarea
                rows={3}
                className={field}
                placeholder="Parlez brièvement de votre parcours à HTIB ATLANTIS…"
                value={form.bio}
                onChange={e => setForm({ ...form, bio: e.target.value })}
              />
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button type="submit" disabled={busy} className={btnPrimary}>
                {busy ? 'Enregistrement…' : 'Enregistrer les modifications'}
              </button>
              <button type="button" onClick={() => setEditing(false)} className={btnSecondary}>
                Annuler
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Mes groupes */}
      <div className={card}>
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-navy dark:text-white">Mes groupes ({myGroups.length})</h3>
          <button onClick={onOpenGroups} className="text-xs font-semibold text-royal hover:underline dark:text-blue-400">
            Explorer tous les groupes
          </button>
        </div>
        {myGroups.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">Aucun groupe rejoint pour le moment.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {myGroups.map(g => (
              <div key={g.id} className="flex items-center justify-between rounded-xl bg-sky/60 px-3.5 py-2.5 text-sm dark:bg-slate-800">
                <span className="font-semibold text-navy dark:text-white">{g.name}</span>
                <button onClick={() => onOpenGroup(g)} className="rounded-full bg-navy px-3.5 py-1 text-xs font-semibold text-white hover:bg-royal">
                  Ouvrir mon groupe
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
