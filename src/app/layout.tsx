import type { Metadata, Viewport } from 'next'
import './globals.css'
import { RegistrarServiceWorker } from '@/components/shared/RegistrarServiceWorker'

export const metadata: Metadata = {
  title: {
    default: 'Gestió Ramadera',
    template: '%s | Gestió Ramadera',
  },
  description: 'Plataforma de gestió integral d\'explotacions bovines',
  // PWA — no indexar (aplicació privada de gestió)
  robots: { index: false, follow: false },
  // PWA (agost 2026, FIX): abans no hi havia cap enllaç al manifest
  // ni a la icona — el manifest.json existia a public/ però el
  // navegador mai el descarregava, així que l'app no era instal·lable
  // de veritat tot i tenir l'aparença de ser-ho.
  manifest: '/manifest.json',
  icons: { icon: '/icon.svg', apple: '/icon.svg' },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1, // Evita zoom accidental a peu de granja
  themeColor: '#16a34a',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="ca">
      <body>
        <RegistrarServiceWorker />
        {children}
      </body>
    </html>
  )
}
