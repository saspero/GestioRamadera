import { NextResponse } from 'next/server'
import { extreureIp } from '@/lib/http/ip'
import { auditLog } from '@/lib/db/client'
import { withTenantContext } from '@/lib/api/withTenantContext'
import { getJerarquiaCompleta, crearUbicacio } from '@/lib/db/queries/infraestructura'
import { crearUbicacioSchema } from '@/lib/validators/infraestructura'

/**
 * GET /api/infraestructura
 *
 * Retorna la jerarquia completa Granja (ubicació) → Zona → Cort.
 *
 * @param request - Petició entrant; el middleware ja hi ha afegit les
 * capçaleres x-user-id, x-tenant-schema i x-user-rol a partir del JWT
 * @returns JSON { ubicacions: UbicacioAmbJerarquia[] }, o 401/403
 *
 * @remarks Control d'accés: lectura oberta als 3 rols (Admin,
 * Veterinari, Treballador). La creació/edició (POST/PATCH als altres
 * endpoints d'aquest mòdul) es manté restringida a Admin i Veterinari
 * — docs/13_modul_granja_corts.md.
 * @remarks Multitenancy: delega a getJerarquiaCompleta
 * (src/lib/db/queries/infraestructura.ts), aïllada via queryTenant/search_path.
 */
export const GET = withTenantContext({}, async (_request, ctx) => {
  const ubicacions = await getJerarquiaCompleta(ctx)
  return NextResponse.json({ ubicacions })
})

/**
 * POST /api/infraestructura
 *
 * Crea una nova ubicació (granja/finca).
 *
 * @param request - Body: { nom, codiPasturaExtensiu? }
 * @returns JSON { id: number }, o error 400/401/403/500
 *
 * @remarks Control d'accés: Admin i Veterinari.
 * @remarks Multitenancy: delega a crearUbicacio
 * (src/lib/db/queries/infraestructura.ts), aïllada via queryTenant/search_path.
 */
export const POST = withTenantContext(
  { rolsPermesos: ['Admin', 'Veterinari'] },
  async (request, ctx) => {
    const body = await request.json()
    const parsed = crearUbicacioSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const resultat = await crearUbicacio(ctx, {
      nom: parsed.data.nom,
      codiPasturaExtensiu: parsed.data.codiPasturaExtensiu || undefined,
    })

    await auditLog({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      accio: 'CREAR_UBICACIO',
      taulaAfectada: 'ubicacions',
      registreId: resultat.id,
      dadesJson: { nom: parsed.data.nom },
      ipOrigen: extreureIp(request.headers),
    })

    return NextResponse.json(resultat, { status: 201 })
  }
)
