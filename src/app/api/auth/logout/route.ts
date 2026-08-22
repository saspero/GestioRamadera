import { NextRequest, NextResponse } from 'next/server'
import { extreureIp } from '@/lib/http/ip'
import { cookies } from 'next/headers'
import { clearSessionCookies } from '@/lib/auth/session'
import { verifyRefreshToken } from '@/lib/auth/jwt'
import { revocarRefreshToken } from '@/lib/auth/refreshTokens'
import { auditLog } from '@/lib/db/client'

/**
 * Tanca la sessió: revoca el refresh token actual (perquè no es pugui
 * seguir usant per renovar l'access token) i esborra les cookies.
 *
 * @remarks Control d'accés: docs/04_seguretat_i_rols.md §6.1 exigeix
 * una entrada LOGOUT a audit_log amb user_id informat — abans no
 * s'escrivia cap entrada.
 */
export async function POST(request: NextRequest) {
  const cookieStore = await cookies()
  const refreshToken = cookieStore.get('refresh_token')?.value

  if (refreshToken) {
    try {
      const payload = await verifyRefreshToken(refreshToken)
      await revocarRefreshToken(payload.jti)
    } catch {
      // Token ja invàlid/caducat: no hi ha res a revocar.
    }
  }

  await clearSessionCookies()

  const userId = Number(request.headers.get('x-user-id'))
  const tenantId = Number(request.headers.get('x-tenant-id'))
  if (userId && tenantId) {
    await auditLog({
      tenantId,
      userId,
      accio: 'LOGOUT',
      ipOrigen: extreureIp(request.headers),
    })
  }

  return NextResponse.json({ ok: true })
}
