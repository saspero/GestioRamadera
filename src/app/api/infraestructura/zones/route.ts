import { NextResponse } from 'next/server'
import { extreureIp } from '@/lib/http/ip'
import { auditLog } from '@/lib/db/client'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { crearZona } from '@/lib/db/queries/infraestructura'
import { crearZonaSchema } from '@/lib/validators/infraestructura'

/**
 * POST /api/infraestructura/zones
 *
 * Crea una nova zona (nau, cobert d'emmagatzematge o pastura)
 * dins d'una ubicació existent.
 *
 * @param request - Body: { ubicacioId, nom, tipusZona }
 * @returns JSON { id: number }, o error 400/401/403/500
 *
 * @remarks Control d'accés: Admin i Veterinari.
 * @remarks Multitenancy: delega a crearZona
 * (src/lib/db/queries/infraestructura.ts), aïllada via queryTenant/search_path.
 */
export const POST = withTenantContext(
  { rolsPermesos: ['Admin', 'Veterinari'] },
  async (request, ctx) => {
    const body = await request.json()
    const parsed = crearZonaSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const resultat = await crearZona(ctx, parsed.data)

    await auditLog({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      accio: 'CREAR_ZONA',
      taulaAfectada: 'zones_infraestructura',
      registreId: resultat.id,
      dadesJson: parsed.data,
      ipOrigen: extreureIp(request.headers),
    })

    return NextResponse.json(resultat, { status: 201 })
  }
)
