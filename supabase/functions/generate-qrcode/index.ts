import QRCode from 'npm:qrcode'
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
    const {text} = await req.json()
    if (!text || typeof text !== 'string') {
      return new Response(JSON.stringify({error: 'text required'}), {
        status: 400,
        headers: {...corsHeaders, 'Content-Type': 'application/json'}
      })
    }

    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )

    const pngBuffer = await QRCode.toBuffer(text, {type: 'png', width: 320, margin: 1})
    const filename = `${crypto.randomUUID()}.png`
    const {error: uploadErr} = await supabaseAdmin.storage
      .from('qrcodes')
      .upload(filename, pngBuffer, {contentType: 'image/png'})
    if (uploadErr) {
      throw new Error(uploadErr.message)
    }
    const {data} = supabaseAdmin.storage.from('qrcodes').getPublicUrl(filename)

    return new Response(JSON.stringify({url: data.publicUrl}), {
      headers: {...corsHeaders, 'Content-Type': 'application/json'}
    })
  } catch (e) {
    return new Response(JSON.stringify({error: (e as Error).message}), {
      status: 500,
      headers: {...corsHeaders, 'Content-Type': 'application/json'}
    })
  }
})