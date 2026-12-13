export const ADMIN_ROLE_DEFS = [
  {
    role: 'admin_principal',
    defaultFirst: 'Admin',
    defaultLast: 'Principal',
    defaultTitle: 'Administrateur Principal',
    passwordEnv: 'ADMIN_PRINCIPAL_PASSWORD'
  },
  {
    role: 'admin_surveillant',
    defaultFirst: 'Surveillant',
    defaultLast: 'Général',
    defaultTitle: 'Admin Surveillant',
    passwordEnv: 'ADMIN_SURVEILLANT_PASSWORD'
  },
  {
    role: 'admin_censeur',
    defaultFirst: 'Censeur',
    defaultLast: 'HTIB',
    defaultTitle: 'Admin Censeur',
    passwordEnv: 'ADMIN_CENSEUR_PASSWORD'
  },
  {
    role: 'admin_secretaire',
    defaultFirst: 'Secrétaire',
    defaultLast: 'HTIB',
    defaultTitle: 'Admin Secrétaire',
    passwordEnv: 'ADMIN_SECRETAIRE_PASSWORD'
  }
]

const VALID_ROLES = new Set(ADMIN_ROLE_DEFS.map(d => d.role))

/**
 * Analyse la variable centralisée ADMIN_EMAILS.
 * Formats acceptés (séparés par virgule ou point-virgule) :
 * 1) "admin_principal:a@x.com,admin_surveillant:b@x.com,admin_censeur:c@x.com,admin_secretaire:d@x.com"
 * 2) "a@x.com,b@x.com,c@x.com,d@x.com" (dans l'ordre : principal, surveillant, censeur, secretaire)
 */
export function parseAdminEntries(env = process.env) {
  const raw = (env.ADMIN_EMAILS || '').trim()
  if (!raw) return []

  const tokens = raw
    .split(/[;,\n]+/)
    .map(t => t.trim())
    .filter(Boolean)

  const entries = []
  let orderedIdx = 0

  for (const token of tokens) {
    let role = null
    let email = token

    const colonIdx = token.indexOf(':')
    if (colonIdx !== -1) {
      const candidateRole = token.slice(0, colonIdx).trim().toLowerCase()
      const candidateEmail = token.slice(colonIdx + 1).trim()
      if (VALID_ROLES.has(candidateRole)) {
        role = candidateRole
        email = candidateEmail
      }
    }

    if (!role) {
      const def = ADMIN_ROLE_DEFS[orderedIdx] || ADMIN_ROLE_DEFS[0]
      role = def.role
      orderedIdx += 1
    }

    if (!email || !email.includes('@')) continue

    const def = ADMIN_ROLE_DEFS.find(d => d.role === role)
    const normalizedEmail = email.toLowerCase()
    if (entries.some(e => e.email === normalizedEmail)) continue

    entries.push({
      role,
      email: normalizedEmail,
      firstName: def.defaultFirst,
      lastName: def.defaultLast,
      title: def.defaultTitle,
      password: env[def.passwordEnv] || ''
    })
  }

  return entries
}

export function findAdminEntryByEmail(email, env = process.env) {
  if (!email) return null
  const target = email.trim().toLowerCase()
  return parseAdminEntries(env).find(e => e.email === target) || null
}
