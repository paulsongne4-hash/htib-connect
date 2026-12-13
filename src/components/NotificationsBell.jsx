import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth'
import { PRIORITY_META, formatDateTime } from '../lib/constants'
import { BellIcon } from './Icons'

export default function NotificationsBell({ onToast }) {
  const { session } = useAuth()
  const [items, setItems] = useState([])
  const [open, setOpen] = useState(false)

  const load = useCallback(async () => {
    if (!session?.user?.id) return
    const { data } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', session.user.id)
      .order('created_at', { ascending: false })
      .limit(20)
    setItems(data || [])
  }, [session?.user?.id])

  useEffect(() => {
    load()
    if (!session?.user?.id) return
    const ch = supabase
      .channel(`notifs-${session.user.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${session.user.id}` },
        payload => {
          load()
          if (onToast && payload.new) onToast(payload.new)
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'notifications', filter: `user_id=eq.${session.user.id}` },
        load
      )
      .subscribe()
    return () => supabase.removeChannel(ch)
  }, [load, session?.user?.id, onToast])

  const unread = items.filter(n => !n.read).length

  const markRead = async id => {
    await supabase.from('notifications').update({ read: true }).eq('id', id)
    load()
  }

  const markAllRead = async () => {
    await supabase.from('notifications').update({ read: true }).eq('user_id', session.user.id).eq('read', false)
    load()
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-label="Notifications"
        className="relative inline-flex items-center justify-center rounded-full p-2 text-white transition hover:bg-white/10"
      >
        <BellIcon className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-bold text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-30 mt-2 w-80 max-w-[90vw] rounded-2xl border border-slate-200 bg-white p-3 text-slate-800 shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:text-white">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
            <b className="text-sm text-navy dark:text-white">Notifications</b>
            {unread > 0 && (
              <button onClick={markAllRead} className="text-xs font-semibold text-royal hover:underline dark:text-blue-400">
                Tout marquer comme lu
              </button>
            )}
          </div>
          <div className="mt-2 max-h-80 space-y-2 overflow-y-auto">
            {items.length === 0 && (
              <p className="py-4 text-center text-xs text-slate-500">Aucune notification pour le moment.</p>
            )}
            {items.map(n => {
              const prio = PRIORITY_META[n.priority] || PRIORITY_META.normale
              const target = n.announcement_id ? `/actualites/${n.announcement_id}` : '/actualites'
              return (
                <div
                  key={n.id}
                  onClick={() => !n.read && markRead(n.id)}
                  className={`cursor-pointer rounded-xl border p-2.5 text-xs transition ${
                    n.read
                      ? 'border-slate-100 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-800/30'
                      : 'border-royal/30 bg-sky/60 dark:border-blue-800 dark:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${prio.badge}`}>
                      {prio.label}
                    </span>
                    <span className="text-[10px] text-slate-400">{formatDateTime(n.created_at)}</span>
                  </div>
                  <div className="mt-1 font-bold text-navy dark:text-white">{n.title || 'Nouvelle annonce'}</div>
                  {n.body && <p className="mt-0.5 line-clamp-2 text-slate-600 dark:text-slate-300">{n.body}</p>}
                  <Link
                    to={target}
                    onClick={() => setOpen(false)}
                    className="mt-1.5 inline-block font-semibold text-royal hover:underline dark:text-blue-400"
                  >
                    Lire la publication →
                  </Link>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
