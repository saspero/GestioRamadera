-- ================================================================
-- GESTIÓ RAMADERA BOVINA — REGISTRE PERMANENT D'INTENTS DE LOGIN
-- Versió: 1.0.0 | Agost 2026
-- Motor: PostgreSQL 16+ (Supabase)
-- ================================================================
-- ⚠️ EXECUTAR UN COP, al schema public (després de 01_schema_public.sql)
--
-- Propòsit: registre permanent (SENSE purga) de cada intent d'inici
-- de sessió, amb IP, geolocalització (IP → país/regió/ciutat), user
-- agent, data/hora i èxit/fracàs. Pensat per a investigació de
-- seguretat (detecció d'accessos anòmals, geolocalització d'intents
-- fallits repetits, etc.) — NO substitueix cap de les dues taules
-- existents:
--
--   · public.login_attempts → mecanisme TÈCNIC de rate limiting,
--     vida curta (purga >48h). Vegeu database/04_schema_login_attempts.sql.
--   · public.audit_log      → auditoria legal transversal a totes les
--     accions crítiques (retenció 5 anys, esdeveniments LOGIN/
--     LOGIN_FAILED/LOGIN_BLOCKED/LOGOUT). Vegeu 01_schema_public.sql.
--
-- public.login_log és una taula ADDICIONAL, específica de login, amb
-- més detall (geolocalització, user agent) del que audit_log guarda
-- per disseny (audit_log és genèric per a totes les accions i no té
-- columnes dedicades a geolocalització). No es fusiona amb cap de les
-- dues per no barrejar responsabilitats ja establertes.
--
-- "Nombre d'intents": es calcula per consulta d'agregació (COUNT
-- sobre attempted_el en una finestra de temps, agrupat per ip/email)
-- en lloc de guardar-lo com a columna mutable — més auditable i evita
-- condicions de carrera en actualitzar un comptador.
-- ================================================================

CREATE TABLE public.login_log (
    id             BIGSERIAL PRIMARY KEY,
    email          VARCHAR(255) NOT NULL,
    ip             INET,
    user_agent     TEXT,
    pais           VARCHAR(100),
    regio          VARCHAR(100),
    ciutat         VARCHAR(100),
    latitud        NUMERIC(9,6),
    longitud       NUMERIC(9,6),
    exit           BOOLEAN      NOT NULL,
    attempted_el   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Índexs per a les consultes d'agregació ("nombre d'intents per IP /
-- per finestra de temps") i per a cerques directes per IP.
CREATE INDEX idx_login_log_ip           ON public.login_log(ip);
CREATE INDEX idx_login_log_attempted_el ON public.login_log(attempted_el DESC);
CREATE INDEX idx_login_log_email        ON public.login_log(email, attempted_el DESC);

COMMENT ON TABLE public.login_log IS
    'Registre PERMANENT (sense purga) de cada intent d''inici de sessió: IP, geolocalització per IP, user agent, data/hora i èxit/fracàs. Complementa public.audit_log (auditoria legal genèrica) i public.login_attempts (rate limiting tècnic, vida curta) amb detall específic de login pensat per a investigació de seguretat. El "nombre d''intents" es calcula per agregació (COUNT), no es guarda com a columna mutable.';
COMMENT ON COLUMN public.login_log.email IS
    'Email tal com es va introduir a l''intent (encara que no existeixi com a usuari) — igual que public.login_attempts.email.';
COMMENT ON COLUMN public.login_log.ip IS
    'IP real del client, extreta amb la mateixa lògica que public.login_attempts (vegeu src/lib/auth/rateLimit.ts::extreureIp) — mai directament de x-forwarded-for sense tractar.';
COMMENT ON COLUMN public.login_log.pais IS
    'País obtingut per geolocalització de la IP (servei extern, p. ex. ipinfo.io). NULL si el servei falla, no respon a temps, o la IP és privada/no geolocalitzable.';
COMMENT ON COLUMN public.login_log.latitud IS
    'Latitud aproximada segons el servei de geolocalització. Precisió a nivell de ciutat, no d''ubicació exacta.';

-- ----------------------------------------------------------------
-- Row Level Security
-- Mateix criteri que public.login_attempts / public.audit_log /
-- public.refresh_tokens (vegeu database/03_rls_public.sql): bloqueja
-- accés directe via API REST de Supabase; el backend hi accedeix
-- sempre via queryPublic().
-- ----------------------------------------------------------------

ALTER TABLE public.login_log ENABLE ROW LEVEL SECURITY;

-- ================================================================
-- Verificació: confirma que RLS està actiu
-- ================================================================
SELECT
    schemaname  AS schema,
    tablename   AS taula,
    rowsecurity AS rls_actiu
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename = 'login_log';

-- ================================================================
-- RESULTAT ESPERAT: rls_actiu = TRUE
-- ================================================================
