import { NextRequest, NextResponse } from 'next/server'
import type { TenantContext, Rol } from '@/lib/db/client'
import { auditLog } from '@/lib/db/client'
import {
  comprovarBloquejosComercials,
  comprovarBloquejosMoviment,
  registrarBaixaMassiva,
} from '@/lib/db/queries/baixes'
import { registrarBaixaMassivaSchema } from '@/lib/validators/baixes'

/**
 * POST /api/animals/baixa-massiva
 *
 * Registra la baixa per venda de diversos animals alhora (venda a
 * escorxador d'un lot sencer el mateix dia), amb pes propi per
 * animal i la resta de camps de la venda compartits.
 *
 * @param request - Body: RegistrarBaixaMassivaInput
 * @returns JSON { ok: true, nombreDonatsBaixa }, o error 400/401/403/409/500
 *
 * @remarks Control d'accés: Admin i Veterinari, igual que la baixa
 * individual (src/app/api/animals/[id]/baixa/route.ts).
 * @remarks Validació prèvia: si QUALSEVOL animal seleccionat té un
 * bloqueig comercial actiu per període de supressió, es rebutja tot
 * el lot amb 409 (no només l'animal afectat) — coherent amb la
 * transacció única de registrarBaixaMassiva, que tampoc permet
 * estats intermedis.
 * @remarks Multitenancy: delega a comprovarBloquejosComercials i
 * registrarBaixaMassiva (src/lib/db/queries/baixes.ts), aïllades via
 * queryTenant/search_path.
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
  if (ctx.rol !== 'Admin' && ctx.rol !== 'Veterinari') {
    return NextResponse.json({ error: 'Sense permisos per a aquesta operació' }, { status: 403 })
  }

  try {
    const body = await request.json()
    const parsed = registrarBaixaMassivaSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Dades incorrectes', details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const animalIds = parsed.data.animals.map((a) => a.animalId)
    const bloquejatsComercial = await comprovarBloquejosComercials(ctx, animalIds)
    if (bloquejatsComercial.length > 0) {
      const llista = bloquejatsComercial
        .map((b) => `${b.dib} (fins al ${b.dataAlliberament}, ${b.nomMedicament})`)
        .join(', ')
      return NextResponse.json(
        {
          error: `No es pot vendre cap animal del lot: ${bloquejatsComercial.length === 1 ? 'aquest animal té' : 'aquests animals tenen'} bloqueig comercial actiu per període de supressió: ${llista}.`,
        },
        { status: 409 }
      )
    }
    const bloquejatsMoviment = await comprovarBloquejosMoviment(ctx, animalIds)
    if (bloquejatsMoviment.length > 0) {
      const llista = bloquejatsMoviment
        .map((b) => `${b.dib} (fins al ${b.dataFiBloquejaMoviment}, ${b.nomMedicament})`)
        .join(', ')
      return NextResponse.json(
        {
          error: `No es pot fer sortir cap animal del lot: ${bloquejatsMoviment.length === 1 ? 'aquest animal té' : 'aquests animals tenen'} bloqueig de moviment actiu: ${llista}.`,
        },
        { status: 409 }
      )
    }

    const resultat = await registrarBaixaMassiva(ctx, parsed.data)

    await auditLog({
      tenantId,
      userId: ctx.userId,
      accio: 'BAIXA_VENDA_MASSIVA',
      taulaAfectada: 'baixes',
      dadesJson: parsed.data,
      ipOrigen: request.headers.get('x-forwarded-for') ?? undefined,
    })

    return NextResponse.json({ ok: true, ...resultat })
  } catch (error) {
    console.error('[POST /api/animals/baixa-massiva]', error)
    return NextResponse.json({ error: 'Error intern del servidor' }, { status: 500 })
  }
}
