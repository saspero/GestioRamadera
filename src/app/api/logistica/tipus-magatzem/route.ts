import { NextResponse } from 'next/server'
import { extreureIp } from '@/lib/http/ip'
import { auditLog } from '@/lib/db/client'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { getTipusMagatzemCataleg, crearTipusMagatzem } from '@/lib/db/queries/logistica'
import { crearTipusMagatzemSchema } from '@/lib/validators/logistica'

/**
 * GET /api/logistica/tipus-magatzem
 *
 * Retorna el catàleg tancat de Tipus de Magatzem (Palla, Alfals,
 * Llet en pols...).
 *
 * @remarks Nou juliol 2026.
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: delega a getTipusMagatzemCataleg, aïllada
 * via queryTenant/search_path.
 */
export const GET = withTenantContext({ rolsPermesos: ['Admin', 'Treballador'] }, async (_request, ctx) => {
  const tipusMagatzem = await getTipusMagatzemCataleg(ctx)
  return NextResponse.json({ tipusMagatzem })
})

/**
 * POST /api/logistica/tipus-magatzem
 *
 * Crea un tipus de magatzem nou al catàleg.
 *
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: delega a crearTipusMagatzem, aïllada via
 * queryTenant/search_path.
 */
export const POST = withTenantContext(
  { rolsPermesos: ['Admin', 'Treballador'] },
  async (request, ctx) => {
    const body = await request.json()
    const parsed = crearTipusMagatzemSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    let resultat
    try {
      resultat = await crearTipusMagatzem(ctx, parsed.data)
    } catch (dbError) {
      const esDuplicat = dbError instanceof Error && dbError.message.includes('duplicate key')
      if (esDuplicat) {
        return NextResponse.json({ error: 'Aquest tipus ja existeix al catàleg' }, { status: 409 })
      }
      throw dbError
    }

    await auditLog({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      accio: 'CREAR_TIPUS_MAGATZEM',
      taulaAfectada: 'tipus_magatzem_cataleg',
      registreId: resultat.id,
      dadesJson: { nom: parsed.data.nom },
      ipOrigen: extreureIp(request.headers),
    })

    return NextResponse.json(resultat, { status: 201 })
  }
)
