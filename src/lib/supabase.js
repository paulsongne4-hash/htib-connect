import { createClient } from '@supabase/supabase-js'

const url = import.meta.env?.VITE_SUPABASE_URL
const anonKey = import.meta.env?.VITE_SUPABASE_ANON_KEY

// Sans ces variables, createClient() lève une exception à l'import et la page reste blanche.
// On exporte null et main.jsx affiche un écran de configuration à la place.
export const supabaseConfigured = Boolean(url && anonKey && url.startsWith('http'))

export const supabase = supabaseConfigured
  ? createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    })
  : null
