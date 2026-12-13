// Supabase Edge Function : nettoyage hebdomadaire des messages de plus de 7 jours et de leurs fichiers chat-files
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

function extractChatFilePath(urlOrPath: string): string | null {
  if (!urlOrPath) return null
  if (!urlOrPath.startsWith('http')) return urlOrPath
  const idx = urlOrPath.indexOf('/chat-files/')
  if (idx === -1) return null
  return decodeURIComponent(urlOrPath.slice(idx + '/chat-files/'.length).split('?')[0])
}

Deno.serve(async req => {
  const secret = Deno.env.get('CRON_SECRET')
  if (secret && req.headers.get('x-cron-secret') !== secret) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 })
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )

  const { data, error } = await supabase.rpc('cleanup_old_group_messages', { retention_days: 7 })
  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 })
  }

  const paths = (data?.orphaned_attachments || []).map(extractChatFilePath).filter(Boolean) as string[]
  let removedFiles = 0
  if (paths.length > 0) {
    const { data: removed } = await supabase.storage.from('chat-files').remove(paths)
    removedFiles = removed?.length || 0
  }

  return new Response(
    JSON.stringify({ ok: true, deleted_messages: data?.deleted_messages || 0, removed_files: removedFiles }),
    { headers: { 'Content-Type': 'application/json' } }
  )
})
