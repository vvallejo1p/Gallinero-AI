import { createClient } from '@supabase/supabase-js'
import { NextRequest } from 'next/server'
export async function POST(req: NextRequest) {
  const body = await req.json()
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
  const { data, error } = await supabase
    .from('alerts')
    .insert([{
      timestamp: body.timestamp ?? new Date().toISOString(),
      class: body.class,
      confidence: body.confidence,
      is_threat: body.is_threat ?? true
    }])
    .select()
    .single()
  if (error) return Response.json({ error: error.message }, { status: 500 })
  return Response.json({ ok: true, alert: data }, { status: 201 })
}
