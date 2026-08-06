-- ================================================================
-- MIGRACIÓ: Preu de compra opcional per animal (alta massiva)
-- Versió: 1.0.0 | Agost 2026
-- ================================================================
-- ⚠️ EXECUTAR AL SQL EDITOR DE SUPABASE (tenant_00001)
--
-- Motiu: en donar d'alta un lot d'animals (alta massiva), l'usuari
-- vol poder indicar opcionalment el preu de compra (per animal, o un
-- import total del lot que es reparteix a parts iguals) — per
-- alimentar el nou "cost d'adquisició" del mòdul de Costos
-- (docs/15_modul_costos.md). El pes mitjà del lot, també opcional,
-- NO necessita columna nova — es desa com una fila més a
-- `registre_pes` (mateixa taula que el pesatge individual).
-- ================================================================

SET search_path TO tenant_00001, public;

ALTER TABLE animals ADD COLUMN preu_compra DECIMAL(10,2);
ALTER TABLE animals ADD CONSTRAINT animals_preu_compra_positiu CHECK (preu_compra IS NULL OR preu_compra >= 0);

COMMENT ON COLUMN animals.preu_compra IS
    'Preu de compra de l''animal, opcional. Introduït a l''alta massiva (per animal, o repartit a parts iguals des d''un import total del lot) — NULL si es desconeix o l''animal ha nascut a la granja. Font del "cost d''adquisició" al mòdul de Costos.';

SET search_path TO public;

-- ================================================================
-- Verificació
-- ================================================================
SET search_path TO tenant_00001, public;
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name = 'animals' AND column_name = 'preu_compra';
SET search_path TO public;
-- ================================================================
