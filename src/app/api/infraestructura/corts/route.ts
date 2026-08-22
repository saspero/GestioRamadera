import { NextResponse } from 'next/server'
import { extreureIp } from '@/lib/http/ip'
import { auditLog } from '@/lib/db/client'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { crearCort } from '@/lib/db/queries/infraestructura'
import { crearCortSchema } from '@/lib/validators/infraestructura'

/**
 * POST /api/infraestructura/corts
 *
 * Crea una nova cort dins d'una zona de tipus NAU_ANIMALS.
 *
 * @param request - Body: { zonaId, codiCort, capacitatMaxima? }
 * @returns JSON { id: number }, o error 400/401/403/422/500
 *
 * @remarks Control d'accés: Admin i Veterinari.
 * @remarks La BD rebutja la inserció (trigger trg_corts_zona_tipus)
 * si zonaId no és una zona NAU_ANIMALS. Aquest endpoint intercepta
 * aquest error concret i el tradueix a un 422 amb missatge clar en
 * comptes de deixar-lo com a 500 genèric.
 * @remarks Multitenancy: delega a crearCort
 * (src/lib/db/queries/infraestructura.ts), aïllada via queryTenant/search_path.
 */
export const POST = withTenantContext(
  { rolsPermesos: ['Admin', 'Veterinari'] },
  async (request, ctx) => {
    const body = await request.json()
    const parsed = crearCortSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    let resultat
    try {
      resultat = await crearCort(ctx, parsed.data)
    } catch (dbError) {
      const esErrorDeZona =
        dbError instanceof Error && dbError.message.includes('NAU_ANIMALS')
      if (esErrorDeZona) {
        return NextResponse.json(
          { error: 'La zona seleccionada no és una nau d\'animals' },
          { status: 422 }
        )
      }
      throw dbError
    }

    await auditLog({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      accio: 'CREAR_CORT',
      taulaAfectada: 'corts',
      registreId: resultat.id,
      dadesJson: parsed.data,
      ipOrigen: extreureIp(request.headers),
    })

    return NextResponse.json(resultat, { status: 201 })
  }
)
