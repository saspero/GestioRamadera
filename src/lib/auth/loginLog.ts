import { queryPublic } from '@/lib/db/client'

const IPINFO_BASE_URL = 'https://ipinfo.io'
const TIMEOUT_MS = 3_000

export type GeoInfo = {
  pais: string | null
  regio: string | null
  ciutat: string | null
  latitud: number | null
  longitud: number | null
}

const GEO_BUIT: GeoInfo = {
  pais: null,
  regio: null,
  ciutat: null,
  latitud: null,
  longitud: null,
}

/**
 * Detecta IPs privades/de loopback (RFC 1918 + localhost), on no té
 * sentit cridar un servei de geolocalització pública — sempre
 * respondria buit o amb error. Estalvia la crida de xarxa en
 * desenvolupament local i darrere de proxies interns.
 */
function esIpPrivada(ip: string): boolean {
  return (
    ip === '0.0.0.0' ||
    ip === '::1' ||
    ip.startsWith('127.') ||
    ip.startsWith('10.') ||
    ip.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)
  )
}

/**
 * Geolocalitza una IP amb ipinfo.io (crida servidor-a-servidor, HTTPS,
 * sense API key per a l'ús bàsic — admet un token opcional via
 * IPINFO_TOKEN per a més quota).
 *
 * @remarks Falla SEMPRE en silenci: qualsevol error de xarxa, timeout,
 * resposta inesperada o IP no geolocalitzable retorna camps null en
 * lloc de llançar. La geolocalització és una millora informativa, mai
 * ha de poder trencar el registre d'un intent de login.
 */
export async function geolocalitzarIp(ip: string | null): Promise<GeoInfo> {
  if (!ip || esIpPrivada(ip)) {
    return GEO_BUIT
  }

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS)

  try {
    const token = process.env.IPINFO_TOKEN
    const url = `${IPINFO_BASE_URL}/${encodeURIComponent(ip)}/json${token ? `?token=${token}` : ''}`
    const res = await fetch(url, { signal: controller.signal })
    if (!res.ok) {
      return GEO_BUIT
    }

    const data = (await res.json()) as {
      country?: string
      region?: string
      city?: string
      loc?: string // format "lat,lon"
      bogon?: boolean
    }

    // "bogon" = IP reservada/no encaminable segons ipinfo.io — no dona
    // ubicació real encara que la resposta HTTP sigui 200.
    if (data.bogon) {
      return GEO_BUIT
    }

    const [latText, lonText] = (data.loc ?? '').split(',')
    const latitud = latText ? Number(latText) : NaN
    const longitud = lonText ? Number(lonText) : NaN

    return {
      pais: data.country ?? null,
      regio: data.region ?? null,
      ciutat: data.city ?? null,
      latitud: Number.isFinite(latitud) ? latitud : null,
      longitud: Number.isFinite(longitud) ? longitud : null,
    }
  } catch {
    // Timeout (AbortError), DNS/xarxa avall, JSON invàlid... qualsevol
    // motiu: es desa l'intent igualment, només sense geolocalització.
    return GEO_BUIT
  } finally {
    clearTimeout(timeoutId)
  }
}

/**
 * Registra un intent de login a public.login_log — registre PERMANENT
 * (sense purga), diferent de public.login_attempts (rate limiting
 * tècnic, vida curta) i complementari a public.audit_log (auditoria
 * legal genèrica). Pensat per cridar-se dins `after()` perquè la
 * geolocalització no bloquegi la resposta de login.
 *
 * @remarks No llança mai — un error aquí (BD momentàniament caiguda,
 * etc.) no ha de poder afectar el login en si, que ja ha respost al
 * client abans que aquesta funció s'executi.
 */
export async function registrarLoginLog(params: {
  email: string
  ip: string | null
  userAgent: string | null
  exit: boolean
}): Promise<void> {
  try {
    const geo = await geolocalitzarIp(params.ip)
    const ipPerDesar = params.ip && params.ip !== '0.0.0.0' ? params.ip : null

    await queryPublic(
      `INSERT INTO public.login_log
        (email, ip, user_agent, pais, regio, ciutat, latitud, longitud, exit)
       VALUES ($1, $2::inet, $3, $4, $5, $6, $7, $8, $9)`,
      [
        params.email,
        ipPerDesar,
        params.userAgent,
        geo.pais,
        geo.regio,
        geo.ciutat,
        geo.latitud,
        geo.longitud,
        params.exit,
      ]
    )
  } catch (error) {
    console.error('[registrarLoginLog]', error)
  }
}
