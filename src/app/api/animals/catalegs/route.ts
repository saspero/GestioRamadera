import { NextResponse } from 'next/server'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { getRacesCataleg, getLots, getCorts, getZonesNau } from '@/lib/db/queries/animals'

/**
 * GET /api/animals/catalegs
 *
 * Retorna els catàlegs necessaris per als desplegables d'assignació
 * base de l'alta massiva i individual: races, lots existents, naus i corts.
 *
 * @returns JSON { races, lots, zones, corts }, o 401/403 segons correspongui
 *
 * @remarks Control d'accés: Admin i Veterinari (docs/08_modul_llistat_actius.md,
 * secció "Rols amb accés" — ampliat per cobrir també l'alta individual,
 * que Veterinari pot fer des de la versió 1.3.0 del mòdul).
 * @remarks `zones` afegit (agost 2026) perquè l'assignació d'animals
 * ja no exigeix triar una cort concreta — n'hi ha prou amb la nau.
 * @remarks Multitenancy: delega a getRacesCataleg/getLots/getCorts/getZonesNau
 * (src/lib/db/queries/animals.ts), aïllades via queryTenant/search_path.
 */
export const GET = withTenantContext({ rolsPermesos: ['Admin', 'Veterinari'] }, async (_request, ctx) => {
  const [races, lots, zones, corts] = await Promise.all([
    getRacesCataleg(ctx),
    getLots(ctx),
    getZonesNau(ctx),
    getCorts(ctx),
  ])
  return NextResponse.json({ races, lots, zones, corts })
})
