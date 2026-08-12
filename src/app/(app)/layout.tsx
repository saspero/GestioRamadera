import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth/session'
import { queryPublic, type TenantContext } from '@/lib/db/client'
import { getTimeoutInactivitatEfectiu } from '@/lib/db/queries/configuracio'
import { AppShell } from '@/components/layout/AppShell'
import type { Rol } from '@/types/db'

type UsuariNom = { nom: string }

/**
 * Layout arrel de totes les rutes protegides (grup de rutes `(app)`).
 *
 * Aquest layout és un Server Component: llegeix la sessió directament
 * de les cookies (sense passar per fetch), en resol el nom de l'usuari
 * a la base de dades, i delega tota la interactivitat (Sidebar
 * collapsable, refresc automàtic) a AppShell, que és un Client Component.
 *
 * @param children - Contingut de la pàgina concreta que es renderitza
 * dins de l'àrea protegida (injectat automàticament per Next.js App Router)
 * @returns Layout amb Sidebar + Header + contingut, o redirecció a /login
 * si no hi ha sessió vàlida
 *
 * @remarks Control d'accés: el middleware (src/middleware.ts) ja bloqueja
 * l'accés sense JWT vàlid abans que aquest layout s'executi. Aquesta
 * comprovació getSession() és una segona capa de defensa pròpia del
 * Server Component, per si el layout es renderitzés en un context on
 * el middleware no s'hagués aplicat (per exemple, en tests o rendering
 * intern de Next.js). El rol de l'usuari (session.rol) prové del JWT
 * signat pel backend i no és manipulable pel client.
 *
 * @remarks Multitenancy: la resolució del nom d'usuari usa només el
 * schema public (queryPublic). El timeout d'inactivitat efectiu
 * (getTimeoutInactivitatEfectiu) és l'única dada pròpia del tenant que
 * es consulta aquí (queryTenant) — excepció deliberada al criteri
 * general de "cap dada de tenant al layout arrel", pel mateix motiu
 * que `rol`/`nom`: cal disponible al primer render per a AppShell, sense
 * flaix d'estat de càrrega. La resta de dades de cada tenant es
 * carreguen dins de cada pàgina/API Route amb queryTenant() i el
 * search_path corresponent al tenantSchema de la sessió.
 */
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await getSession()

  if (!session) {
    redirect('/login')
  }

  const ctx: TenantContext = {
    userId: Number(session.sub),
    tenantSchema: session.tenantSchema,
    rol: session.rol as Rol,
  }

  const [rows, timeoutInactivitatMinuts] = await Promise.all([
    queryPublic<UsuariNom>(`SELECT nom FROM public.users WHERE id = $1`, [ctx.userId]),
    getTimeoutInactivitatEfectiu(ctx),
  ])

  const nom = rows[0]?.nom ?? 'Usuari'
  const rol = session.rol as Rol

  return (
    <AppShell rol={rol} nom={nom} timeoutInactivitatMinuts={timeoutInactivitatMinuts}>
      {children}
    </AppShell>
  )
}
