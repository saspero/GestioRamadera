import { NextResponse } from 'next/server'
import { extreureIp } from '@/lib/http/ip'
import { auditLog } from '@/lib/db/client'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { llistarLlistatsDesats, crearLlistat, esErrorDefinicioInvalida } from '@/lib/db/queries/llistats'
import { desarLlistatSchema } from '@/lib/validators/llistats'

/**
 * GET /api/llistats
 *
 * Llista els llistats desats del tenant (només metadades — la
 * definició completa es carrega a GET /api/llistats/[id] en obrir-lo
 * per editar/executar).
 *
 * @remarks Control d'accés: Admin i Veterinari (docs/17_modul_llistats.md).
 * @remarks Multitenancy: aïllat via queryTenant/search_path.
 */
export const GET = withTenantContext({ rolsPermesos: ['Admin', 'Veterinari'] }, async (_request, ctx) => {
  const llistats = await llistarLlistatsDesats(ctx)
  return NextResponse.json({ llistats })
})

/**
 * POST /api/llistats
 *
 * Desa un llistat nou (origen + columnes + filtres + ordre).
 *
 * @param request - Body: DesarLlistatInput
 * @returns JSON { id }, o error 400/403/500
 *
 * @remarks Control d'accés: Admin i Veterinari.
 * @remarks L'origen es revalida contra el rol dins de `crearLlistat`
 * (defensa en profunditat, com a `previsualitzar`).
 */
export const POST = withTenantContext({ rolsPermesos: ['Admin', 'Veterinari'] }, async (request, ctx) => {
  const body = await request.json()
  const parsed = desarLlistatSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Dades incorrectes', details: parsed.error.flatten() },
      { status: 400 }
    )
  }

  try {
    const resultat = await crearLlistat(ctx, {
      ...parsed.data,
      descripcio: parsed.data.descripcio || undefined,
    })

    await auditLog({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      accio: 'CREAR_LLISTAT',
      taulaAfectada: 'llistats_desats',
      registreId: resultat.id,
      dadesJson: { nom: parsed.data.nom, origen: parsed.data.origen },
      ipOrigen: extreureIp(request.headers),
    })

    return NextResponse.json(resultat, { status: 201 })
  } catch (error) {
    if (esErrorDefinicioInvalida(error)) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    throw error
  }
})
