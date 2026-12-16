# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

**Gestió Ramadera Bovina** — multitenant SaaS (PWA) for managing cattle farms (intensive/feedlot, dairy, extensive/grazing). All code, comments, commit messages, UI copy, and documentation are in **Catalan** — keep new work consistent with that.

Full architectural background lives in `docs/*.md` (numbered 01–17, Catalan). Read the relevant one before working in a module:
- `01_arquitectura_general.md` — stack, system overview, PWA/IoT vision
- `02_model_de_dades.md`, `03_multitenancy.md` — schema-per-tenant strategy, tenant lifecycle, RLS
- `04_seguretat_i_rols.md` — role/permission matrix per endpoint
- `05_backup_i_dr.md` — backups and disaster recovery
- `11_arquitectura_nextjs.md` — Next.js folder structure, auth flow, security headers (most directly useful for coding tasks)
- `06`–`10`, `12`–`17` — one doc per functional module (sanitari, arxiu, animals, logística, vedells, dashboard, granja-corts, lots, costos, moviment-animals, llistats)

When docs and code disagree, trust the code: `README.md` and parts of `docs/11` predate the implementation (e.g. the README's `backend/` and `frontend/` folders don't exist).

## Commands

```bash
npm run dev           # start dev server (Next.js)
npm run build         # production build
npm run type-check    # tsc --noEmit, strict mode
npm run lint          # next lint — no ESLint config exists yet, so it opens an interactive setup prompt
npm test              # vitest run (one-shot)
npm run test:watch    # vitest watch mode
```

Run a single test file: `npx vitest run src/lib/logistica/logistica-calculs.test.ts`
Run tests matching a name: `npx vitest run -t "nom del test"`

Tests are colocated (`*.test.ts` next to the source) and cover pure logic and the middleware; SQL queries have no automated tests. There is no e2e suite.

## Database scripts

`database/` holds raw SQL, applied **by hand** in the Supabase SQL Editor (there is no migration runner):
- `01_schema_public.sql`, `03_rls_public.sql` and `04_schema_login_attempts.sql` run once globally; `02_schema_tenant_template.sql` runs once per new tenant.
- Files 06+ are incremental migrations. Some target `public`, others every tenant schema (check the header); tenant ones hardcode `SET search_path TO tenant_00001, public` and must be adjusted and re-run for each other tenant. Some have `_v2`/`_v3` revisions that supersede the earlier file.
- A tenant migration must also be folded into `02_schema_tenant_template.sql`, or new tenants will be created without it.
- Every new table needs `ENABLE ROW LEVEL SECURITY` with **no policies**: this blocks Supabase's REST API entirely, while the backend's direct connection is unaffected.

## Architecture

