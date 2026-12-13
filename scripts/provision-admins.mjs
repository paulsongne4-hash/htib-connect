import fs from 'node:fs'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { parseAdminEntries } from '../server/adminConfig.mjs'

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/)
  for (const raw of lines) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq === -1) continue
    const key = line.slice(0, eq).trim()
    let val = line.slice(eq + 1).trim()
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1)
    }
    if (!process.env[key]) process.env[key] = val
  }
}

loadEnvFile(path.resolve(process.cwd(), '.env.local'))
loadEnvFile(path.resolve(process.cwd(), '.env'))

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !serviceRoleKey) {
  console.error(
    'Erreur : SUPABASE_URL (ou VITE_SUPABASE_URL) et SUPABASE_SERVICE_ROLE_KEY sont requis dans .env ou les variables d’environnement.'
  )
  process.exit(1)
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false }
})

async function listAllUsers() {
  const users = []
  let page = 1
  while (true) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 })
    if (error) throw error
    users.push(...data.users)
    if (data.users.length < 200) break
    page += 1
  }
  return users
}

async function run() {
  console.log('1. Vérification / initialisation des groupes et permissions par défaut…')
  const { error: seedError } = await supabase.rpc('seed_default_htib_data')
  if (seedError) {
    throw new Error(`Échec de seed_default_htib_data() : ${seedError.message}`)
  }
  console.log('   ✓ Groupes scolaires et permissions synchronisés.')

  const adminEntries = parseAdminEntries(process.env)
  if (!adminEntries.length) {
    console.warn('   ⚠ Aucune adresse trouvée dans ADMIN_EMAILS. Définissez ADMIN_EMAILS dans .env.')
    return
  }

  console.log('2. Synchronisation de admin_allowlist depuis ADMIN_EMAILS…')
  await supabase.from('admin_allowlist').delete().neq('email', '')
  const { error: allowErr } = await supabase.from('admin_allowlist').upsert(
    adminEntries.map(e => ({
      email: e.email,
      role: e.role,
      title: e.title,
      updated_at: new Date().toISOString()
    })),
    { onConflict: 'email' }
  )
  if (allowErr) {
    throw new Error(`Échec de synchronisation admin_allowlist : ${allowErr.message}`)
  }
  console.log(`   ✓ ${adminEntries.length} adresse(s) enregistrée(s) dans admin_allowlist.`)

  console.log('3. Provisionnement sécurisé des comptes administrateurs depuis ADMIN_EMAILS…')
  const existingUsers = await listAllUsers()

  for (const cfg of adminEntries) {
    let user = existingUsers.find(u => u.email?.toLowerCase() === cfg.email)
    let action = 'synchronisé'

    if (!user) {
      if (!cfg.password) {
        console.warn(
          `   ℹ ${cfg.role} (${cfg.email}) ajouté à admin_allowlist ; aucun mot de passe fourni, il sera reconnu automatiquement dès sa première inscription.`
        )
        continue
      }
      if (cfg.password.length < 8) {
        throw new Error(`Le mot de passe pour ${cfg.role} doit contenir au moins 8 caractères.`)
      }
      const { data, error } = await supabase.auth.admin.createUser({
        email: cfg.email,
        password: cfg.password,
        email_confirm: true,
        user_metadata: { first_name: cfg.firstName, last_name: cfg.lastName }
      })
      if (error) throw new Error(`Création Auth échouée pour ${cfg.role} : ${error.message}`)
      user = data.user
      action = 'créé'
    } else if (cfg.password) {
      if (cfg.password.length < 8) {
        throw new Error(`Le mot de passe pour ${cfg.role} doit contenir au moins 8 caractères.`)
      }
      const { data, error } = await supabase.auth.admin.updateUserById(user.id, {
        password: cfg.password,
        email_confirm: true,
        user_metadata: { first_name: cfg.firstName, last_name: cfg.lastName }
      })
      if (error) throw new Error(`Mise à jour Auth échouée pour ${cfg.role} : ${error.message}`)
      user = data.user
      action = 'mis à jour'
    }

    const { error: profErr } = await supabase.from('profiles').upsert(
      {
        id: user.id,
        first_name: cfg.firstName,
        last_name: cfg.lastName,
        email: cfg.email,
        role: 'admin',
        welcome_seen: true
      },
      { onConflict: 'id' }
    )
    if (profErr) throw new Error(`Profil échoué pour ${cfg.role} : ${profErr.message}`)

    const { error: roleErr } = await supabase.from('admin_roles').upsert(
      {
        user_id: user.id,
        role: cfg.role,
        title: cfg.title,
        updated_at: new Date().toISOString()
      },
      { onConflict: 'user_id' }
    )
    if (roleErr) throw new Error(`Rôle admin échoué pour ${cfg.role} : ${roleErr.message}`)

    console.log(`   ✓ ${cfg.role} (${cfg.email}) ${action}.`)
  }

  console.log('Terminé.')
}

run().catch(err => {
  console.error('Erreur fatale :', err.message)
  process.exit(1)
})
