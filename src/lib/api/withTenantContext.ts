import { NextRequest, NextResponse } from 'next/server'
import type { TenantContext, Rol } from '@/lib/db/client'

export type CtxAmbTenant = TenantContext & { tenantId: number }

type RouteParams<P> = { params: Promise<P> }

type Handler<P> = (request: NextRequest, ctx: CtxAmbTenant, params: P) => Promise<NextResponse>

/**
 * El paràmetre de context de Next.js ha de ser OBLIGATORI (mai
 * `| undefined`) en el tipus exportat quan la ruta té segments
 * dinàmics — el validador de tipus de `next build` (generat a
 * `.next/types/app/**\/route.ts`) compara l'exportació contra un
 * `RouteContext` concret per a rutes amb `[id]`, i `undefined` no hi
 * encaixa. Per a rutes sense segments dinàmics (P=undefined), Next
 * genera `SegmentParams=any` i no el comprova amb la mateixa
 * estrictesa, així que aquí sí és segur ometre el segon argument.
 */
type WrappedHandler<P> = [P] extends [undefined]
  ? (request: NextRequest) => Promise<NextResponse>
  : (request: NextRequest, routeContext: RouteParams<P>) => Promise<NextResponse>

/**
 * Embolcalla un handler d'API Route amb el patró estàndard que es
 * repetia, gairebé literalment, a ~63 route.ts de mòduls de tenant:
 * construir `TenantContext` (+ `tenantId`) de les capçaleres que
 * injecta el middleware, 401 si falta `tenantSchema`, 403 si
 * `ctx.rol` no és a `rolsPermesos`, resoldre `context.params` si la
 * ruta és dinàmica, i un catch-all que registra `[METHOD /path]` i
 * retorna un 500 genèric.
 *
 * @remarks NOMÉS per a rutes que operen sobre dades de tenant
 * (queryTenant/search_path). Les rutes globals (auth, cron) no
 * l'utilitzen — no tenen tenantSchema ni el mateix contracte d'error.
 * @remarks El cos del handler es manté responsable de qualsevol
 * validació zod, lògica de negoci i errors ESPECÍFICS (p. ex. 409 per
 * duplicat/FK, amb el seu propi try/catch intern) — aquest wrapper
 * només cobreix el 500 genèric no gestionat.
 * @remarks El missatge de log inclou el path REAL resolt
 * (`request.nextUrl.pathname`, p. ex. `/api/animals/42`) en lloc del
 * patró de ruta estàtic (`/api/animals/[id]`) que s'escrivia a mà
 * abans — un canvi intencionat, més útil per depurar.
 * @remarks Si `rolsPermesos` s'omet, la ruta és accessible a
 * qualsevol rol autenticat (només exigeix `tenantSchema` vàlid).
 *
 * @example
 * export const PATCH = withTenantContext<{ id: string }>(
 *   { rolsPermesos: ['Admin', 'Veterinari'] },
 *   async (request, ctx, { id }) => {
 *     const body = await request.json()
 *     // ...
 *     return NextResponse.json({ ok: true })
 *   }
 * )
 */
export function withTenantContext<P = undefined>(
  opts: { rolsPermesos?: Rol[] },
  handler: Handler<P>
): WrappedHandler<P> {
  const wrapped = async (request: NextRequest, routeContext?: RouteParams<P>): Promise<NextResponse> => {
    const ctx: CtxAmbTenant = {
      userId: Number(request.headers.get('x-user-id')),
      tenantSchema: request.headers.get('x-tenant-schema') ?? '',
      rol: request.headers.get('x-user-rol') as Rol,
      tenantId: Number(request.headers.get('x-tenant-id')),
    }

    if (!ctx.tenantSchema) {
      return NextResponse.json({ error: 'No autoritzat' }, { status: 401 })
    }
    if (opts.rolsPermesos && !opts.rolsPermesos.includes(ctx.rol)) {
      return NextResponse.json({ error: 'Sense permisos per a aquesta operació' }, { status: 403 })
    }

    try {
      const params = routeContext ? await routeContext.params : (undefined as P)
      return await handler(request, ctx, params)
    } catch (error) {
      console.error(`[${request.method} ${request.nextUrl.pathname}]`, error)
      return NextResponse.json({ error: 'Error intern del servidor' }, { status: 500 })
    }
  }
  return wrapped as WrappedHandler<P>
}
