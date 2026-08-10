# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

**Gestió Ramadera Bovina** — multitenant SaaS (PWA) for managing cattle farms (intensive/feedlot, dairy, extensive/grazing). All code, comments, commit messages, UI copy, and documentation are in **Catalan** — keep new work consistent with that.

Full architectural background lives in `docs/*.md` (numbered 01–16, Catalan). Read the relevant one before working in a module:
- `01_arquitectura_general.md` — stack, system overview, PWA/IoT vision
- `02_model_de_dades.md`, `03_multitenancy.md` — schema-per-tenant strategy, tenant lifecycle, RLS
- `04_seguretat_i_rols.md` — role/permission matrix per endpoint
- `11_arquitectura_nextjs.md` — Next.js folder structure, auth flow, security headers (most directly useful for coding tasks)
- `06`–`10`, `12`–`16` — one doc per functional module (sanitari, arxiu, animals, logística, vedells, dashboard, granja-corts, lots, costos, moviment-animals)

`database/` holds raw SQL: `01_schema_public.sql` and `03_rls_public.sql` run once globally, `02_schema_tenant_template.sql` runs once per new tenant, everything else numbered 06+ is an incremental migration (some have `_v2`/`_v3` superseding revisions — check for the highest suffix before assuming a migration file is current).

## Commands

```bash
npm run dev          # start dev server (Next.js)
npm run build         # production build
npm run lint          # ESLint (next lint)
npm run type-check    # tsc --noEmit, strict mode
npm test              # vitest run (one-shot)
npm run test:watch    # vitest watch mode
```

Run a single test file: `npx vitest run src/lib/logistica/logistica-calculs.test.ts`
Run tests matching a name: `npx vitest run -t "nom del test"`

There is no e2e suite currently; `vitest.config.ts` explicitly excludes an `e2e/` dir if one appears later.

## Architecture

**Stack:** Next.js 15 (App Router) + React 19 + TypeScript (strict) + Tailwind CSS. PostgreSQL 16 accessed directly via `pg` (not Supabase's REST/PostgREST API — Supabase is used purely as managed Postgres hosting). Auth is hand-rolled JWT (`jose`) + `bcryptjs`, no third-party auth provider. Validation via `zod`. Client data-fetching via TanStack React Query. Deployed on Vercel.

### Multitenancy: schema-per-tenant

Each tenant (farm) gets its own Postgres schema (`tenant_00001`, zero-padded to 5 digits, name stored in `public.tenants.schema_name`). There is no `tenant_id` column on tenant tables — isolation is structural, not row-level.

- `queryTenant(ctx, sql, params)` in `src/lib/db/client.ts` is the only way tenant data should be queried. It wraps the query in an explicit `BEGIN`/`SET LOCAL search_path`/`COMMIT` transaction — **`SET LOCAL` only takes effect inside an explicit transaction**, so this wrapping is load-bearing, not incidental. Never call `pool.query` directly for tenant data.
- `queryPublic(sql, params)` is for the public schema only (`tenants`, `users`, `audit_log`, `login_attempts`) — global/cross-tenant operations (login, provisioning).
- `auditLog(...)` should be called from every state-changing operation that matters for compliance (see `04_seguretat_i_rols.md` — 5-year retention requirement).

### Auth flow

- `src/middleware.ts` runs on every request (Edge). It verifies the `access_token` JWT cookie, and on success injects trusted context into request headers for downstream API routes: `x-user-id`, `x-tenant-id`, `x-tenant-schema`, `x-user-rol`. It also stamps `x-token-refresh-suggested: true` when the token has <5 min left, which the client (`useAutoRefresh`) uses to silently refresh in the background.
- API routes read `TenantContext` from those headers (see the pattern in any `src/app/api/**/route.ts`) — they do **not** re-verify the JWT themselves; the middleware has already done that. Do not remove or bypass the header propagation.
- Refresh tokens rotate on every use (`/api/auth/refresh`): both access and refresh tokens are reissued together.
- Role checks (`Admin` / `Veterinari` / `Treballador`) are done **inline in each route handler** (`if (ctx.rol !== 'Admin' && ...)`), not via a shared `roles.ts` permission table — despite `docs/11_arquitectura_nextjs.md` describing a `src/lib/auth/roles.ts` matrix, that file does not exist in the codebase. When adding a new endpoint, check the permission matrix in `docs/04_seguretat_i_rols.md` for what the check *should* be, and follow the existing inline-check pattern used by sibling routes in the same module.
- Login rate limiting (5 failed attempts / 15 min, by IP and by email) is backed by `public.login_attempts` (`src/lib/auth/rateLimit.ts`), purged by a Vercel Cron hitting `/api/cron/purge-login-attempts` (protected by `CRON_SECRET`). This is separate from `audit_log`, which is permanent/legal audit trail — don't conflate the two when touching login code.

### Module structure (repeated per feature area)

Each functional module (`animals`, `sanitari`, `logistica`, `lots`, `infraestructura`, `arxiu`, `configuracio`, `dashboard`) follows the same vertical slice across five directories:

```
src/app/api/<modul>/**/route.ts       # HTTP handlers: parse headers → auth/role check → zod validate → query → auditLog → respond
src/lib/db/queries/<modul>.ts         # SQL functions, always called with (ctx: TenantContext, ...)
src/lib/validators/<modul>.ts         # zod schemas, one per operation (crear.../actualitzar... often reuse the same schema)
src/types/<modul>.ts                  # TS types mirroring DB rows / API payloads
src/app/(app)/<modul>/**/page.tsx     # pages (protected route group)
src/components/<modul>/**             # module-specific components
```

Route handlers follow a consistent shape: build `TenantContext` from headers → 401 if `tenantSchema` missing → 403 if role not permitted → `safeParse` body with zod (400 with `.flatten()` on failure) → call the query function → `auditLog` → `NextResponse.json(...)`, with a catch-all try/catch logging `[METHOD /api/path]` and returning a generic 500. Match this shape for new endpoints rather than inventing a new error-handling style.

### UI

`src/components/ui/` is a small set of hand-built shared primitives (`Modal.tsx`, `ModalAccions.tsx`, `PaginacioControls.tsx`, `Toaster.tsx`) — **not** a full generated Shadcn/ui library, despite the aspiration in `docs/11_arquitectura_nextjs.md`. Reuse these rather than pulling in a component library.

Navigation is centralized in `src/lib/navigation/menuItems.ts` (`getMenuForRol(rol)`), which is the single source of truth for sidebar visibility per role — but it is UX-only. Real route protection is always the middleware + per-route role check, never the menu.

`src/app/(app)/layout.tsx` is a Server Component (reads session, redirects if absent); it mounts `AppShell` (Client Component) which handles the mobile sidebar and `useAutoRefresh()`.

### Security headers & CSP

Configured centrally in `next.config.ts` (CSP, HSTS, X-Frame-Options, etc.) — apply to every route via `headers()`. Keep in sync if new external origins (fonts, images, APIs) are introduced, since `connect-src`/`img-src`/etc. are locked to `'self'`.

## Environment

Copy `.env.example` to `.env.local`. Required vars: `DATABASE_URL` (Supabase Transaction Pooler, port 6543), `JWT_SECRET`, `JWT_ACCESS_EXPIRY`/`JWT_REFRESH_EXPIRY`, `NEXT_PUBLIC_APP_URL`, `CRON_SECRET`. Production vars are set in the Vercel dashboard, never committed.
