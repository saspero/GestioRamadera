/**
 * Extreu la IP real del request, tenint en compte el proxy de Vercel.
 *
 * @remarks FIX (agost 2026): abans es confiava en el PRIMER valor de
 * x-forwarded-for, que un client pot falsificar directament (Vercel
 * només hi AFEGEIX la IP real, no elimina els valors que hi arribin
 * ja posats pel client) — permetia esquivar el rate limiting per IP
 * rotant aquest header. `x-real-ip` el fixa el propi edge de Vercel a
 * partir de la connexió TCP real i el client no el pot sobreescriure,
 * així que és la font de confiança. Si no hi és, es fa servir l'ÚLTIM
 * valor de x-forwarded-for (el més proper al nostre servidor, afegit
 * per Vercel) en lloc del primer.
 */
export function extreureIp(headers: Headers): string {
  const real = headers.get('x-real-ip')
  if (real) {
    return real.trim()
  }

  const forwarded = headers.get('x-forwarded-for')
  if (forwarded) {
    const ips = forwarded.split(',').map((ip) => ip.trim()).filter(Boolean)
    if (ips.length > 0) {
      return ips[ips.length - 1]
    }
  }

  return '0.0.0.0'
}
