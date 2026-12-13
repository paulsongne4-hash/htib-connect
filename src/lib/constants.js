export const ANNOUNCEMENT_CATEGORIES = [
  'Informations administratives',
  'Informations du surveillant',
  'Informations du censeur',
  'Informations du secrétariat',
  'Examens et compositions',
  'Communiqués officiels',
  'Événements',
  'Annonces importantes'
]

export const PRIORITY_META = {
  normale: {
    label: 'Normale',
    badge: 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
    border: 'border-slate-200 dark:border-slate-700'
  },
  importante: {
    label: 'Importante',
    badge: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200',
    border: 'border-amber-400 dark:border-amber-600'
  },
  urgente: {
    label: 'Urgente',
    badge: 'bg-red-600 text-white',
    border: 'border-red-500 ring-2 ring-red-500/20 dark:border-red-500'
  }
}

export const ADMIN_ROLE_LABELS = {
  admin_principal: 'Administrateur Principal',
  admin_surveillant: 'Admin Surveillant',
  admin_censeur: 'Admin Censeur',
  admin_secretaire: 'Admin Secrétaire'
}

export function normalizeText(value) {
  return (value || '')
    .toString()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

export function formatDateTime(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

