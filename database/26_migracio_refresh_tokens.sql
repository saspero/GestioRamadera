-- ================================================================
-- GESTIÓ RAMADERA BOVINA — REVOCACIÓ REAL DE REFRESH TOKENS
-- Versió: 1.0.0 | Agost 2026
-- Motor: PostgreSQL 16+ (Supabase)
-- ================================================================
-- ⚠️ EXECUTAR UN COP, al schema public (després de 01_schema_public.sql)
--
-- Propòsit: abans d'aquesta migració, els refresh tokens eren JWT
-- purament stateless — signatura + caducitat, sense cap manera de
-- revocar-los al servidor. Un token robat seguia sent vàlid fins a
-- 30 dies encara que l'usuari fes logout o es rotés per un de nou.
--
-- Aquesta taula guarda una fila per cada refresh token emès (pel seu
-- `jti`, únic). Revocar-la (`revoked_at`) invalida el token
-- immediatament, encara que el JWT en si encara no hagi caducat.
-- Rotació amb detecció de reutilització: en usar un refresh token es
-- revoca i se'n crea un de nou; si algú intenta reutilitzar-ne un ja
-- revocat, es considera robatori i es revoquen TOTS els tokens actius
-- de l'usuari (vegeu src/lib/auth/refreshTokens.ts).
-- ================================================================

CREATE TABLE public.refresh_tokens (
    id          BIGSERIAL PRIMARY KEY,
    user_id     INTEGER      NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    jti         UUID         NOT NULL UNIQUE,
    expires_at  TIMESTAMPTZ  NOT NULL,
    revoked_at  TIMESTAMPTZ,
    creat_el    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_refresh_tokens_jti     ON public.refresh_tokens(jti);
CREATE INDEX idx_refresh_tokens_user    ON public.refresh_tokens(user_id) WHERE revoked_at IS NULL;
CREATE INDEX idx_refresh_tokens_expires ON public.refresh_tokens(expires_at);

COMMENT ON TABLE public.refresh_tokens IS
    'Un registre per cada refresh token JWT emès (pel seu jti). Permet revocació real (logout, rotació, detecció de reutilització) que un JWT stateless no pot oferir per si sol.';
COMMENT ON COLUMN public.refresh_tokens.revoked_at IS
    'NULL = token actiu. Informat = token invalidat (logout, rotat en usar-se, o revocació massiva per detecció de robatori).';

-- ----------------------------------------------------------------
-- Row Level Security
-- Mateix criteri que public.login_attempts / public.audit_log
-- (vegeu database/03_rls_public.sql): bloqueja accés directe via API
-- REST de Supabase; el backend hi accedeix sempre via queryPublic().
-- ----------------------------------------------------------------

ALTER TABLE public.refresh_tokens ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------
-- Funció de purga: elimina files ja inservibles (caducades o
-- revocades fa temps). No cal conservar-les — no són auditoria legal.
-- ----------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_purgar_refresh_tokens()
RETURNS INTEGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
    v_esborrats INTEGER;
BEGIN
    DELETE FROM public.refresh_tokens
    WHERE expires_at < NOW() - INTERVAL '1 day'
       OR (revoked_at IS NOT NULL AND revoked_at < NOW() - INTERVAL '7 days');

    GET DIAGNOSTICS v_esborrats = ROW_COUNT;
    RETURN v_esborrats;
END;
$$;

COMMENT ON FUNCTION public.fn_purgar_refresh_tokens() IS
    'Elimina refresh tokens caducats (>1 dia) o revocats fa més de 7 dies. Cridat pel mateix cron diari que purga login_attempts — veure src/app/api/cron/purge-login-attempts/route.ts.';

-- ================================================================
-- Verificació: confirma que RLS està actiu
-- ================================================================
SELECT
    schemaname  AS schema,
    tablename   AS taula,
    rowsecurity AS rls_actiu
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename = 'refresh_tokens';

-- ================================================================
-- RESULTAT ESPERAT: rls_actiu = TRUE
-- ================================================================
