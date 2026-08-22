import { NextResponse } from 'next/server'
import { extreureIp } from '@/lib/http/ip'
import { auditLog } from '@/lib/db/client'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { getSitges, crearSitja } from '@/lib/db/queries/logistica'
import { crearSitjaSchema } from '@/lib/validators/logistica'

/**
 * GET /api/logistica/sitges
 *
 * Retorna totes les sitges del tenant.
 *
 * @remarks Control d'accés: Admin i Treballador (Veterinari sense
 * accés al mòdul Logística).
 * @remarks Multitenancy: delega a getSitges, aïllada via
 * queryTenant/search_path.
 */
export const GET = withTenantContext({ rolsPermesos: ['Admin', 'Treballador'] }, async (_request, ctx) => {
  const sitges = await getSitges(ctx)
  return NextResponse.json({ sitges })
})

/**
 * POST /api/logistica/sitges
 *
 * Crea una sitja nova.
 *
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: delega a crearSitja, aïllada via
 * queryTenant/search_path.
 */
export const POST = withTenantContext(
  { rolsPermesos: ['Admin', 'Treballador'] },
  async (request, ctx) => {
    const body = await request.json()
    const parsed = crearSitjaSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    let resultat
    try {
      resultat = await crearSitja(ctx, parsed.data)
    } catch (dbError) {
      const esZonaVinculadaInvalida =
        dbError instanceof Error && dbError.message.includes('zona vinculada ha de ser una nau')
      if (esZonaVinculadaInvalida) {
        return NextResponse.json(
          { error: 'La zona vinculada ha de ser una nau d\'animals o una pastura' },
          { status: 422 }
        )
      }
      throw dbError
    }

    await auditLog({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      accio: 'CREAR_SITJA',
      taulaAfectada: 'sitges',
      registreId: resultat.id,
      dadesJson: parsed.data,
      ipOrigen: extreureIp(request.headers),
    })

    return NextResponse.json(resultat, { status: 201 })
  }
)
