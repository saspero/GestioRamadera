-- ================================================================
-- MIGRACIÓ: Nombre de bales per entrada d'estoc (magatzems de Palla)
-- Versió: 1.0.0 | Agost 2026
-- ================================================================
-- ⚠️ EXECUTAR AL SQL EDITOR DE SUPABASE
--
-- Motiu: en registrar una entrada d'estoc per a un magatzem de tipus
-- "Palla", es vol poder informar opcionalment quantes bales porta
-- aquell lliurament concret (a més de la quantitat en tones) — es
-- desa com una dada més d'aquella entrada a `entrades_estoc`
-- (migració 23), sense necessitat de mantenir-la sincronitzada
-- després (no es descompta en registrar consums, és només
-- informativa d'aquella entrada concreta).
-- ================================================================

SET search_path TO tenant_00001, public;

ALTER TABLE entrades_estoc ADD COLUMN nombre_bales DECIMAL(10,2)
    CHECK (nombre_bales IS NULL OR nombre_bales > 0);

COMMENT ON COLUMN entrades_estoc.nombre_bales IS
    'Nombre de bales d''aquesta entrada concreta, opcional — típicament informat per a magatzems de tipus "Palla". Purament informatiu, no es fa servir per calcular estoc ni cost.';

SET search_path TO public;

-- ================================================================
-- Verificació
-- ================================================================
SET search_path TO tenant_00001, public;
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name = 'entrades_estoc' AND column_name = 'nombre_bales';
SET search_path TO public;
-- ================================================================
