import { NextResponse } from 'next/server'
import { extreureIp } from '@/lib/http/ip'
import { auditLog } from '@/lib/db/client'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { getMagatzems, crearMagatzem } from '@/lib/db/queries/logistica'
import { crearMagatzemSchema } from '@/lib/validators/logistica'

/**
 * GET /api/logistica/magatzems
 *
 * Retorna tots els magatzems amb el nom de la seva granja i tipus.
 *
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: delega a getMagatzems, aïllada via
 * queryTenant/search_path.
 */
export const GET = withTenantContext({ rolsPermesos: ['Admin', 'Treballador'] }, async (_request, ctx) => {
  const magatzems = await getMagatzems(ctx)
  return NextResponse.json({ magatzems })
})

/**
 * POST /api/logistica/magatzems
 *
 * Crea un magatzem nou, vinculat directament a una granja.
 *
 * @remarks Model ACTUALITZAT juliol 2026 (migració
 * 14_migracio_magatzems_granja_directa.sql): ja no cal cap zona de
 * tipus COBERT_EMMAGATZEMATGE pel mig — l'única validació de zona
 * que pot fallar ara és la de `zonaVinculadaId` (ha de ser
 * NAU_ANIMALS o PASTURA, trigger trg_magatzems_zona_vinculada).
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: delega a crearMagatzem, aïllada via
 * queryTenant/search_path.
 */
export const POST = withTenantContext(
  { rolsPermesos: ['Admin', 'Treballador'] },
  async (request, ctx) => {
    const body = await request.json()
    const parsed = crearMagatzemSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    let resultat
    try {
      resultat = await crearMagatzem(ctx, parsed.data)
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
      accio: 'CREAR_MAGATZEM',
      taulaAfectada: 'magatzems_farratge',
      registreId: resultat.id,
      dadesJson: parsed.data,
      ipOrigen: extreureIp(request.headers),
    })

    return NextResponse.json(resultat, { status: 201 })
  }
)
