import { NextResponse } from 'next/server'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { getEstocComplet } from '@/lib/db/queries/logistica'

/**
 * GET /api/logistica/estoc
 *
 * Retorna l'estoc de tots els magatzems i sitges (actius i
 * deshabilitats), per a la pantalla de Control d'Estoc.
 *
 * @param request - Petició entrant
 * @returns JSON { estoc: EstocMagatzemComplet[] }, o 401/403
 *
 * @remarks Control d'accés: Admin i Treballador. Veterinari sense
 * accés (docs/09_modul_logistica_farratges.md, secció 1).
 * @remarks Multitenancy: delega a getEstocComplet
 * (src/lib/db/queries/logistica.ts), aïllada via queryTenant/search_path.
 */
export const GET = withTenantContext({ rolsPermesos: ['Admin', 'Treballador'] }, async (_request, ctx) => {
  const estoc = await getEstocComplet(ctx)
  return NextResponse.json({ estoc })
})
