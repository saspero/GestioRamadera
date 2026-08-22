import { NextResponse } from 'next/server'
import { extreureIp } from '@/lib/http/ip'
import { auditLog } from '@/lib/db/client'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { getTipusLletCataleg, crearTipusLlet } from '@/lib/db/queries/logistica'
import { crearTipusLletSchema } from '@/lib/validators/logistica'

/**
 * GET /api/logistica/tipus-llet
 *
 * Retorna el catàleg de Tipus de Llet (fórmules de llet en pols),
 * amb la seva composició.
 *
 * @remarks Nou juliol 2026 — pensat per a un futur mòdul de costos
 * de vedells mamons, NO vinculat directament a cap magatzem.
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: delega a getTipusLletCataleg, aïllada via
 * queryTenant/search_path.
 */
export const GET = withTenantContext({ rolsPermesos: ['Admin', 'Treballador'] }, async (_request, ctx) => {
  const tipusLlet = await getTipusLletCataleg(ctx)
  return NextResponse.json({ tipusLlet })
})

/**
 * POST /api/logistica/tipus-llet
 *
 * Crea un tipus de llet nou amb la seva composició.
 *
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: delega a crearTipusLlet, aïllada via
 * queryTenant/search_path.
 */
export const POST = withTenantContext(
  { rolsPermesos: ['Admin', 'Treballador'] },
  async (request, ctx) => {
    const body = await request.json()
    const parsed = crearTipusLletSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    let resultat
    try {
      resultat = await crearTipusLlet(ctx, parsed.data)
    } catch (dbError) {
      const esDuplicat = dbError instanceof Error && dbError.message.includes('duplicate key')
      if (esDuplicat) {
        return NextResponse.json({ error: 'Aquest codi de tipus de llet ja existeix' }, { status: 409 })
      }
      throw dbError
    }

    await auditLog({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      accio: 'CREAR_TIPUS_LLET',
      taulaAfectada: 'tipus_llet_cataleg',
      registreId: resultat.id,
      dadesJson: { codi: parsed.data.codi, nom: parsed.data.nom },
      ipOrigen: extreureIp(request.headers),
    })

    return NextResponse.json(resultat, { status: 201 })
  }
)
