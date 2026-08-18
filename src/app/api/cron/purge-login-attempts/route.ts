import { NextRequest, NextResponse } from 'next/server'
import { timingSafeEqual } from 'crypto'
import { queryPublic } from '@/lib/db/client'

/**
 * Endpoint cridat per Vercel Cron (vegeu vercel.json) un cop al dia.
 * Purga els registres de login_attempts de més de 48 hores i els
 * refresh tokens ja caducats/revocats (public.refresh_tokens).
 *
 * Protegit amb CRON_SECRET perquè només Vercel el pugui invocar.
 *
 * @remarks FIX (agost 2026): comparació anterior (`!==` entre
 * strings) no és timing-safe, i si CRON_SECRET no estigués definit
 * en algun entorn, el valor esperat esdevenia el literal
 * "Bearer undefined" — trivialment endevinable. Ara es falla
 * explícitament si falta la variable, i la comparació és
 * constant-time via crypto.timingSafeEqual.
 */
export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret) {
    console.error('[GET /api/cron/purge-login-attempts] CRON_SECRET no definit')
    return NextResponse.json({ error: 'No autoritzat' }, { status: 401 })
  }

  const authHeader = request.headers.get('authorization') ?? ''
  const esperat = `Bearer ${cronSecret}`
  const authBuf = Buffer.from(authHeader)
  const esperatBuf = Buffer.from(esperat)
  const autoritzat =
    authBuf.length === esperatBuf.length && timingSafeEqual(authBuf, esperatBuf)

  if (!autoritzat) {
    return NextResponse.json({ error: 'No autoritzat' }, { status: 401 })
  }

  try {
    const [loginAttempts, refreshTokens] = await Promise.all([
      queryPublic<{ fn_purgar_login_attempts: number }>(
        `SELECT public.fn_purgar_login_attempts()`
      ),
      queryPublic<{ fn_purgar_refresh_tokens: number }>(
        `SELECT public.fn_purgar_refresh_tokens()`
      ),
    ])

    return NextResponse.json({
      ok: true,
      loginAttemptsEsborrats: loginAttempts[0]?.fn_purgar_login_attempts ?? 0,
      refreshTokensEsborrats: refreshTokens[0]?.fn_purgar_refresh_tokens ?? 0,
    })
  } catch (error) {
    console.error('[GET /api/cron/purge-login-attempts]', error)
    return NextResponse.json({ error: 'Error intern' }, { status: 500 })
  }
}
