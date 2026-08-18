import type { NextConfig } from 'next'

/**
 * 'unsafe-eval' només cal en desenvolupament (HMR/react-refresh del
 * dev server de Next.js l'usen internament). El build de producció
 * no l'necessita — treure'l aquí redueix la superfície d'un XSS
 * hipotètic sense afectar cap funcionalitat real.
 * @remarks 'unsafe-inline' es manté (script i style) perquè eliminar-lo
 * requeriria CSP basada en nonces per request (afecta el bootstrap
 * intern de Next.js i els estils inline dinàmics, p. ex. barres de
 * capacitat amb `style={{ width: ... }}`) — fora d'abast d'aquest fix.
 */
const isDev = process.env.NODE_ENV !== 'production'

const securityHeaders = [
  { key: 'X-DNS-Prefetch-Control',  value: 'on' },
  { key: 'X-Frame-Options',         value: 'DENY' },
  { key: 'X-Content-Type-Options',  value: 'nosniff' },
  { key: 'Referrer-Policy',         value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy',      value: 'camera=(), microphone=(), geolocation=()' },
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains; preload',
  },
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      `script-src 'self'${isDev ? " 'unsafe-eval'" : ''} 'unsafe-inline'`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self'",
      "connect-src 'self'",
      "frame-ancestors 'none'",
    ].join('; '),
  },
]

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: securityHeaders,
      },
      {
        // PWA (agost 2026): sense això, el navegador pot quedar-se
        // servint una versió antiga de sw.js des de la seva pròpia
        // memòria cau HTTP i mai arribar a comprovar-ne una de nova.
        source: '/sw.js',
        headers: [{ key: 'Cache-Control', value: 'no-cache' }],
      },
    ]
  },
}

export default nextConfig
