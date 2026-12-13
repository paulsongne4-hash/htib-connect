import { createClient } from '@supabase/supabase-js'

function extractChatFilePath(urlOrPath) {
  if (!urlOrPath) return null
  if (!urlOrPath.startsWith('http')) return urlOrPath
  const marker = '/chat-files/'
  const idx = urlOrPath.indexOf(marker)
  if (idx === -1) return null
  return decodeURIComponent(urlOrPath.slice(idx + marker.length).split('?')[0])
}

export async function handleCleanupMessagesRequest(reqHeaders, env = process.env) {
  const url = env.SUPABASE_URL || env.VITE_SUPABASE_URL
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceKey) {
    return {
      status: 200,
      body: {
        fallback: true,
        message: 'SUPABASE_SERVICE_ROLE_KEY non configurée : nettoyage SQL uniquement via RPC.'
      }
    }
  }

  const supabaseAdmin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  })

  // Autorisé soit par CRON_SECRET (en-tête x-cron-secret ou Authorization: Bearer <CRON_SECRET> pour Vercel Cron),
  // soit par un jeton JWT d'un admin_principal
  const cronSecret = env.CRON_SECRET
  const providedCron = reqHeaders['x-cron-secret']
  const bearerToken = (reqHeaders.authorization || '').replace(/^Bearer\s+/i, '').trim()
  let authorized = Boolean(cronSecret && (providedCron === cronSecret || bearerToken === cronSecret))

  if (!authorized) {
    const token = (reqHeaders.authorization || '').replace(/^Bearer\s+/i, '').trim()
    if (!token) {
      return { status: 401, body: { error: 'Authentification requise.' } }
    }
    const { data: userRes, error: authErr } = await supabaseAdmin.auth.getUser(token)
    if (authErr || !userRes?.user) {
      return { status: 401, body: { error: 'Session invalide.' } }
    }
    const { data: roleRow } = await supabaseAdmin
      .from('admin_roles')
      .select('role')
      .eq('user_id', userRes.user.id)
      .maybeSingle()
    if (roleRow?.role !== 'admin_principal') {
      return { status: 403, body: { error: 'Action réservée à l’administrateur principal.' } }
    }
    authorized = true
  }

  const { data: rpcResult, error: rpcErr } = await supabaseAdmin.rpc('cleanup_old_group_messages', {
    retention_days: 7
  })
  if (rpcErr) {
    return { status: 500, body: { error: rpcErr.message } }
  }

  const rawAttachments = rpcResult?.orphaned_attachments || []
  const paths = rawAttachments.map(extractChatFilePath).filter(Boolean)
  let removedFiles = 0

  if (paths.length > 0) {
    const { data: removed, error: storageErr } = await supabaseAdmin.storage
      .from('chat-files')
      .remove(paths)
    if (!storageErr && Array.isArray(removed)) {
      removedFiles = removed.length
    }
  }

  // Mettre à jour le dernier log avec le statut Storage réel
  const { data: latestLog } = await supabaseAdmin
    .from('cleanup_logs')
    .select('id')
    .order('executed_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (latestLog?.id) {
    await supabaseAdmin
      .from('cleanup_logs')
      .update({
        storage_cleaned: true,
        details: `Nettoyage 7 jours : ${rpcResult?.deleted_messages || 0} message(s) supprimé(s), ${removedFiles} pièce(s) jointe(s) Storage nettoyée(s).`
      })
      .eq('id', latestLog.id)
  }

  return {
    status: 200,
    body: {
      ok: true,
      deleted_messages: rpcResult?.deleted_messages || 0,
      removed_files: removedFiles,
      executed_at: rpcResult?.executed_at
    }
  }
}