**Stack:** Next.js 15 (App Router) + React 19 + TypeScript (strict) + Tailwind CSS. PostgreSQL 16 accessed directly via `pg` (not Supabase's REST/PostgREST API — Supabase is used purely as managed Postgres hosting). Auth is hand-rolled JWT (`jose`) + `bcryptjs`, no third-party auth provider. Validation via `zod`. Client data-fetching via TanStack React Query. Deployed on Vercel.

### Multitenancy: schema-per-tenant

Each tenant (farm) gets its own Postgres schema (`tenant_00001`, zero-padded to 5 digits, name stored in `public.tenants.schema_name`). There is no `tenant_id` column on tenant tables — isolation is structural, not row-level.

- `queryTenant(ctx, sql, params)` in `src/lib/db/client.ts` is the only way tenant data should be queried. It wraps the query in an explicit `BEGIN`/`SET LOCAL search_path`/`COMMIT` transaction — **`SET LOCAL` only takes effect inside an explicit transaction**, so this wrapping is load-bearing, not incidental. Never call `pool.query` directly for tenant data.
- Each `queryTenant` call is its own transaction, so two consecutive calls are **not** atomic. Writes that must succeed or fail together go in a single statement with chained CTEs (`WITH nova_baixa AS (INSERT ... RETURNING ...) ...`); see `baixes.ts` and `logistica.ts` in `src/lib/db/queries/`.
- Inside one statement, all CTEs see the same snapshot and an unreferenced data-modifying CTE runs *after* the main query. To use a row's old values while updating it, read them in a CTE that the main `UPDATE` also references (see `actualitzarTractament`).
- `DATE` columns come back as `'YYYY-MM-DD'` strings, not `Date` objects (type parser set in `client.ts`); timestamps are still `Date`.
- `queryPublic(sql, params)` is for the public schema only (`tenants`, `users`, `audit_log`, `login_attempts`, `login_log`, `refresh_tokens`) — global/cross-tenant operations (login, provisioning).
- `auditLog(...)` should be called from every state-changing operation that matters for compliance (see `04_seguretat_i_rols.md` — 5-year retention requirement).

### Auth flow

- `src/middleware.ts` runs on every request (Edge). It verifies the `access_token` JWT cookie, and on success injects trusted context into request headers for downstream API routes: `x-user-id`, `x-tenant-id`, `x-tenant-schema`, `x-user-rol`. Set these only on the forwarded *request*, never on the response (it would leak the tenant schema to the client). It also stamps `x-token-refresh-suggested: true` when the token has <5 min left, which the client (`useAutoRefresh`) uses to silently refresh in the background.
- Anything reachable without a session cookie must be listed in `PUBLIC_ROUTES` in the middleware and protect itself (as `/api/cron/*` does with `CRON_SECRET`).
- API routes get their `TenantContext` from those headers through `withTenantContext` (see below) — they do **not** re-verify the JWT themselves; the middleware has already done that. Do not remove or bypass the header propagation.
- Refresh tokens rotate on every use (`/api/auth/refresh`): access and refresh tokens are reissued together. Each refresh token's `jti` is stored in `public.refresh_tokens`, so logout really revokes it, and reusing an already revoked token is treated as theft and revokes all of that user's tokens.
- Roles are `Admin` / `Veterinari` / `Treballador`. Each handler declares its own via `withTenantContext({ rolsPermesos: [...] }, ...)`; omitting `rolsPermesos` opens it to any authenticated role. There is no central permission table (`src/lib/auth/roles.ts`, mentioned in `docs/11` and some comments, does not exist). Take the correct roles from the matrix in `docs/04_seguretat_i_rols.md`, and keep the matrix, the route and `menuItems.ts` in sync.
- Three login-related tables, not to be conflated: `login_attempts` (rate limiting: 5 failures / 15 min by IP and by email; short-lived, purged by `/api/cron/purge-login-attempts` along with expired refresh tokens), `login_log` (permanent per-attempt detail with IP geolocation via ipinfo.io), and `audit_log` (permanent legal audit trail of all critical actions).
- Get the client IP only with `extreureIp(request.headers)` (`src/lib/http/ip.ts`); the first `x-forwarded-for` value can be spoofed by the client.

### Module structure (repeated per feature area)

Each functional module (`animals`, `sanitari`, `logistica`, `lots`, `infraestructura`, `arxiu`, `costos`, `llistats`, `configuracio`, `dashboard`) follows the same vertical slice:

```
src/app/api/<modul>/**/route.ts       # HTTP handlers: withTenantContext → zod validate → query → auditLog → respond
src/lib/db/queries/<modul>.ts         # SQL functions, always called with (ctx: TenantContext, ...)
src/lib/validators/<modul>.ts         # zod schemas, one per operation (crear.../actualitzar... often reuse the same schema)
src/types/<modul>.ts                  # TS types mirroring DB rows / API payloads
src/app/(app)/<modul>/**/page.tsx     # pages (protected route group)
src/components/<modul>/**             # module-specific components
```

Names don't always match the UI: the `granja-corts` page uses the `infraestructura` module, "Magatzems" in the menu is `logistica`, and a "zona" in code is a "Nau" in the UI.

`moviment-animals` is the only place where animals are registered, moved or leave the farm (tabs Altes / Moviments / Sortides). Other screens must not grow their own forms for that: link with `enllacMovimentAnimals(tab, animalIds)`, which preselects the animals. Exit types are always called Venda / Abarrar / Mort. One-by-one moves go through `api/animals/moviment` (changes pen/barn only, never the lot, open to `Treballador`); group moves through `api/lots/moure` (closed to `Treballador`). After any of these mutations call `invalidarAnimals(queryClient)`, which refreshes lists, lots, pen counters and archive.

All tenant route handlers are wrapped in `withTenantContext` (`src/lib/api/withTenantContext.ts`), which builds the context (including `tenantId`), returns 401/403, resolves dynamic `params`, and logs unhandled errors and turns them into a generic 500. Don't reimplement any of that in a handler: its body only does `safeParse` (400 with `.flatten()` on failure), the query, `auditLog`, the response, and its own specific errors (e.g. 409 on duplicates). For dynamic routes pass the params type: `withTenantContext<{ id: string }>(...)`. Only `auth/*` and `cron/*` routes don't use it. `src/app/api/lots/route.ts` is a good reference.

### Llistats (custom reports)

Users choose an origin, columns, filters and sort order, sent as **keys** from a closed catalog. That whitelist is what prevents SQL injection, so never interpolate anything client-supplied. The catalog is split across two files whose keys must match exactly: `src/lib/llistats/catalegCamps.ts` (labels and types, client-safe) and `CATALEG_SQL` in `src/lib/db/queries/llistats.ts` (SQL fragments, server only). More generally, client components must never import runtime values from `src/lib/db/**`, since it pulls in `pg`.

Excel/PDF exports (`src/lib/export/`) run client-side and are loaded with a dynamic `import()` in the click handler, to keep `xlsx`/`jspdf` out of the page bundle.

### UI

`src/components/ui/` is a small set of hand-built shared primitives (`DataTable`, `Modal`, `ModalAccions`, `PaginacioControls`, `Toaster`) — **not** Shadcn/ui, despite the aspiration in `docs/11_arquitectura_nextjs.md`. Reuse these rather than pulling in a component library. Use `DataTable` for new tables; most older ones still hand-roll the same markup and are being migrated gradually. Use the `queryKeys` factory (`src/lib/query/queryKeys.ts`) for React Query keys.

The project is being simplified in phases (since December 2026): it is for the owner's own farm (fattening cattle plus some milk-fed calves), and the active modules are Animals, Granja/Corts, Lots, Moviment Animals, Sanitari and Magatzems, plus Arxiu and Configuració. Dashboard, Costos and Llistats are postponed: marked `ajornat` in `menuItems.ts`, so hidden from the menu but still working by URL. Don't extend them unless asked. `/` and login land on `/animals`.

Navigation is centralized in `src/lib/navigation/menuItems.ts` (`getMenuForRol(rol)`), which is the single source of truth for sidebar visibility per role — but it is UX-only. Real route protection is always the middleware + per-route role check, never the menu.

`src/app/(app)/layout.tsx` is a Server Component (reads session, redirects if absent); it mounts `AppShell` (Client Component), which handles the mobile sidebar, `useAutoRefresh()` and `useInactivityLogout()` (timeout configurable per tenant, with a per-user override).

The service worker (`public/sw.js`) only caches static assets and the `/offline` page. It must never intercept `/api/**` or non-GET requests, nor cache authenticated HTML; there is no offline write queue.

### Security headers & CSP

Configured centrally in `next.config.ts` (CSP, HSTS, X-Frame-Options, etc.) — apply to every route via `headers()`. Keep in sync if new external origins (fonts, images, APIs) are introduced, since `connect-src`/`img-src`/etc. are locked to `'self'`.

## Environment

Copy `.env.example` to `.env.local`. Required vars: `DATABASE_URL` (Supabase Transaction Pooler, port 6543), `JWT_SECRET`, `JWT_ACCESS_EXPIRY`/`JWT_REFRESH_EXPIRY`, `NEXT_PUBLIC_APP_URL`, `CRON_SECRET`. Optional: `IPINFO_TOKEN`. Production vars are set in the Vercel dashboard, never committed.
