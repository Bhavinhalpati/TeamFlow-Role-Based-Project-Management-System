import { X, LoaderCircle, Search } from 'lucide-react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'

export function Button({ className = '', variant = 'primary', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' }) {
  const styles = {
    primary: 'bg-brand text-white hover:bg-brand-dark shadow-sm',
    secondary: 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
    danger: 'bg-rose-600 text-white hover:bg-rose-700',
  }
  return <button className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${styles[variant]} ${className}`} {...props} />
}

export function Modal({ title, onClose, children, size = 'max-w-xl' }: { title: string; onClose: () => void; children: ReactNode; size?: string }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-[2px]" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className={`max-h-[92vh] w-full ${size} overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl`}>
        <header className="mb-5 flex items-center justify-between">
          <h2 className="text-xl font-bold text-ink">{title}</h2>
          <button onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Close"><X size={19} /></button>
        </header>
        {children}
      </section>
    </div>
  )
}

export function Loading({ label = 'Loading your workspace…' }: { label?: string }) {
  return <div className="flex min-h-[45vh] flex-col items-center justify-center gap-3 text-sm text-muted"><LoaderCircle className="animate-spin text-brand" size={28} />{label}</div>
}

export function ErrorBanner({ message }: { message: string }) {
  return <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{message}</div>
}

export function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className="flex min-h-56 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white px-6 text-center">
    <div className="mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-brand-pale text-brand"><Search size={20} /></div>
    <h3 className="font-semibold text-ink">{title}</h3>
    <p className="mt-1 max-w-sm text-sm text-muted">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block space-y-1.5 text-sm font-medium text-slate-700">{label}{children}</label>
}

export const inputClass = 'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-ink outline-none transition placeholder:text-slate-400 focus:border-brand focus:ring-4 focus:ring-brand/10'

export function StatusPill({ status }: { status: string }) {
  const styles: Record<string, string> = {
    active: 'bg-emerald-50 text-emerald-700',
    completed: 'bg-blue-50 text-blue-700',
    planning: 'bg-violet-50 text-violet-700',
    on_hold: 'bg-amber-50 text-amber-700',
    todo: 'bg-slate-100 text-slate-600',
    in_progress: 'bg-indigo-50 text-indigo-700',
    review: 'bg-amber-50 text-amber-700',
    low: 'bg-slate-100 text-slate-600',
    medium: 'bg-sky-50 text-sky-700',
    high: 'bg-orange-50 text-orange-700',
    urgent: 'bg-rose-50 text-rose-700',
    admin: 'bg-violet-50 text-violet-700',
    manager: 'bg-blue-50 text-blue-700',
    developer: 'bg-emerald-50 text-emerald-700',
  }
  const label = status.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${styles[status] ?? 'bg-slate-100 text-slate-600'}`}>{label}</span>
}
