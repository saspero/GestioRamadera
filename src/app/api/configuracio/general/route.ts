import { NextResponse } from 'next/server'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { getConfiguracioGeneral, actualitzarConfiguracioGeneral } from '@/lib/db/queries/configuracio'
import { actualitzarConfiguracioGeneralSchema } from '@/lib/validators/configuracio'

/**
 * GET /api/configuracio/general
 *
 * Retorna els llindars d'estoc per defecte del tenant.
 *
 * @remarks Control d'accés: Admin únicament.
 * @remarks Multitenancy: delega a getConfiguracioGeneral, aïllada
 * via queryTenant/search_path.
 */
export const GET = withTenantContext({ rolsPermesos: ['Admin'] }, async (_request, ctx) => {
  const configuracio = await getConfiguracioGeneral(ctx)
  return NextResponse.json(configuracio)
})

/**
 * PATCH /api/configuracio/general
 *
 * Actualitza els llindars d'estoc per defecte del tenant.
 *
 * @remarks Control d'accés: Admin únicament.
 * @remarks Multitenancy: delega a actualitzarConfiguracioGeneral,
 * aïllada via queryTenant/search_path.
 */
export const PATCH = withTenantContext({ rolsPermesos: ['Admin'] }, async (request, ctx) => {
  const body = await request.json()
  const parsed = actualitzarConfiguracioGeneralSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Dades incorrectes', details: parsed.error.flatten() },
      { status: 400 }
    )
  }

  await actualitzarConfiguracioGeneral(ctx, parsed.data)
  return NextResponse.json({ ok: true })
})
