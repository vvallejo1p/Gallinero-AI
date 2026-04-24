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
  if (body.is_threat) {
    try {
      const twilio = require('twilio')(
        process.env.TWILIO_ACCOUNT_SID,
        process.env.TWILIO_AUTH_TOKEN
      )
      await twilio.messages.create({
        body: `🚨 ALERTA GALLINERO: ${body.class} detectado con ${Math.round(body.confidence * 100)}% de confianza. ${new Date().toLocaleTimeString('es-MX')}`,
        messagingServiceSid: process.env.TWILIO_MESSAGING_SERVICE_SID,
        to: process.env.TWILIO_TO_NUMBER
      })
    } catch (smsError) {
      console.error('SMS failed:', smsError)
    }
  }
  return Response.json({ ok: true, alert: data }, { status: 201 })
}
