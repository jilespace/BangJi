import {createClient} from 'jsr:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', {headers: corsHeaders})
  }

  try {
    const {credential_id} = await req.json()
    if (!credential_id || typeof credential_id !== 'string') {
      return new Response(JSON.stringify({error: 'credential_id required'}), {
        status: 400,
        headers: {...corsHeaders, 'Content-Type': 'application/json'}
      })
    }

    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )

    const email = `anon_${credential_id}@miaoda.com`

    // Look up existing mapping
    const {data: mapRow} = await supabaseAdmin
      .from('anon_credential_map')
      .select('auth_uid')
      .eq('credential_id', credential_id)
      .maybeSingle()

    let authUid: string | null = mapRow?.auth_uid ?? null

    if (!authUid) {
      // Create a new user
      const {data: created, error: createErr} = await supabaseAdmin.auth.admin.createUser({
        email,
        password: crypto.randomUUID(),
        email_confirm: true
      })
      if (createErr || !created?.user) {
        throw new Error(createErr?.message || 'createUser failed')
      }
      authUid = created.user.id
      const {error: insertErr} = await supabaseAdmin
        .from('anon_credential_map')
        .insert({credential_id, auth_uid: authUid})
      if (insertErr) {
        throw new Error(insertErr.message)
      }
    }

    // Generate a magiclink token for the user
    const {data: linkData, error: linkErr} = await supabaseAdmin.auth.admin.generateLink({
      type: 'magiclink',
      email
    })
    if (linkErr || !linkData?.properties?.hashed_token) {
      throw new Error(linkErr?.message || 'generateLink failed')
    }

    return new Response(JSON.stringify({hashed_token: linkData.properties.hashed_token}), {
      headers: {...corsHeaders, 'Content-Type': 'application/json'}
    })
  } catch (e) {
    return new Response(JSON.stringify({error: (e as Error).message}), {
      status: 500,
      headers: {...corsHeaders, 'Content-Type': 'application/json'}
    })
  }
})