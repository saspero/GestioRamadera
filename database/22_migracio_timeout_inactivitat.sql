-- ================================================================
-- MIGRACIÓ: Timeout de desconnexió per inactivitat (general + usuari)
-- Versió: 1.0.0 | Agost 2026
-- ================================================================
-- ⚠️ EXECUTAR AL SQL EDITOR DE SUPABASE
--
-- Motiu: la sessió no tenia cap mecanisme d'inactivitat — el token
-- d'accés/refresh es renova sol indefinidament mentre la pestanya
-- estigui oberta i s'hi faci alguna acció. Es vol poder desconnectar
-- automàticament un usuari inactiu (ratolí/teclat) després d'un
-- nombre de minuts configurable, tant a nivell general (tenant) com
-- per usuari (que sobreescriu lliurement el general, o NULL per
-- heretar-lo). 0 = desactivat, tant a nivell general com per usuari.
-- ================================================================

-- ----------------------------------------------------------------
-- Part 1: public.users — override per usuari (NULL = hereta el general)
-- ----------------------------------------------------------------

ALTER TABLE public.users ADD COLUMN timeout_inactivitat_minuts INTEGER;
ALTER TABLE public.users ADD CONSTRAINT users_timeout_inactivitat_valid
    CHECK (timeout_inactivitat_minuts IS NULL OR timeout_inactivitat_minuts >= 0);

COMMENT ON COLUMN public.users.timeout_inactivitat_minuts IS
    'Minuts d''inactivitat abans de desconnectar automàticament aquest usuari. NULL = hereta configuracio_general.timeout_inactivitat_minuts del seu tenant. 0 = desactivat per a aquest usuari.';

-- ----------------------------------------------------------------
-- Part 2: configuracio_general — valor per defecte del tenant
-- ----------------------------------------------------------------

SET search_path TO tenant_00001, public;

ALTER TABLE configuracio_general ADD COLUMN timeout_inactivitat_minuts INTEGER NOT NULL DEFAULT 30;
ALTER TABLE configuracio_general ADD CONSTRAINT configuracio_general_timeout_valid
    CHECK (timeout_inactivitat_minuts >= 0);

COMMENT ON COLUMN configuracio_general.timeout_inactivitat_minuts IS
    'Minuts d''inactivitat abans de desconnectar automàticament un usuari del tenant, per defecte. 0 = desactivat. Cada usuari el pot sobreescriure (public.users.timeout_inactivitat_minuts).';

SET search_path TO public;

-- ================================================================
-- Verificació
-- ================================================================
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'timeout_inactivitat_minuts';

SET search_path TO tenant_00001, public;
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_name = 'configuracio_general' AND column_name = 'timeout_inactivitat_minuts';
SET search_path TO public;
-- ================================================================
