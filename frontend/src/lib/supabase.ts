import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey)

export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder-anon-key',
)

export function requireSupabaseConfig() {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local.')
  }
}

export function getSupabaseErrorMessage(error: unknown) {
  const message = error instanceof Error
    ? error.message
    : typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string'
      ? error.message
      : ''

  if (/email.*rate limit|rate limit.*email/i.test(message)) {
    return 'Supabase temporarily limited confirmation emails after repeated signup attempts. Check Authentication → Users for your account first. If it is not there, wait for the email limit to reset, or disable email confirmation temporarily for local development.'
  }
  if (/failed to fetch|networkerror|network request failed|load failed/i.test(message)) {
    return 'TeamFlow cannot reach your Supabase project. Verify VITE_SUPABASE_URL in .env.local is the Project URL from Supabase Settings → API, confirm the project is active, then restart the Vite server.'
  }
  return message || 'The Supabase request failed. Please try again.'
}
