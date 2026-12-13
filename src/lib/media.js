import { supabase } from './supabase.js'

const IMAGE_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp'])
const VIDEO_MIME = new Set(['video/mp4', 'video/webm'])

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024 // 2 Mo
export const NEWS_IMAGE_MAX_BYTES = 5 * 1024 * 1024 // 5 Mo
export const NEWS_VIDEO_MAX_BYTES = 20 * 1024 * 1024 // 20 Mo
export const CHAT_FILE_MAX_BYTES = 10 * 1024 * 1024 // 10 Mo

const CHAT_ALLOWED_EXT = new Set([
  'jpg', 'jpeg', 'png', 'webp', 'gif',
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx',
  'txt', 'csv', 'zip', 'rar', '7z'
])

export function validateChatFile(file) {
  if (!file) return 'Aucun fichier sélectionné.'
  const ext = (file.name.split('.').pop() || '').toLowerCase()
  const isImage = file.type?.startsWith('image/')
  if (!isImage && !CHAT_ALLOWED_EXT.has(ext)) {
    return `Format non pris en charge (${file.name}). Formats acceptés : images, PDF, Office, TXT, CSV, ZIP/RAR/7Z.`
  }
  if (file.size > CHAT_FILE_MAX_BYTES) {
    return `Le fichier « ${file.name} » dépasse la taille maximale de 10 Mo.`
  }
  return null
}

export async function prepareChatFile(file) {
  if (IMAGE_MIME.has(file.type)) {
    const compressed = await compressNewsImage(file)
    return {
      uploadBlob: compressed.blob,
      contentType: compressed.contentType,
      ext: compressed.ext,
      attachmentType: 'image',
      displayName: file.name,
      size: compressed.blob.size
    }
  }
  if (file.type?.startsWith('image/')) {
    return {
      uploadBlob: file,
      contentType: file.type,
      ext: (file.name.split('.').pop() || 'png').toLowerCase(),
      attachmentType: 'image',
      displayName: file.name,
      size: file.size
    }
  }
  const ext = (file.name.split('.').pop() || 'bin').toLowerCase()
  const isPdf = file.type === 'application/pdf' || ext === 'pdf'
  return {
    uploadBlob: file,
    contentType: file.type || 'application/octet-stream',
    ext,
    attachmentType: isPdf ? 'pdf' : 'file',
    displayName: file.name,
    size: file.size
  }
}

export function validateAvatarFile(file) {
  if (!file) return 'Aucun fichier sélectionné.'
  if (!IMAGE_MIME.has(file.type)) {
    return 'Format non autorisé. Utilisez uniquement JPG, JPEG, PNG ou WebP.'
  }
  if (file.size > AVATAR_MAX_BYTES) {
    return 'La photo dépasse la taille maximale autorisée de 2 Mo.'
  }
  return null
}

export function validateNewsImage(file) {
  if (!file) return 'Aucun fichier sélectionné.'
  if (!IMAGE_MIME.has(file.type)) {
    return 'Format d’image non autorisé. Utilisez JPG, PNG ou WebP.'
  }
  if (file.size > NEWS_IMAGE_MAX_BYTES) {
    return 'L’image dépasse la taille maximale autorisée de 5 Mo.'
  }
  return null
}

export function validateNewsVideo(file) {
  if (!file) return 'Aucune vidéo sélectionnée.'
  if (!VIDEO_MIME.has(file.type)) {
    return 'Format vidéo non autorisé. Utilisez uniquement MP4 ou WebM.'
  }
  if (file.size > NEWS_VIDEO_MAX_BYTES) {
    return 'La vidéo dépasse la taille maximale autorisée de 20 Mo.'
  }
  return null
}

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Impossible de lire le fichier image.'))
    }
    img.src = url
  })
}

function canvasToBlob(canvas, type, quality) {
  return new Promise(resolve => {
    canvas.toBlob(blob => resolve(blob), type, quality)
  })
}

/**
 * Recadre au format carré centré (400x400) et compresse la photo de profil en WebP/JPEG.
 */
