import { NextResponse } from 'next/server'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { getFiltresAnimals } from '@/lib/db/queries/animals'

/**
 * GET /api/animals/filtres
 *
 * Retorna els catàlegs necessaris per als desplegables de filtre en
 * cascada (Granja → Cobert → Cort, i Lot en paral·lel) de la
 * pantalla d'Animals.
 *
 * @returns JSON { ubicacions, zones, corts, lots }, o 401
 *
 * @remarks Control d'accés: lectura oberta als 3 rols.
 * @remarks Multitenancy: delega a getFiltresAnimals
 * (src/lib/db/queries/animals.ts), aïllada via queryTenant/search_path.
 */
export const GET = withTenantContext({}, async (_request, ctx) => {
  const filtres = await getFiltresAnimals(ctx)
  return NextResponse.json(filtres)
})
