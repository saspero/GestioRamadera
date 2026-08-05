-- ================================================================
-- MIGRACIÓ: Preu de compra a pinso i farratge (prerequisit del
--           mòdul de Costos)
-- Versió: 1.0.0 | Agost 2026
-- ================================================================
-- ⚠️ EXECUTAR AL SQL EDITOR DE SUPABASE (tenant_00001)
--
-- Motiu: per calcular el cost d'alimentació (mòdul de Costos), calen
-- dades de preu que fins ara no existien a sitges/magatzems_farratge.
-- S'afegeix un preu mitjà ponderat (recalculat a cada entrada
-- d'estoc, veure `registrarEntradaEstoc` a logistica.ts) i un cost
-- "snapshot" a cada consum (perquè el cost històric no es mogui si el
-- preu mitjà canvia després).
-- ================================================================

SET search_path TO tenant_00001, public;

ALTER TABLE sitges             ADD COLUMN preu_mitja_kg   DECIMAL(10,4) NOT NULL DEFAULT 0;
ALTER TABLE magatzems_farratge ADD COLUMN preu_mitja_tona DECIMAL(12,2) NOT NULL DEFAULT 0;
ALTER TABLE consums_pinso_nau  ADD COLUMN cost_total       DECIMAL(12,2);
ALTER TABLE moviments_farratge ADD COLUMN cost_total       DECIMAL(12,2);

COMMENT ON COLUMN sitges.preu_mitja_kg IS
    'Preu mitjà ponderat de compra per kg, recalculat a cada entrada d''estoc (registrarEntradaEstoc). 0 si encara no s''ha registrat cap entrada amb preu.';
COMMENT ON COLUMN magatzems_farratge.preu_mitja_tona IS
    'Preu mitjà ponderat de compra per tona, recalculat a cada entrada d''estoc (registrarEntradaEstoc). 0 si encara no s''ha registrat cap entrada amb preu.';
COMMENT ON COLUMN consums_pinso_nau.cost_total IS
    'Cost del consum, calculat com kg_consumits × preu_mitja_kg de la sitja EN EL MOMENT del consum (snapshot — no es recalcula si el preu mitjà canvia després). NULL en consums anteriors a aquesta migració.';
COMMENT ON COLUMN moviments_farratge.cost_total IS
    'Cost del moviment, calculat com (quantitat_kg_real / 1000) × preu_mitja_tona del magatzem EN EL MOMENT del consum (snapshot). NULL en moviments anteriors a aquesta migració.';

SET search_path TO public;

-- ================================================================
-- Verificació
-- ================================================================
SET search_path TO tenant_00001, public;
SELECT column_name, data_type, column_default
FROM information_schema.columns
WHERE table_name IN ('sitges', 'magatzems_farratge', 'consums_pinso_nau', 'moviments_farratge')
  AND column_name IN ('preu_mitja_kg', 'preu_mitja_tona', 'cost_total')
ORDER BY table_name, column_name;
SET search_path TO public;
-- ================================================================