export async function processAvatarImage(file) {
  const img = await loadImageElement(file)
  const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height)
  const sx = Math.floor(((img.naturalWidth || img.width) - side) / 2)
  const sy = Math.floor(((img.naturalHeight || img.height) - side) / 2)
  const targetSize = Math.min(side, 400)

  const canvas = document.createElement('canvas')
  canvas.width = targetSize
  canvas.height = targetSize
  const ctx = canvas.getContext('2d')
  ctx.drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize)

  let blob = await canvasToBlob(canvas, 'image/webp', 0.82)
  let ext = 'webp'
  if (!blob || blob.type !== 'image/webp') {
    blob = await canvasToBlob(canvas, 'image/jpeg', 0.85)
    ext = 'jpg'
  }
  return {
    blob,
    ext,
    contentType: blob.type,
    previewUrl: URL.createObjectURL(blob)
  }
}

/**
 * Redimensionne et compresse une image d'actualité (max 1600 px) pour économiser le stockage.
 */
export async function compressNewsImage(file) {
  const img = await loadImageElement(file)
  const w = img.naturalWidth || img.width
  const h = img.naturalHeight || img.height
  const maxDim = 1600
  const scale = Math.min(1, maxDim / Math.max(w, h))
  const tw = Math.max(1, Math.round(w * scale))
  const th = Math.max(1, Math.round(h * scale))

  const canvas = document.createElement('canvas')
  canvas.width = tw
  canvas.height = th
  const ctx = canvas.getContext('2d')
  ctx.drawImage(img, 0, 0, tw, th)

  let blob = await canvasToBlob(canvas, 'image/webp', 0.84)
  let ext = 'webp'
  if (!blob || blob.type !== 'image/webp') {
    blob = await canvasToBlob(canvas, 'image/jpeg', 0.85)
    ext = 'jpg'
  }
  return { blob, ext, contentType: blob.type }
}

/**
 * Téléverse un fichier dans Supabase Storage avec suivi réel de progression (0 à 100%).
 */
export async function uploadWithProgress({ bucket, path, file, contentType, onProgress }) {
  const baseUrl = import.meta.env.VITE_SUPABASE_URL
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
  const { data: sessionData } = await supabase.auth.getSession()
  const token = sessionData?.session?.access_token
  if (!token) throw new Error('Session expirée. Reconnectez-vous.')

  const encodedPath = path
    .split('/')
    .map(part => encodeURIComponent(part))
    .join('/')
  const endpoint = `${baseUrl}/storage/v1/object/${bucket}/${encodedPath}`

  await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', endpoint, true)
    xhr.setRequestHeader('apikey', anonKey)
    xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    xhr.setRequestHeader('x-upsert', 'true')
    xhr.setRequestHeader('Content-Type', contentType || file.type || 'application/octet-stream')

    xhr.upload.onprogress = evt => {
      if (evt.lengthComputable && onProgress) {
        onProgress(Math.min(99, Math.round((evt.loaded / evt.total) * 100)))
      }
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        if (onProgress) onProgress(100)
        resolve()
      } else {
        let msg = `Erreur Storage (${xhr.status})`
        try {
          const parsed = JSON.parse(xhr.responseText)
          msg = parsed.message || parsed.error || msg
        } catch {}
        reject(new Error(msg))
      }
    }
    xhr.onerror = () => reject(new Error('Erreur réseau pendant le téléversement.'))
    xhr.send(file)
  })

  const { data } = supabase.storage.from(bucket).getPublicUrl(path)
  return { path, publicUrl: data.publicUrl }
}

export function extractStoragePath(urlOrPath, bucket) {
  if (!urlOrPath) return null
  if (!urlOrPath.startsWith('http')) return urlOrPath
  const marker = `/storage/v1/object/public/${bucket}/`
  const idx = urlOrPath.indexOf(marker)
  if (idx !== -1) {
    return decodeURIComponent(urlOrPath.slice(idx + marker.length).split('?')[0])
  }
  const signedMarker = `/storage/v1/object/sign/${bucket}/`
  const sIdx = urlOrPath.indexOf(signedMarker)
  if (sIdx !== -1) {
    return decodeURIComponent(urlOrPath.slice(sIdx + signedMarker.length).split('?')[0])
  }
  return null
}

export function formatBytes(bytes) {
  const n = Number(bytes || 0)
  if (n < 1024) return `${n} o`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} Ko`
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} Mo`
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} Go`
}
