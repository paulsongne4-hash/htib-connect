import { createClient } from '@supabase/supabase-js'
import { findAdminEntryByEmail } from './adminConfig.mjs'

function getAdminClient(env = process.env) {
  const url = env.SUPABASE_URL || env.VITE_SUPABASE_URL
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceKey) return null
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  })
}

async function syncAdminRoleForUser(supabaseAdmin, user, env) {
  const adminEntry = findAdminEntryByEmail(user.email, env)
  if (!adminEntry) return null

  await supabaseAdmin.from('profiles').upsert(
    {
      id: user.id,
      email: user.email,
      role: 'admin'
    },
    { onConflict: 'id' }
  )

  await supabaseAdmin.from('admin_roles').upsert(
    {
      user_id: user.id,
      role: adminEntry.role,
      title: adminEntry.title,
      updated_at: new Date().toISOString()
    },
    { onConflict: 'user_id' }
  )

  return adminEntry
}

export async function handleSignupRequest(body, env = process.env) {
  const supabaseAdmin = getAdminClient(env)
  if (!supabaseAdmin) {
    return { status: 200, body: { fallback: true } }
  }

  const email = (body?.email || '').trim().toLowerCase()
  const password = body?.password || ''
  const firstName = (body?.first_name || '').trim()
  const lastName = (body?.last_name || '').trim()

  if (!email || !password || !firstName || !lastName) {
    return { status: 400, body: { error: 'Tous les champs obligatoires doivent être renseignés.' } }
  }
  if (password.length < 6) {
    return { status: 400, body: { error: 'Le mot de passe doit contenir au moins 6 caractères.' } }
  }

  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { first_name: firstName, last_name: lastName }
  })

  if (error) {
    return { status: 400, body: { error: error.message } }
  }

  const adminEntry = await syncAdminRoleForUser(supabaseAdmin, data.user, env)
  return {
    status: 200,
    body: {
      ok: true,
      userId: data.user.id,
      isAdmin: Boolean(adminEntry)
    }
  }
}

export async function handleCheckAdminRequest(authHeader, env = process.env) {
  const supabaseAdmin = getAdminClient(env)
  if (!supabaseAdmin) {
    return { status: 200, body: { fallback: true } }
  }

  const token = (authHeader || '').replace(/^Bearer\s+/i, '').trim()
  if (!token) {
    return { status: 401, body: { error: 'Jeton manquant.' } }
  }

  const { data, error } = await supabaseAdmin.auth.getUser(token)
  if (error || !data?.user) {
    return { status: 401, body: { error: 'Session invalide.' } }
  }

  const adminEntry = await syncAdminRoleForUser(supabaseAdmin, data.user, env)
  return {
    status: 200,
    body: {
      ok: true,
      role: adminEntry?.role || null
    }
  }
}
