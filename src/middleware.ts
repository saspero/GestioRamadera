import { NextRequest, NextResponse } from 'next/server'
import { jwtVerify } from 'jose'
import type { AccessTokenPayload } from '@/lib/auth/jwt'

// Rutes accessibles sense autenticació
const PUBLIC_ROUTES = [
  '/login',
  '/api/auth/login',
  // PWA (agost 2026): han de ser servibles sense sessió vàlida — el
  // navegador els demana per determinar instal·labilitat, i el
  // service worker els precarrega, abans que hi hagi cap login.
  // Sense això, es redirigien a /login i trencaven el manifest/SW.
  '/manifest.json',
  '/sw.js',
  '/offline',
  // Vercel Cron no envia cap cookie de sessió: aquestes rutes es
  // protegeixen elles mateixes amb CRON_SECRET.
  '/api/cron/',
]

const JWT_SECRET = new TextEncoder().encode(process.env.JWT_SECRET)

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Deixar passar les rutes públiques
  if (PUBLIC_ROUTES.some(route => pathname.startsWith(route))) {
    return NextResponse.next()
  }

  // Llegir el token de la cookie HttpOnly
  const token = request.cookies.get('access_token')?.value

  if (!token) {
    // Redirigir al login si és una pàgina, o retornar 401 si és una API
    if (pathname.startsWith('/api/')) {
      return NextResponse.json(
        { error: 'No autenticat' },
        { status: 401 }
      )
    }
    return NextResponse.redirect(new URL('/login', request.url))
  }

  try {
    const { payload } = await jwtVerify(token, JWT_SECRET)
    const session = payload as AccessTokenPayload

    // Propagar el context de sessió a les API Routes via capçaleres internes
    // (NOMÉS cap a la petició — mai com a capçaleres de resposta, per no
    // exposar dades internes com l'schema del tenant al client).
    const requestHeaders = new Headers(request.headers)
    requestHeaders.set('x-user-id',       String(session.sub))
    requestHeaders.set('x-tenant-id',     String(session.tenantId))
    requestHeaders.set('x-tenant-schema', session.tenantSchema)
    requestHeaders.set('x-user-rol',      session.rol)

    const response = NextResponse.next({ request: { headers: requestHeaders } })

    // Si al token li queden menys de 5 minuts, avisem el client perquè
    // llenci un refresh en segon pla (veure src/hooks/useAutoRefresh.ts).
    // No bloquegem la petició actual — només afegim un senyal.
    const araEnSegons = Math.floor(Date.now() / 1000)
    const segonsRestants = (session.exp ?? 0) - araEnSegons
    if (segonsRestants < 5 * 60) {
      response.headers.set('x-token-refresh-suggested', 'true')
    }

    return response

  } catch {
    // Token expirat o invàlid
    if (pathname.startsWith('/api/')) {
      return NextResponse.json(
        { error: 'Sessió expirada', code: 'TOKEN_EXPIRED' },
        { status: 401 }
      )
    }
    const response = NextResponse.redirect(new URL('/login', request.url))
    // Eliminar cookies invàlides
    response.cookies.delete('access_token')
    response.cookies.delete('refresh_token')
    return response
  }
}

export const config = {
  // Excloure fitxers estàtics i recursos de Next.js
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.png$|.*\\.svg$).*)',
  ],
}
