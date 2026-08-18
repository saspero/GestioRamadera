import { SignJWT, jwtVerify, type JWTPayload } from 'jose'
import { randomUUID } from 'crypto'

if (!process.env.JWT_SECRET) {
  throw new Error('Variable d\'entorn JWT_SECRET no definida')
}

const JWT_SECRET = new TextEncoder().encode(process.env.JWT_SECRET)
const ACCESS_EXPIRY  = (process.env.JWT_ACCESS_EXPIRY  ?? '1h')  as `${number}${'h'|'m'|'d'}`
const REFRESH_EXPIRY = (process.env.JWT_REFRESH_EXPIRY ?? '30d') as `${number}${'h'|'m'|'d'}`

export type AccessTokenPayload = JWTPayload & {
  sub:          string   // userId
  tenantId:     number
  tenantSchema: string
  rol:          'Admin' | 'Veterinari' | 'Treballador'
}

export type RefreshTokenPayload = JWTPayload & {
  sub:  string   // userId
  type: 'refresh'
  jti:  string
}

export type RefreshTokenResult = {
  token: string
  jti: string
  expiresAt: Date
}

/**
 * Converteix un valor tipus "30d"/"1h"/"15m" en una data absoluta a
 * partir d'ara. Reutilitzat per calcular `expires_at` a
 * public.refresh_tokens en sincronia amb la caducitat real del JWT.
 */
function expiryToDate(expiry: string): Date {
  const match = /^(\d+)([hmd])$/.exec(expiry)
  if (!match) {
    throw new Error(`Format d'expiració invàlid: ${expiry}`)
  }
  const value = Number(match[1])
  const unitMs = match[2] === 'h' ? 3_600_000 : match[2] === 'd' ? 86_400_000 : 60_000
  return new Date(Date.now() + value * unitMs)
}

/**
 * Genera un access token JWT amb el context de l'usuari i el tenant.
 * Caducitat: 1 hora (configurable via JWT_ACCESS_EXPIRY).
 */
export async function signAccessToken(payload: Omit<AccessTokenPayload, 'iat' | 'exp'>): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(ACCESS_EXPIRY)
    .sign(JWT_SECRET)
}

/**
 * Genera un refresh token JWT amb un `jti` únic.
 * Caducitat: 30 dies (configurable via JWT_REFRESH_EXPIRY).
 *
 * @remarks El `jti` es desa a public.refresh_tokens (vegeu
 * src/lib/auth/refreshTokens.ts) perquè la revocació sigui real: un
 * JWT purament stateless no es pot invalidar abans de caducar, per
 * això cada token es correspon amb una fila revocable a la BD.
 */
export async function signRefreshToken(userId: number): Promise<RefreshTokenResult> {
  const jti = randomUUID()
  const expiresAt = expiryToDate(REFRESH_EXPIRY)
  const token = await new SignJWT({ sub: String(userId), type: 'refresh' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setJti(jti)
    .setExpirationTime(REFRESH_EXPIRY)
    .sign(JWT_SECRET)
  return { token, jti, expiresAt }
}

/**
 * Verifica i retorna el payload d'un access token.
 * Llança excepció si el token és invàlid o ha caducat.
 */
export async function verifyAccessToken(token: string): Promise<AccessTokenPayload> {
  const { payload } = await jwtVerify(token, JWT_SECRET)
  return payload as AccessTokenPayload
}

/**
 * Verifica i retorna el payload d'un refresh token.
 * NOMÉS verifica signatura/caducitat/tipus — la revocació real
 * (jti a public.refresh_tokens) s'ha de comprovar per separat amb
 * getRefreshTokenRow() abans de confiar en aquest token.
 */
export async function verifyRefreshToken(token: string): Promise<RefreshTokenPayload> {
  const { payload } = await jwtVerify(token, JWT_SECRET)
  if (payload['type'] !== 'refresh') {
    throw new Error('Token tipus incorrecte')
  }
  return payload as RefreshTokenPayload
}
