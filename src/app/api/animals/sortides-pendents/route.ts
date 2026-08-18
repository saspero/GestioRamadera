import { NextResponse } from 'next/server'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { getSortidesAbarrarPendents } from '@/lib/db/queries/baixes'

/**
 * GET /api/animals/sortides-pendents
 *
 * Retorna les sortides "Abarrar" amb el pes de sortida o algun dels
 * preus encara sense informar, per mostrar-les a la pestanya
 * Sortides de Moviment Animals amb un botó "Completar dades".
 *
 * @returns JSON { sortides: SortidaAbarrarPendent[] }, o 401/403
 *
 * @remarks Control d'accés: Admin i Veterinari, igual que la resta
 * d'endpoints de sortides/baixa.
 * @remarks Multitenancy: delega a getSortidesAbarrarPendents
 * (src/lib/db/queries/baixes.ts), aïllada via queryTenant/search_path.
 */
export const GET = withTenantContext({ rolsPermesos: ['Admin', 'Veterinari'] }, async (_request, ctx) => {
  const sortides = await getSortidesAbarrarPendents(ctx)
  return NextResponse.json({ sortides })
})
