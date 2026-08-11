-- ================================================================
-- MIGRACIÓ: Sortida "Abarrar" (contracte de pes guanyat)
-- Versió: 1.0.0 | Agost 2026
-- ================================================================
-- ⚠️ EXECUTAR AL SQL EDITOR DE SUPABASE (tenant_00001)
--
-- Motiu: el mòdul Moviment Animals afegeix un tercer tipus de
-- sortida, "Abarrar" (contracte on es paga per kg guanyat: un preu
-- fins a un llindar de kg, i un altre preu per sobre), a més de les
-- ja existents "Escorxador" (motiu 'Venda' a BD) i "Baixa" (motiu
-- 'Mort'). Els camps de pes/preu són tots opcionals perquè es poden
-- completar més tard (a la sortida només es coneix, com a molt, el
-- pes d'entrada — el pes de sortida i els preus es pacten després).
-- No es migren dades existents ni es toca el significat de 'Venda'/
-- 'Mort' — només s'hi afegeix un tercer valor.
-- ================================================================

SET search_path TO tenant_00001, public;

ALTER TYPE motiu_baixa_enum ADD VALUE IF NOT EXISTS 'Abarrar';

-- Nota: si el client SQL executa tot el fitxer com una única
-- transacció (no autocommit per sentència), cal executar la línia
-- ALTER TYPE anterior sola primer i la resta del fitxer després —
-- Postgres no permet fer servir un valor d'enum acabat d'afegir dins
-- la mateixa transacció que el crea.

ALTER TABLE baixes ADD COLUMN pes_entrada_kg DECIMAL(8,2);
ALTER TABLE baixes ADD COLUMN pes_sortida_kg DECIMAL(8,2);
ALTER TABLE baixes ADD COLUMN preu_kg_fins_llindar DECIMAL(8,2);
ALTER TABLE baixes ADD COLUMN preu_kg_mes_llindar DECIMAL(8,2);
ALTER TABLE baixes ADD COLUMN llindar_kg DECIMAL(8,2) NOT NULL DEFAULT 100;

COMMENT ON COLUMN baixes.pes_entrada_kg IS
    'Pes en viu (kg) de l''animal a l''entrada del contracte d''abarrar. Opcional, es pot completar més tard.';
COMMENT ON COLUMN baixes.pes_sortida_kg IS
    'Pes en viu (kg) de l''animal a la sortida del contracte d''abarrar. Opcional, es pot completar més tard.';
COMMENT ON COLUMN baixes.preu_kg_fins_llindar IS
    'Preu per kg guanyat (pes_sortida_kg - pes_entrada_kg) fins a llindar_kg. Opcional, es pot completar més tard.';
COMMENT ON COLUMN baixes.preu_kg_mes_llindar IS
    'Preu per kg guanyat per sobre de llindar_kg. Opcional, es pot completar més tard.';
COMMENT ON COLUMN baixes.llindar_kg IS
    'Llindar de kg guanyats (per defecte 100) a partir del qual s''aplica preu_kg_mes_llindar en lloc de preu_kg_fins_llindar.';

SET search_path TO public;

-- ================================================================
-- Verificació
-- ================================================================
SET search_path TO tenant_00001, public;
SELECT enumlabel FROM pg_enum WHERE enumtypid = 'motiu_baixa_enum'::regtype ORDER BY enumsortorder;
-- RESULTAT ESPERAT: Venda, Mort, Abarrar
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name = 'baixes'
  AND column_name IN ('pes_entrada_kg', 'pes_sortida_kg', 'preu_kg_fins_llindar', 'preu_kg_mes_llindar', 'llindar_kg');
SET search_path TO public;
-- ================================================================
