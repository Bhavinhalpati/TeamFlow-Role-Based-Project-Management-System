import { useEffect, useRef, useState } from 'react'
import { Bell, CheckCheck, MessageCircle, UserRound, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/useAuth'
import { supabase } from '../lib/supabase'

type NotificationItem = {
  id: string
  notification_type: 'task_assigned' | 'comment' | 'mention' | 'deadline' | 'chat_message' | 'chat_mention' | 'chat_reply' | 'group_invite'
  title: string
  body: string
  task_id: string | null
  project_id: string | null
  conversation_id: string | null
  read_at: string | null
  created_at: string
}

function NotificationIcon({ type }: { type: NotificationItem['notification_type'] }) {
  if (type === 'comment' || type === 'mention' || type.startsWith('chat_')) return <MessageCircle size={16} />
  if (type === 'task_assigned') return <UserRound size={16} />
  return <Bell size={16} />
}

function isChatNotification(item: NotificationItem) {
  return item.notification_type.startsWith('chat_') || item.notification_type === 'group_invite'
}

export function NotificationCenter() {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const [items, setItems] = useState<NotificationItem[]>([])
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const notificationCenterRef = useRef<HTMLDivElement>(null)
  const unreadCount = items.filter((item) => !item.read_at).length
  const visibleItems = items.filter((item) => !isChatNotification(item) || !item.read_at)

  useEffect(() => {
    if (!open) return
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !notificationCenterRef.current?.contains(event.target)) {
        setOpen(false)
      }
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  useEffect(() => {
    if (!profile?.id) return
    let active = true
    const refresh = async (generateDeadlineAlerts: boolean) => {
      try {
        let refreshError = ''
        if (generateDeadlineAlerts) {
          const { error: deadlineError } = await supabase.rpc('create_deadline_alerts')
          if (deadlineError) refreshError = deadlineError.message
        }
        const { data, error: loadError } = await supabase
          .from('notifications')
          .select('id, notification_type, title, body, task_id, project_id, conversation_id, read_at, created_at')
          .eq('recipient_id', profile.id)
          .order('created_at', { ascending: false })
          .limit(30)
        if (!active) return
        if (loadError) refreshError = loadError.message
        else setItems((data ?? []) as NotificationItem[])
        setError(refreshError)
        setLoading(false)
      } catch (refreshError) {
        if (active) {
          setError(refreshError instanceof Error ? refreshError.message : 'Unable to load notifications.')
          setLoading(false)
        }
      }
    }

    void refresh(true)
    const channel = supabase.channel(`notifications:${profile.id}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'notifications',
        filter: `recipient_id=eq.${profile.id}`,
      }, () => { void refresh(false) })
      .subscribe((status) => {
        if (active && (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT')) {
          setError('Live notification updates are temporarily unavailable.')
        }
      })
    const timer = window.setInterval(() => { void refresh(true) }, 30 * 60 * 1000)

    return () => {
      active = false
      window.clearInterval(timer)
      void supabase.removeChannel(channel)
    }
  }, [profile?.id])

  const markRead = async (item: NotificationItem) => {
    if (!profile?.id) return
    if (!item.read_at) {
      const readAt = new Date().toISOString()
      try {
        const { error: updateError } = await supabase.from('notifications')
          .update({ read_at: readAt })
          .eq('id', item.id)
          .eq('recipient_id', profile.id)
        if (updateError) { setError(updateError.message); return }
        setItems((current) => current.map((notification) => notification.id === item.id ? { ...notification, read_at: readAt } : notification))
      } catch (updateError) {
        setError(updateError instanceof Error ? updateError.message : 'Unable to update this notification.')
        return
      }
    }
    setOpen(false)
    if (item.conversation_id) navigate(`/chat?conversation=${item.conversation_id}`)
    else if (item.task_id) navigate(`/tasks?task=${item.task_id}`)
    else if (item.project_id) navigate(`/calendar?project=${item.project_id}`)
  }

  const markAllRead = async () => {
    if (!profile?.id || !unreadCount) return
    const readAt = new Date().toISOString()
    try {
      const { error: updateError } = await supabase.from('notifications')
        .update({ read_at: readAt })
        .eq('recipient_id', profile.id)
        .is('read_at', null)
      if (updateError) setError(updateError.message)
      else setItems((current) => current.map((item) => item.read_at ? item : { ...item, read_at: readAt }))
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Unable to update notifications.')
    }
  }

  return <div ref={notificationCenterRef} className="relative">
    <button onClick={() => setOpen((current) => !current)} className="relative grid h-9 w-9 place-items-center rounded-xl border border-slate-200 bg-[#F1F5F9] text-slate-600 transition hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-slate-300 dark:hover:border-white/[0.18] dark:hover:bg-white/[0.04] dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40" aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`} aria-haspopup="dialog" aria-expanded={open} title={error || 'Notifications'}>
      <Bell size={16} />
      {unreadCount > 0 && <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[9.5px] font-bold text-white">{unreadCount > 9 ? '9+' : unreadCount}</span>}
    </button>
    {open && <section role="dialog" aria-label="Notification center" className="absolute right-0 top-11 z-50 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.18)] dark:border-white/[0.08] dark:bg-[#0A0A0D] dark:text-white dark:shadow-[0_24px_60px_-15px_rgba(0,0,0,0.85)]">
      <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-white/[0.08]">
        <div><h2 className="text-sm font-semibold text-slate-900 dark:text-white">Notifications</h2><p className="text-[11px] text-slate-500 dark:text-slate-400">{unreadCount ? `${unreadCount} unread` : 'You’re all caught up'}</p></div>
        <div className="flex items-center gap-1">
          {unreadCount > 0 && <button aria-label="Mark all notifications as read" onClick={markAllRead} className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.05] dark:hover:text-white"><CheckCheck size={15} /></button>}
          <button aria-label="Close notifications" onClick={() => setOpen(false)} className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.05] dark:hover:text-white"><X size={15} /></button>
        </div>
      </header>
      {error && <p role="alert" className="m-3 rounded-lg border border-rose-500/25 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/25 dark:bg-rose-950/30 dark:text-rose-300">{error}</p>}
      <div className="max-h-[min(65vh,28rem)] overflow-y-auto">
        {loading ? <p className="p-5 text-center text-sm text-slate-500 dark:text-slate-400">Loading notifications…</p> :
          visibleItems.length ? visibleItems.map((item) => <button key={item.id} onClick={() => void markRead(item)} className={`flex w-full gap-3 border-b border-slate-200/80 p-3.5 text-left transition hover:bg-slate-50 dark:border-white/[0.06] dark:hover:bg-white/[0.04] ${item.read_at ? '' : 'bg-indigo-50/70 dark:bg-indigo-500/[0.06]'}`}>
            <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border ${item.notification_type === 'deadline' ? 'border-rose-500/25 bg-rose-500/15 text-rose-600 dark:text-rose-300' : item.notification_type === 'mention' ? 'border-sky-500/25 bg-sky-500/15 text-sky-600 dark:text-sky-300' : 'border-indigo-500/25 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'}`}><NotificationIcon type={item.notification_type} /></span>
            <span className="min-w-0 flex-1"><span className="block text-xs font-semibold text-slate-900 dark:text-white">{item.title}</span><span className="mt-1 block line-clamp-2 text-xs text-slate-600 dark:text-slate-400">{item.body}</span><span className="mt-1.5 block font-mono text-[10px] text-slate-500 dark:text-slate-400">{new Date(item.created_at).toLocaleString()}</span></span>
            {!item.read_at && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-indigo-400" />}
          </button>) :
            <p className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">{error ? 'Notifications could not be loaded.' : items.length ? 'No unread chat notifications.' : 'No notifications yet.'}</p>}
      </div>
    </section>}
  </div>
}
