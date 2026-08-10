import { NextRequest, NextResponse } from 'next/server'
import type { TenantContext, Rol } from '@/lib/db/client'
import { auditLog } from '@/lib/db/client'
import { moureAnimalsDeLot } from '@/lib/db/queries/lots'
import { moureCortAnimalSchema } from '@/lib/validators/animals'

/**
 * POST /api/animals/moviment
 *
 * Mou UN animal a una cort o nau de destí — mai canvia de lot. Pensat
 * per a la pantalla "Moviment Animals" (agost 2026), d'ús ràpid a peu
 * de granja: un animal a la vegada, en lloc de la selecció múltiple
 * de `/api/lots/moure`.
 *
 * @param request - Body: { animalId, cortDestiId? } o { animalId, zonaDestiId? } (excloents)
 * @returns JSON { nombreMoguts: number }, o error 400/401/403/500
 *
 * @remarks Control d'accés: Admin, Veterinari **i Treballador**
 * (decisió confirmada amb l'usuari, agost 2026) — a diferència de
 * `/api/lots/moure` (Admin/Veterinari únicament), perquè aquesta
 * pantalla és per a ús operatiu a peu de granja i MAI permet canviar
 * de lot (només `cortDestiId`/`zonaDestiId` — `lotDestiId` no forma
 * part del schema, no es pot colar).
 * @remarks Multitenancy: delega a moureAnimalsDeLot
 * (src/lib/db/queries/lots.ts, reutilitzada tal qual — ja accepta
 * `lotDestiId` opcional), aïllada via queryTenant/search_path.
 */
export async function POST(request: NextRequest) {
  const ctx: TenantContext = {
    userId: Number(request.headers.get('x-user-id')),
    tenantSchema: request.headers.get('x-tenant-schema') ?? '',
    rol: request.headers.get('x-user-rol') as Rol,
  }
  const tenantId = Number(request.headers.get('x-tenant-id'))

  if (!ctx.tenantSchema) {
    return NextResponse.json({ error: 'No autoritzat' }, { status: 401 })
  }
  if (ctx.rol !== 'Admin' && ctx.rol !== 'Veterinari' && ctx.rol !== 'Treballador') {
    return NextResponse.json({ error: 'Sense permisos per a aquesta operació' }, { status: 403 })
  }

  try {
    const body = await request.json()
    const parsed = moureCortAnimalSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const resultat = await moureAnimalsDeLot(ctx, {
      animalIds: [parsed.data.animalId],
      cortDestiId: parsed.data.cortDestiId,
      zonaDestiId: parsed.data.zonaDestiId,
    })

    await auditLog({
      tenantId,
      userId: ctx.userId,
      accio: 'MOVIMENT_ANIMAL_CORT',
      taulaAfectada: 'distribucio_animals',
      registreId: parsed.data.animalId,
      dadesJson: parsed.data,
      ipOrigen: request.headers.get('x-forwarded-for') ?? undefined,
    })

    return NextResponse.json(resultat)
  } catch (error) {
    console.error('[POST /api/animals/moviment]', error)
    return NextResponse.json({ error: 'Error intern del servidor' }, { status: 500 })
  }
}
