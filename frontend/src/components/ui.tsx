import { AlertCircle, X, LoaderCircle, Inbox } from 'lucide-react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'

export function Button({ className = '', variant = 'primary', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' }) {
  const styles = {
    primary: 'bg-[#0F172A] text-white hover:bg-slate-800 dark:bg-white dark:text-[#050507] dark:hover:bg-slate-200',
    secondary: 'border border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-slate-300 dark:hover:border-white/[0.16] dark:hover:bg-white/[0.03]',
    danger: 'bg-rose-700 text-white hover:bg-rose-800',
  }
  return <button className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20 disabled:cursor-not-allowed disabled:opacity-50 ${styles[variant]} ${className}`} {...props} />
}

export function Modal({ title, onClose, children, size = 'max-w-xl' }: { title: string; onClose: () => void; children: ReactNode; size?: string }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm dark:bg-black/70" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section role="dialog" aria-modal="true" aria-label={title} className={`max-h-[92vh] w-full ${size} overflow-y-auto rounded-2xl border border-slate-200/90 bg-white p-6 shadow-elevated sm:p-8 dark:border-white/[0.08] dark:bg-[#0A0A0D]`}>
        <header className="mb-6 flex items-center justify-between">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">{title}</h2>
          <button onClick={onClose} className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/15 dark:hover:bg-white/[0.05] dark:hover:text-white" aria-label="Close"><X size={19} /></button>
        </header>
        {children}
      </section>
    </div>
  )
}

export function Loading({ label = 'Loading your workspace…' }: { label?: string }) {
  return <div className="flex min-h-[45vh] flex-col items-center justify-center gap-4 text-sm font-medium text-muted"><span className="grid h-14 w-14 place-items-center rounded-2xl border border-brand/10 bg-white"><LoaderCircle className="animate-spin text-brand" size={25} /></span>{label}</div>
}

export function ErrorBanner({ message }: { message: string }) {
  return <div role="alert" className="flex items-start gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-800 dark:bg-rose-950/35 dark:text-rose-200"><AlertCircle size={18} className="mt-0.5 shrink-0 text-rose-700 dark:text-rose-300" /><span>{message}</span></div>
}

export function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className="flex min-h-48 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 text-center dark:border-white/[0.08] dark:bg-[#0A0A0D]">
    <div className="mb-3 grid h-11 w-11 place-items-center rounded-lg bg-slate-100 text-slate-600 dark:bg-[#0E0E12]"><Inbox size={20} /></div>
    <h3 className="font-semibold tracking-tight text-slate-900 dark:text-white">{title}</h3>
    <p className="mt-1.5 max-w-sm text-sm leading-6 text-slate-500 dark:text-slate-400">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block space-y-2 text-sm font-semibold text-slate-700 dark:text-slate-300">{label}{children}</label>
}

export const inputClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-500 hover:border-slate-400 focus:border-brand focus:ring-4 focus:ring-brand/10 dark:border-white/[0.08] dark:bg-[#0E0E12] dark:text-white dark:placeholder:text-slate-500 dark:hover:border-white/[0.16]'

export function StatusPill({ status }: { status: string }) {
  const styles: Record<string, string> = {
    active: 'bg-emerald-50 text-emerald-700',
    completed: 'bg-blue-50 text-blue-700 status-completed',
    planning: 'bg-sky-50 text-sky-700 status-planning',
    on_hold: 'bg-amber-50 text-amber-700',
    todo: 'bg-slate-100 text-slate-600',
    in_progress: 'bg-blue-50 text-blue-700',
    review: 'bg-amber-50 text-amber-700',
    low: 'bg-slate-100 text-slate-600',
    medium: 'bg-sky-50 text-sky-700',
    high: 'bg-orange-50 text-orange-700',
    urgent: 'bg-rose-50 text-rose-700',
    admin: 'bg-sky-50 text-sky-700',
    manager: 'bg-blue-50 text-blue-700',
    developer: 'bg-emerald-50 text-emerald-700',
  }
  const label = status.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
  return <span className={`inline-flex rounded-md px-2 py-1 text-xs font-semibold ${styles[status] ?? 'bg-slate-100 text-slate-700'}`}>{label}</span>
}
