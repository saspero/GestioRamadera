import { NextRequest, NextResponse } from 'next/server'
import type { TenantContext, Rol } from '@/lib/db/client'
import { auditLog } from '@/lib/db/client'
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
export async function GET(request: NextRequest) {
  const ctx: TenantContext = {
    userId: Number(request.headers.get('x-user-id')),
    tenantSchema: request.headers.get('x-tenant-schema') ?? '',
    rol: request.headers.get('x-user-rol') as Rol,
  }

  if (!ctx.tenantSchema) {
    return NextResponse.json({ error: 'No autoritzat' }, { status: 401 })
  }
  if (ctx.rol !== 'Admin' && ctx.rol !== 'Treballador') {
    return NextResponse.json({ error: 'Sense permisos per a aquesta operació' }, { status: 403 })
  }

  try {
    const tipusMagatzem = await getTipusMagatzemCataleg(ctx)
    return NextResponse.json({ tipusMagatzem })
  } catch (error) {
    console.error('[GET /api/logistica/tipus-magatzem]', error)
    return NextResponse.json({ error: 'Error intern del servidor' }, { status: 500 })
  }
}

/**
 * POST /api/logistica/tipus-magatzem
 *
 * Crea un tipus de magatzem nou al catàleg.
 *
 * @remarks Control d'accés: Admin i Treballador.
 * @remarks Multitenancy: delega a crearTipusMagatzem, aïllada via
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
  if (ctx.rol !== 'Admin' && ctx.rol !== 'Treballador') {
    return NextResponse.json({ error: 'Sense permisos per a aquesta operació' }, { status: 403 })
  }

  try {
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
      resultat = await crearTipusMagatzem(ctx, parsed.data.nom)
    } catch (dbError) {
      const esDuplicat = dbError instanceof Error && dbError.message.includes('duplicate key')
      if (esDuplicat) {
        return NextResponse.json({ error: 'Aquest tipus ja existeix al catàleg' }, { status: 409 })
      }
      throw dbError
    }

    await auditLog({
      tenantId,
      userId: ctx.userId,
      accio: 'CREAR_TIPUS_MAGATZEM',
      taulaAfectada: 'tipus_magatzem_cataleg',
      registreId: resultat.id,
      dadesJson: { nom: parsed.data.nom },
      ipOrigen: request.headers.get('x-forwarded-for') ?? undefined,
    })

    return NextResponse.json(resultat, { status: 201 })
  } catch (error) {
    console.error('[POST /api/logistica/tipus-magatzem]', error)
    return NextResponse.json({ error: 'Error intern del servidor' }, { status: 500 })
  }
}
