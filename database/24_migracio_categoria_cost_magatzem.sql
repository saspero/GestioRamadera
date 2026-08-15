-- ================================================================
-- MIGRACIÓ: Categoria de cost per Tipus de Magatzem (Farratge/Llet/Cap)
-- Versió: 1.0.0 | Agost 2026
-- ================================================================
-- ⚠️ EXECUTAR AL SQL EDITOR DE SUPABASE
--
-- Motiu: tipus_magatzem_cataleg (Palla, Alfals, Llet en pols...) només
-- tenia `nom` — cap manera de distingir un tipus que sigui
-- alimentació (feed) d'un que no ho sigui (Ex: palla per a jaç). Com a
-- conseqüència, TOT magatzem imputava cost a "Cost alimentació" a
-- Costos, sense excepció, i "Llet en pols" quedava barrejat sota la
-- columna genèrica "Farratge" al desglossament.
-- @remarks Compatibilitat: DEFAULT 'Farratge' perquè els tipus ja
-- existents (Palla, Alfals) NO canviïn de comportament — només "Llet
-- en pols" es reclassifica explícitament a 'Llet' per aquesta
-- migració, ja que és el cas motivador.
-- ================================================================

SET search_path TO tenant_00001, public;

ALTER TABLE tipus_magatzem_cataleg ADD COLUMN categoria_cost VARCHAR(10) NOT NULL DEFAULT 'Farratge'
    CHECK (categoria_cost IN ('Farratge', 'Llet', 'Cap'));

UPDATE tipus_magatzem_cataleg SET categoria_cost = 'Llet' WHERE nom = 'Llet en pols';

COMMENT ON COLUMN tipus_magatzem_cataleg.categoria_cost IS
    'Categoria de cost a Costos: "Farratge"/"Llet" imputen el cost dels seus magatzems a Cost alimentació (sota la columna corresponent al desglossament); "Cap" els exclou (Ex: palla per a jaç, no alimentació).';

SET search_path TO public;

-- ================================================================
-- Verificació
-- ================================================================
SET search_path TO tenant_00001, public;
SELECT id, nom, categoria_cost FROM tipus_magatzem_cataleg ORDER BY nom;
-- RESULTAT ESPERAT: "Llet en pols" amb categoria_cost = 'Llet',
-- la resta amb 'Farratge'
SET search_path TO public;
-- ================================================================
