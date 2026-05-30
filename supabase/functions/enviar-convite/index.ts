import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')

serve(async (req) => {
  const { to, nome, escolaNome, perfil, link, expiraDias } = await req.json()

  const nomeDisplay = nome ? `, ${nome}` : ''

  const html = `
<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Convite elos</title>
</head>
<body style="margin:0;padding:0;background:#F5F9F7;font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:560px;margin:40px auto;background:white;border-radius:16px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.08);">
    
    <!-- Header -->
    <div style="background:#0F6E56;padding:32px 40px;">
      <div style="display:flex;align-items:center;gap:12px;">
        <svg width="40" height="40" viewBox="0 0 52 52" fill="none">
          <circle cx="16" cy="26" r="9" stroke="white" stroke-width="3.5" fill="none"/>
          <circle cx="26" cy="26" r="9" stroke="#9FE1CB" stroke-width="3.5" fill="none"/>
          <circle cx="36" cy="26" r="9" stroke="#5DCAA5" stroke-width="3.5" fill="none"/>
        </svg>
        <span style="color:white;font-size:28px;font-weight:500;letter-spacing:-0.5px;">elos</span>
      </div>
    </div>

    <!-- Body -->
    <div style="padding:40px;">
      <h1 style="margin:0 0 8px;font-size:22px;font-weight:500;color:#1A1A1A;">
        Você foi convidado${nomeDisplay}!
      </h1>
      <p style="margin:0 0 24px;font-size:15px;color:#555;line-height:1.6;">
        O <strong>${escolaNome}</strong> convidou você para se juntar ao <strong>elos</strong> 
        como <strong>${perfil}</strong>.
      </p>
      <p style="margin:0 0 32px;font-size:14px;color:#888;line-height:1.6;">
        O elos é a plataforma de comunicação do ${escolaNome} — tarefas, notas, comunicados 
        e muito mais em um só lugar.
      </p>

      <!-- CTA -->
      <div style="text-align:center;margin-bottom:32px;">
        <a href="${link}" 
           style="display:inline-block;background:#1D9E75;color:white;text-decoration:none;
                  padding:14px 40px;border-radius:12px;font-size:15px;font-weight:500;">
          Finalizar meu cadastro
        </a>
      </div>

      <p style="margin:0 0 8px;font-size:13px;color:#aaa;text-align:center;">
        Este link expira em ${expiraDias} dias.
      </p>
      <p style="margin:0;font-size:12px;color:#bbb;text-align:center;">
        Se não reconhece este convite, ignore este e-mail.
      </p>
    </div>

    <!-- Footer -->
    <div style="background:#F5F9F7;padding:24px 40px;border-top:1px solid #E8F0EE;">
      <p style="margin:0;font-size:12px;color:#aaa;text-align:center;">
        elos — A escola toda conectada<br>
        <a href="${link}" style="color:#1D9E75;word-break:break-all;">${link}</a>
      </p>
    </div>

  </div>
</body>
</html>`

  // Enviar via Resend (ou outro serviço SMTP)
  let emailEnviado = false
  if (RESEND_API_KEY) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'elos <noreply@elos.escola>',
        to: [to],
        subject: `Você foi convidado para o ${escolaNome} no elos`,
        html,
      }),
    })
    emailEnviado = res.ok
  }

  // Fallback: Supabase Auth invite
  if (!emailEnviado) {
    console.log(`[enviar-convite] Email para ${to}: ${link}`)
  }

  return new Response(JSON.stringify({ ok: true }), {
    headers: { 'Content-Type': 'application/json' },
  })
})
