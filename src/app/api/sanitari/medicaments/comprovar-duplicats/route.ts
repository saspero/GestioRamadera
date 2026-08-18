import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { trobarEntradesExistents } from '@/lib/db/queries/sanitari'

const comprovarSchema = z.object({
  combinacions: z
    .array(z.object({ nomMedicament: z.string().min(1), lot: z.string().min(1) }))
    .min(1)
    .max(1000),
})

/**
 * POST /api/sanitari/medicaments/comprovar-duplicats
 *
 * Rep una llista de combinacions nom_medicament+lot (extretes del CSV
 * al client) i retorna quines ja existeixen a la BD, per marcar-les
 * a la pantalla de previsualització de la importació.
 *
 * @param request - Body: { combinacions: { nomMedicament, lot }[] }
 * @returns JSON { existents: boolean[] } (mateix ordre que combinacions), o 401/403
 *
 * @remarks Control d'accés: Admin i Veterinari.
 * @remarks Multitenancy: delega a trobarEntradesExistents
 * (src/lib/db/queries/sanitari.ts), aïllada via queryTenant/search_path.
 */
export const POST = withTenantContext({ rolsPermesos: ['Admin', 'Veterinari'] }, async (request, ctx) => {
  const body = await request.json()
  const parsed = comprovarSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Dades incorrectes' }, { status: 400 })
  }

  const ids = await trobarEntradesExistents(ctx, parsed.data.combinacions)
  return NextResponse.json({ existents: ids.map((id) => id !== null) })
})
