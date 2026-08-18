import { queryPublic } from '@/lib/db/client'

export type RefreshTokenRow = {
  userId: number
  revokedAt: string | null
  expiresAt: string
}

/**
 * Desa la fila corresponent a un refresh token JWT acabat d'emetre.
 * Sense aquesta fila, `getRefreshTokenRow` el tractarà com a invàlid.
 */
export async function desarRefreshToken(userId: number, jti: string, expiresAt: Date): Promise<void> {
  await queryPublic(
    `INSERT INTO public.refresh_tokens (user_id, jti, expires_at) VALUES ($1, $2, $3)`,
    [userId, jti, expiresAt]
  )
}

/**
 * Recupera l'estat d'un refresh token pel seu `jti`. Retorna null si
 * el jti no existeix a la BD (token mai emès per aquest sistema, o
 * ja purgat).
 */
export async function getRefreshTokenRow(jti: string): Promise<RefreshTokenRow | null> {
  const rows = await queryPublic<RefreshTokenRow>(
    `SELECT user_id AS "userId", revoked_at AS "revokedAt", expires_at AS "expiresAt"
     FROM public.refresh_tokens
     WHERE jti = $1`,
    [jti]
  )
  return rows[0] ?? null
}

/**
 * Revoca un únic refresh token (logout, o rotació en usar-lo).
 */
export async function revocarRefreshToken(jti: string): Promise<void> {
  await queryPublic(
    `UPDATE public.refresh_tokens SET revoked_at = NOW() WHERE jti = $1 AND revoked_at IS NULL`,
    [jti]
  )
}

/**
 * Revoca TOTS els refresh tokens actius d'un usuari.
 *
 * @remarks Cridat quan es detecta reutilització d'un token ja
 * revocat (senyal de robatori/replay) — tanca totes les sessions de
 * l'usuari com a mesura de contenció, no només la del token reutilitzat.
 */
export async function revocarTotsRefreshTokensUsuari(userId: number): Promise<void> {
  await queryPublic(
    `UPDATE public.refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`,
    [userId]
  )
}
