import { NextResponse } from 'next/server'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { getAnimalsInactius } from '@/lib/db/queries/arxiu'

/**
 * GET /api/arxiu
 *
 * Retorna els animals donats de baixa, amb filtres opcionals.
 *
 * @param request - Query params: ?cerca=&motiu=&dataDes=&dataFins=
 * @returns JSON { animals: AnimalInactiu[] }, o 401/403
 *
 * @remarks Control d'accés: Admin i Veterinari (només lectura —
 * aquest mòdul és exclusivament de consulta, docs/07_modul_arxiu_historic.md,
 * secció 1). Treballador sense accés en absolut.
 * @remarks Multitenancy: delega a getAnimalsInactius, aïllada via
 * queryTenant/search_path.
 */
export const GET = withTenantContext({ rolsPermesos: ['Admin', 'Veterinari'] }, async (request, ctx) => {
  const params = request.nextUrl.searchParams
  const animals = await getAnimalsInactius(ctx, {
    cerca: params.get('cerca')?.trim() || undefined,
    motiu: params.get('motiu') || undefined,
    dataDes: params.get('dataDes') || undefined,
    dataFins: params.get('dataFins') || undefined,
  })
  return NextResponse.json({ animals })
})
