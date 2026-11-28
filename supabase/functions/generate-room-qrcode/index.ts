import {createClient} from 'jsr:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {...corsHeaders, 'Content-Type': 'application/json'}
  })
}

async function getAccessToken(appId: string, appSecret: string): Promise<string> {
  const url = `https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=${appId}&secret=${appSecret}`
  const res = await fetch(url)
  const data = await res.json()
  if (!data.access_token) {
    throw new Error(`get access_token failed: ${JSON.stringify(data)}`)
  }
  return data.access_token as string
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', {headers: corsHeaders})
  }

  try {
    const {room_code} = await req.json()
    if (!room_code || typeof room_code !== 'string') {
      return json({error: 'room_code required'}, 400)
    }

    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )

    // 命中缓存：房间已生成过小程序码
    const {data: room} = await supabaseAdmin
      .from('rooms')
      .select('qrcode_url')
      .eq('room_code', room_code)
      .maybeSingle()
    if (room?.qrcode_url) {
      return json({url: room.qrcode_url})
    }

    const appId = Deno.env.get('WECHAT_MINIPROGRAM_LOGIN_APP_ID')
    const appSecret = Deno.env.get('WECHAT_MINIPROGRAM_LOGIN_APP_SECRET')
    if (!appId || !appSecret) {
      throw new Error('wechat credentials not configured')
    }

    const accessToken = await getAccessToken(appId, appSecret)
    const wxRes = await fetch(
      `https://api.weixin.qq.com/wxa/getwxacodeunlimit?access_token=${accessToken}`,
      {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          scene: `r=${room_code}`,
          page: 'pages/join/index',
          check_path: false,
          env_version: 'release',
          width: 430
        })
      }
    )

    const contentType = wxRes.headers.get('content-type') || ''
    if (!contentType.includes('image')) {
      const errData = await wxRes.json().catch(() => ({}))
      throw new Error(`getwxacodeunlimit error: ${JSON.stringify(errData)}`)
    }

    const pngBuffer = new Uint8Array(await wxRes.arrayBuffer())
    const filename = `${room_code}.png`
    const {error: uploadErr} = await supabaseAdmin.storage
      .from('room-qrcodes')
      .upload(filename, pngBuffer, {contentType: 'image/png', upsert: true})
    if (uploadErr) {
      throw new Error(uploadErr.message)
    }

    const {data} = supabaseAdmin.storage.from('room-qrcodes').getPublicUrl(filename)

    // 缓存到房间记录，供同房间永久复用
    await supabaseAdmin.from('rooms').update({qrcode_url: data.publicUrl}).eq('room_code', room_code)

    return json({url: data.publicUrl})
  } catch (e) {
    return json({error: (e as Error).message}, 500)
  }
})