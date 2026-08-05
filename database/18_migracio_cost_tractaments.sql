-- ================================================================
-- MIGRACIÓ: Cost calculat per tractament (mòdul de Costos)
-- Versió: 1.0.0 | Agost 2026
-- ================================================================
-- ⚠️ EXECUTAR AL SQL EDITOR DE SUPABASE (tenant_00001)
--
-- Motiu: el cost sanitari d'un tractament es calcula com
-- (dosi_aplicada / quantitat_per_unitat) * preu_compra del medicament
-- fet servir. Es desa com a "snapshot" en el moment d'aplicar el
-- tractament (a `aplicarTractament`, sanitari.ts) perquè el cost
-- històric no es mogui si algú edita més tard el preu_compra de
-- l'entrada d'estoc corresponent.
-- ================================================================

SET search_path TO tenant_00001, public;

ALTER TABLE tractaments ADD COLUMN cost_calculat DECIMAL(10,2);

COMMENT ON COLUMN tractaments.cost_calculat IS
    'Cost del tractament: (dosi_aplicada / quantitat_per_unitat) × preu_compra del medicament, calculat en el moment d''aplicar el tractament (snapshot, no es recalcula si el preu del medicament canvia després). NULL si no hi havia dosi_aplicada.';

-- Backfill best-effort dels tractaments ja existents.
UPDATE tractaments t
SET cost_calculat = (t.dosi_aplicada / m.quantitat_per_unitat) * m.preu_compra
FROM medicaments m
WHERE m.id = t.medicament_id
  AND t.dosi_aplicada IS NOT NULL
  AND t.cost_calculat IS NULL;

SET search_path TO public;

-- ================================================================
-- Verificació
-- ================================================================
SET search_path TO tenant_00001, public;
SELECT id, dosi_aplicada, cost_calculat FROM tractaments ORDER BY id DESC LIMIT 20;
SET search_path TO public;
-- ================================================================
