'use client'

import { useState } from 'react'
import { Sidebar } from './Sidebar'
import { Header } from './Header'
import { useAutoRefresh } from '@/hooks/useAutoRefresh'
import { useInactivityLogout } from '@/hooks/useInactivityLogout'
import { SessioProvider } from '@/lib/session/SessioContext'
import { QueryProvider } from '@/lib/query/QueryProvider'
import { Toaster } from '@/components/ui/Toaster'
import type { Rol } from '@/types/db'

/**
 * Propietats del component AppShell.
 */
type AppShellProps = {
  /** Rol de l'usuari autenticat (llegit al servidor a partir del JWT) */
  rol: Rol
  /** Nom de l'usuari autenticat */
  nom: string
  /** Minuts d'inactivitat abans de desconnectar, ja resolt al servidor (override propi o general del tenant). 0 = desactivat. */
  timeoutInactivitatMinuts: number
  /** Contingut de la pàgina actual */
  children: React.ReactNode
}

/**
 * Estructura visual principal de l'àrea protegida de l'aplicació.
 *
 * Orquestra el Sidebar (navegació), el Header (només mòbil, amb
 * botó hamburguesa) i el contingut de cada pàgina. Gestiona l'estat
 * d'obert/tancat del Sidebar en vista mòbil.
 *
 * També activa el refresc automàtic del JWT en segon pla mitjançant
 * useAutoRefresh() (veure docs/11_arquitectura_nextjs.md, secció 5.5),
 * i la desconnexió automàtica per inactivitat mitjançant
 * useInactivityLogout() (src/hooks/useInactivityLogout.ts).
 *
 * @param props - Vegeu {@link AppShellProps}
 * @returns Estructura completa amb Sidebar + Header + contingut
 *
 * @remarks Multitenancy: aquest component no toca dades de cap tenant
 * directament; només rep `rol` i `nom`, ja resolts pel Server Component
 * pare (src/app/(app)/layout.tsx) a partir de la sessió JWT. Cap dada
 * de BD es llegeix aquí — les pàgines filles (children) són les
 * responsables de cridar queryTenant() amb el seu propi search_path.
 * @remarks Exposa `rol` i `nom` a totes les pàgines filles via
 * SessioProvider (src/lib/session/SessioContext.tsx), evitant que
 * cada pàgina hagi de fer una petició pròpia només per conèixer el rol.
 * @remarks QueryProvider (src/lib/query/QueryProvider.tsx) es munta
 * aquí, envoltant tota l'àrea protegida, perquè els mòduls migrats a
 * React Query (a partir del proper lliurament) puguin fer servir
 * useQuery/useMutation des de qualsevol pàgina filla.
 * @remarks Toaster (src/components/ui/Toaster.tsx) es munta un únic
 * cop aquí — les notificacions es criden des de qualsevol component
 * fill amb toastExit()/toastError() (src/lib/toast/toastHelpers.ts)
 * sense necessitat de tornar a muntar el contenidor.
 */
export function AppShell({ rol, nom, timeoutInactivitatMinuts, children }: AppShellProps) {
  const [sidebarObert, setSidebarObert] = useState(false)

  useAutoRefresh()
  useInactivityLogout(timeoutInactivitatMinuts)

  return (
    <QueryProvider>
      <div className="min-h-screen flex">
        <Sidebar
          rol={rol}
          nom={nom}
          obertMobil={sidebarObert}
          onTancarMobil={() => setSidebarObert(false)}
        />

        <div className="flex-1 flex flex-col min-w-0">
          <Header onObrirMenu={() => setSidebarObert(true)} />
          <main className="flex-1 p-4 md:p-6 overflow-x-hidden">
            <SessioProvider value={{ rol, nom }}>{children}</SessioProvider>
          </main>
        </div>
      </div>
      <Toaster />
    </QueryProvider>
  )
}
