import { NextResponse } from 'next/server'
import { extreureIp } from '@/lib/http/ip'
import { auditLog } from '@/lib/db/client'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { getTipusPinsoCataleg, crearTipusPinso } from '@/lib/db/queries/logistica'
import { crearTipusPinsoSchema } from '@/lib/validators/logistica'

/**
 * GET /api/logistica/tipus-pinso
 *
 * Retorna el catàleg complet de tipus de pinso, amb components.
 *
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: delega a getTipusPinsoCataleg, aïllada via
 * queryTenant/search_path.
 */
export const GET = withTenantContext({ rolsPermesos: ['Admin', 'Treballador'] }, async (_request, ctx) => {
  const tipusPinso = await getTipusPinsoCataleg(ctx)
  return NextResponse.json({ tipusPinso })
})

/**
 * POST /api/logistica/tipus-pinso
 *
 * Crea un tipus de pinso nou amb la seva composició.
 *
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: delega a crearTipusPinso, aïllada via
 * queryTenant/search_path.
 */
export const POST = withTenantContext(
  { rolsPermesos: ['Admin', 'Treballador'] },
  async (request, ctx) => {
    const body = await request.json()
    const parsed = crearTipusPinsoSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    let resultat
    try {
      resultat = await crearTipusPinso(ctx, parsed.data)
    } catch (dbError) {
      const esDuplicat =
        dbError instanceof Error && dbError.message.includes('duplicate key')
      if (esDuplicat) {
        return NextResponse.json(
          { error: 'Aquest codi de pinso ja existeix' },
          { status: 409 }
        )
      }
      throw dbError
    }

    await auditLog({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      accio: 'CREAR_TIPUS_PINSO',
      taulaAfectada: 'tipus_pinso_cataleg',
      registreId: resultat.id,
      dadesJson: { codi: parsed.data.codi, nom: parsed.data.nom },
      ipOrigen: extreureIp(request.headers),
    })

    return NextResponse.json(resultat, { status: 201 })
  }
)
