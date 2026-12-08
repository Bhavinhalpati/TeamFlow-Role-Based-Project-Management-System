import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return Response.json({ error: 'Method not allowed.' }, { status: 405, headers: corsHeaders })

  const authorization = request.headers.get('Authorization')
  const token = authorization?.replace(/^Bearer\s+/i, '')
  if (!token) return Response.json({ error: 'Authentication required.' }, { status: 401, headers: corsHeaders })

  let input: { email?: string; full_name?: string }
  try {
    input = await request.json()
  } catch {
    return Response.json({ error: 'A valid JSON body is required.' }, { status: 400, headers: corsHeaders })
  }
  const email = input.email?.trim().toLowerCase()
  const fullName = input.full_name?.trim()
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Response.json({ error: 'Enter a valid email address.' }, { status: 400, headers: corsHeaders })
  }
  if (!fullName || fullName.length > 100) {
    return Response.json({ error: 'Full name must be between 1 and 100 characters.' }, { status: 400, headers: corsHeaders })
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.error('Invite function is missing Supabase environment variables.')
    return Response.json({ error: 'User invitations are not configured.' }, { status: 500, headers: corsHeaders })
  }

  const userClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: `Bearer ${token}` } } })
  const { data: { user }, error: authError } = await userClient.auth.getUser(token)
  if (authError || !user) return Response.json({ error: 'Your session is invalid or expired.' }, { status: 401, headers: corsHeaders })

  const adminClient = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: caller, error: roleError } = await adminClient.from('profiles').select('role').eq('id', user.id).maybeSingle()
  if (roleError) {
    console.error('Unable to verify invitation permissions:', roleError.message)
    return Response.json({ error: 'Unable to verify administrative access.' }, { status: 500, headers: corsHeaders })
  }
  if (caller?.role !== 'admin') return Response.json({ error: 'Only administrators can invite users.' }, { status: 403, headers: corsHeaders })

  const { error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email, { data: { full_name: fullName } })
  if (inviteError) return Response.json({ error: inviteError.message }, { status: 400, headers: corsHeaders })
  return Response.json({ message: 'Invitation sent. The new user will join as a developer.' }, { status: 200, headers: corsHeaders })
})
