import { NextResponse } from 'next/server'
import { queryPublic } from '@/lib/db/client'
import { verifyRefreshToken, signAccessToken, signRefreshToken } from '@/lib/auth/jwt'
import { setSessionCookies, clearSessionCookies } from '@/lib/auth/session'
import {
  desarRefreshToken,
  getRefreshTokenRow,
  revocarRefreshToken,
  revocarTotsRefreshTokensUsuari,
} from '@/lib/auth/refreshTokens'
import { cookies } from 'next/headers'
import type { User } from '@/types/db'

type UserRow = User & { tenantSchema: string; tenantId: number }

/**
 * Renova l'access token a partir d'un refresh token vàlid.
 * Es crida automàticament pel client quan l'access token està a punt
 * de caducar (vegeu src/hooks/useAutoRefresh.ts).
 *
 * Rotació de refresh token: cada renovació emet un refresh token NOU
 * i revoca l'anterior (public.refresh_tokens.revoked_at) — el vell
 * deixa de ser vàlid immediatament, no només "en teoria" com passava
 * quan la revocació no existia i el JWT vell seguia sent acceptat
 * fins a la seva pròpia caducitat de 30 dies.
 *
 * Detecció de reutilització: si arriba un refresh token que ja consta
 * com a revocat a la BD, es tracta com a senyal de robatori/replay i
 * es revoquen TOTS els refresh tokens actius de l'usuari.
 */
export async function POST() {
  try {
    const cookieStore = await cookies()
    const refreshToken = cookieStore.get('refresh_token')?.value

    if (!refreshToken) {
      return NextResponse.json({ error: 'No hi ha sessió' }, { status: 401 })
    }

    // 1. Verificar signatura/caducitat/tipus del refresh token
    let payload
    try {
      payload = await verifyRefreshToken(refreshToken)
    } catch {
      await clearSessionCookies()
      return NextResponse.json(
        { error: 'Sessió expirada, cal tornar a iniciar sessió' },
        { status: 401 }
      )
    }

    const userId = Number(payload.sub)

    // 2. Comprovar l'estat de revocació real del token (jti)
    const tokenRow = await getRefreshTokenRow(payload.jti)
    if (!tokenRow || tokenRow.userId !== userId || new Date(tokenRow.expiresAt) <= new Date()) {
      await clearSessionCookies()
      return NextResponse.json(
        { error: 'Sessió expirada, cal tornar a iniciar sessió' },
        { status: 401 }
      )
    }
    if (tokenRow.revokedAt) {
      // Reutilització d'un token ja rotat/revocat: possible robatori.
      // Contenció: tanquem totes les sessions actives de l'usuari.
      await revocarTotsRefreshTokensUsuari(userId)
      await clearSessionCookies()
      return NextResponse.json(
        { error: 'Sessió invalidada per seguretat, cal tornar a iniciar sessió' },
        { status: 401 }
      )
    }

    // 3. Comprovar que l'usuari i el tenant segueixen actius
    //    (evita que un usuari desactivat pugui seguir refrescant sessió)
    const rows = await queryPublic<UserRow>(
      `SELECT
        u.id, u.tenant_id AS "tenantId", u.nom, u.email, u.rol, u.actiu,
        t.schema_name AS "tenantSchema"
       FROM public.users u
       JOIN public.tenants t ON t.id = u.tenant_id
       WHERE u.id = $1
         AND u.actiu = TRUE
         AND t.actiu = TRUE`,
      [userId]
    )

    const user = rows[0]
    if (!user) {
      await revocarRefreshToken(payload.jti)
      await clearSessionCookies()
      return NextResponse.json(
        { error: 'Usuari no disponible' },
        { status: 401 }
      )
    }

    // 4. Rotació: revocar el token usat i generar-ne un de nou
    await revocarRefreshToken(payload.jti)

    const [newAccessToken, newRefreshTokenResult] = await Promise.all([
      signAccessToken({
        sub:          String(user.id),
        tenantId:     user.tenantId,
        tenantSchema: user.tenantSchema,
        rol:          user.rol,
      }),
      signRefreshToken(user.id),
    ])
    const { token: newRefreshToken, jti: newJti, expiresAt: newExpiresAt } = newRefreshTokenResult

    await desarRefreshToken(user.id, newJti, newExpiresAt)
    await setSessionCookies(newAccessToken, newRefreshToken)

    return NextResponse.json({ ok: true })

  } catch (error) {
    console.error('[POST /api/auth/refresh]', error)
    return NextResponse.json({ error: 'Error intern' }, { status: 500 })
  }
}
