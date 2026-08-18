import { NextResponse } from 'next/server'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { getFitxaAnimal } from '@/lib/db/queries/animals'

/**
 * GET /api/animals/[id]
 *
 * Retorna la fitxa completa d'un animal: dades bàsiques, ubicació
 * actual, historial de pesos i historial de tractaments.
 *
 * @returns JSON FitxaAnimal, o 404 si l'animal no existeix
 *
 * @remarks Control d'accés: lectura oberta als 3 rols
 * (docs/08_modul_llistat_actius.md — la fitxa de només consulta és
 * visible per tothom; el botó de baixa es controla a
 * POST /api/animals/[id]/baixa, no aquí).
 * @remarks Multitenancy: delega a getFitxaAnimal
 * (src/lib/db/queries/animals.ts), aïllada via queryTenant/search_path.
 */
export const GET = withTenantContext<{ id: string }>({}, async (_request, ctx, { id }) => {
  const fitxa = await getFitxaAnimal(ctx, Number(id))
  if (!fitxa) {
    return NextResponse.json({ error: 'Animal no trobat' }, { status: 404 })
  }
  return NextResponse.json(fitxa)
})
