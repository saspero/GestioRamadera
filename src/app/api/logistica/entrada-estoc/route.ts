import { NextResponse } from 'next/server'
import { extreureIp } from '@/lib/http/ip'
import { auditLog } from '@/lib/db/client'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { registrarEntradaEstoc } from '@/lib/db/queries/logistica'
import { registrarEntradaEstocSchema } from '@/lib/validators/logistica'

/**
 * POST /api/logistica/entrada-estoc
 *
 * Registra una entrada d'estoc repartida manualment entre diversos
 * silos o magatzems del mateix tipus (Ex: un camió de 16 tones
 * dividit entre 3 sitges).
 *
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: delega a registrarEntradaEstoc, aïllada via
 * queryTenant/search_path.
 */
export const POST = withTenantContext(
  { rolsPermesos: ['Admin', 'Treballador'] },
  async (request, ctx) => {
    const body = await request.json()
    const parsed = registrarEntradaEstocSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const resultat = await registrarEntradaEstoc(ctx, parsed.data)

    await auditLog({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      accio: 'REGISTRAR_ENTRADA_ESTOC',
      taulaAfectada: parsed.data.tipus === 'sitja' ? 'sitges' : 'magatzems_farratge',
      dadesJson: parsed.data,
      ipOrigen: extreureIp(request.headers),
    })

    return NextResponse.json(resultat)
  }
)
