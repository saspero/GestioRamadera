-- ================================================================
-- MIGRACIÓ: Magatzems vinculats directament a la granja, catàleg
--           tancat de tipus, columna de nom pròpia, i nou catàleg
--           de Tipus de Llet
-- Versió: 1.2.0 | Juliol 2026 (nom correcte del trigger: trg_magatzems_valida_zona)
-- ================================================================
-- ⚠️ EXECUTAR AL SQL EDITOR DE SUPABASE (tenant_00001), TOT EN UNA
--    SOLA EXECUCIÓ.
-- ⚠️ PRESERVA la fila existent.
--
-- Correcció respecte a la v1.0.0: v_estoc_magatzems SÍ que
-- depenia de zona_id (JOIN) i tipus_farratge — a diferència del fals
-- positiu d'una migració anterior. A més, `magatzems_farratge` no
-- tenia cap columna `nom` pròpia: la vista li "manllevava" el nom
-- de la zona (cobert) on vivia. Com que ara ja no hi ha cap zona
-- pel mig, calia afegir una columna `nom` pròpia — detectat arran
-- d'aquest mateix error, no es va preveure a la v1.0.0.
-- ================================================================

SET search_path TO tenant_00001, public;

-- ----------------------------------------------------------------
-- Pas 0: Comprovacions de seguretat (ja sabem que v_estoc_magatzems
-- hi depèn — la gestionem explícitament als passos següents, no
-- cal tornar-ho a comprovar aquí)
-- ----------------------------------------------------------------
DO $$
DECLARE
    v_funcions TEXT;
BEGIN
    SELECT string_agg(p.proname, ', ')
    INTO v_funcions
    FROM pg_proc p
    WHERE p.pronamespace = 'tenant_00001'::regnamespace
      AND p.prosrc ILIKE '%magatzems_farratge%'
      AND (p.prosrc ILIKE '%zona_id%' OR p.prosrc ILIKE '%tipus_farratge%');

    IF v_funcions IS NOT NULL THEN
        RAISE EXCEPTION 'Hi ha funcions que referencien magatzems_farratge.zona_id o .tipus_farratge i cal revisar-les abans de continuar: %', v_funcions;
    END IF;
END $$;

-- ----------------------------------------------------------------
-- Pas 1: Catàlegs nous (Tipus de Magatzem + Tipus de Llet)
-- ----------------------------------------------------------------
CREATE TABLE tipus_magatzem_cataleg (
    id       SERIAL PRIMARY KEY,
    nom      VARCHAR(100) NOT NULL UNIQUE,
    creat_el TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
ALTER TABLE tipus_magatzem_cataleg ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE tipus_magatzem_cataleg IS
    'Catàleg tancat de tipus de magatzem (Ex: Palla, Alfals, Llet en pols). Substitueix magatzems_farratge.tipus_farratge (abans text lliure) des de juliol 2026.';

CREATE TABLE tipus_llet_cataleg (
    id       SERIAL PRIMARY KEY,
    codi     VARCHAR(50)  NOT NULL UNIQUE,
    nom      VARCHAR(255) NOT NULL,
    creat_el TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
ALTER TABLE tipus_llet_cataleg ENABLE ROW LEVEL SECURITY;

CREATE TABLE component_llet (
    id            SERIAL PRIMARY KEY,
    tipus_llet_id INTEGER      NOT NULL REFERENCES tipus_llet_cataleg(id) ON DELETE CASCADE,
    nom_component VARCHAR(255) NOT NULL,
    percentatge   DECIMAL(5,2) NOT NULL,
    CONSTRAINT component_llet_percentatge_valid CHECK (percentatge > 0 AND percentatge <= 100)
);
ALTER TABLE component_llet ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_component_llet_tipus ON component_llet(tipus_llet_id);
COMMENT ON TABLE tipus_llet_cataleg IS
    'Catàleg de fórmules/composicions de llet en pols, amb la seva composició a component_llet. Pensat per a un futur mòdul de costos de vedells mamons — no vinculat directament a magatzems.';

-- ----------------------------------------------------------------
-- Pas 2: Eliminar la vista dependent ABANS de tocar columnes
-- ----------------------------------------------------------------
DROP VIEW IF EXISTS v_estoc_magatzems;

-- ----------------------------------------------------------------
-- Pas 3: Columnes noves a magatzems_farratge — incloent `nom`
-- pròpia, que abans no existia (es manllevava de la zona)
-- ----------------------------------------------------------------
ALTER TABLE magatzems_farratge ADD COLUMN nom VARCHAR(255);
ALTER TABLE magatzems_farratge ADD COLUMN ubicacio_id INTEGER REFERENCES ubicacions(id) ON DELETE RESTRICT;
ALTER TABLE magatzems_farratge ADD COLUMN tipus_magatzem_id INTEGER REFERENCES tipus_magatzem_cataleg(id) ON DELETE RESTRICT;

-- ----------------------------------------------------------------
-- Pas 4: Migrar la fila existent
-- ----------------------------------------------------------------
-- 4a. nom: hereta el nom de la zona (cobert) on vivia, per no
-- perdre continuïtat visual
UPDATE magatzems_farratge mf
SET nom = z.nom
FROM zones_infraestructura z
WHERE z.id = mf.zona_id;

-- 4b. ubicacio_id: resolt a partir de la zona
UPDATE magatzems_farratge mf
SET ubicacio_id = z.ubicacio_id
FROM zones_infraestructura z
WHERE z.id = mf.zona_id;

-- 4c. Crear al catàleg qualsevol valor de tipus_farratge ja existent
INSERT INTO tipus_magatzem_cataleg (nom)
SELECT DISTINCT tipus_farratge FROM magatzems_farratge
WHERE tipus_farratge IS NOT NULL
ON CONFLICT (nom) DO NOTHING;

-- 4d. tipus_magatzem_id: resolt a partir del text existent
UPDATE magatzems_farratge mf
SET tipus_magatzem_id = tc.id
FROM tipus_magatzem_cataleg tc
WHERE tc.nom = mf.tipus_farratge;

-- 4e. Pre-sembrar el catàleg amb els tipus habituals, si encara no hi són
INSERT INTO tipus_magatzem_cataleg (nom) VALUES
    ('Palla'), ('Alfals'), ('Llet en pols')
ON CONFLICT (nom) DO NOTHING;

-- ----------------------------------------------------------------
-- Pas 5: Verificació abans de fer NOT NULL i eliminar columnes antigues
-- ----------------------------------------------------------------
DO $$
DECLARE
    v_sense_poblar INTEGER;
BEGIN
    SELECT COUNT(*) INTO v_sense_poblar
    FROM magatzems_farratge
    WHERE nom IS NULL OR ubicacio_id IS NULL OR tipus_magatzem_id IS NULL;
    IF v_sense_poblar > 0 THEN
        RAISE EXCEPTION 'Hi ha % files sense poblar correctament. Migració aturada.', v_sense_poblar;
    END IF;
END $$;

ALTER TABLE magatzems_farratge ALTER COLUMN nom SET NOT NULL;
ALTER TABLE magatzems_farratge ALTER COLUMN ubicacio_id SET NOT NULL;
ALTER TABLE magatzems_farratge ALTER COLUMN tipus_magatzem_id SET NOT NULL;

-- ----------------------------------------------------------------
-- Pas 6: Eliminar el trigger de validació de zona (ja no aplica) i
-- les columnes antigues
-- ----------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_magatzems_valida_zona ON magatzems_farratge;

ALTER TABLE magatzems_farratge DROP COLUMN zona_id;
ALTER TABLE magatzems_farratge DROP COLUMN tipus_farratge;

COMMENT ON COLUMN magatzems_farratge.nom IS
    'Nom propi del magatzem — abans es mostrava el nom de la zona (cobert) on vivia; ara és una columna pròpia perquè ja no hi ha zona.';
COMMENT ON COLUMN magatzems_farratge.ubicacio_id IS
    'Granja on es troba el magatzem. Vinculació directa des de juliol 2026 — abans calia una zona de tipus COBERT_EMMAGATZEMATGE pel mig.';
COMMENT ON COLUMN magatzems_farratge.tipus_magatzem_id IS
    'Tipus de magatzem (catàleg tancat: Palla, Alfals, Llet en pols...). Abans "tipus_farratge", text lliure.';
COMMENT ON COLUMN magatzems_farratge.zona_vinculada_id IS
    'Nau/pastura on s''acredita el consum (per a la precompleció del Destí als Consums Massius) — concepte DIFERENT d''ubicacio_id, sense canvis en aquesta migració.';

-- ----------------------------------------------------------------
-- Pas 7: Recrear v_estoc_magatzems amb el nou esquema (mf.nom en
-- comptes de z.nom, tipus_magatzem_cataleg en comptes de
-- tipus_farratge)
-- ----------------------------------------------------------------
CREATE VIEW v_estoc_magatzems AS
SELECT * FROM (
  SELECT
    'sitja' AS tipus,
    s.id,
    s.nom,
    tp.nom AS tipus_producte,
    s.estoc_actual_kg AS estoc_actual,
    'kg' AS unitat,
    COALESCE(s.estoc_minim_kg, cg.estoc_minim_default_kg) AS llindar_alerta,
    s.estat,
    CASE
        WHEN s.estoc_actual_kg = 0 THEN 'Esgotat'
        WHEN s.estoc_actual_kg <= COALESCE(s.estoc_minim_kg, cg.estoc_minim_default_kg) THEN 'Baix'
        ELSE 'Normal'
    END AS estat_alerta
  FROM sitges s
  LEFT JOIN tipus_pinso_cataleg tp ON tp.id = s.tipus_pinso_id
  CROSS JOIN configuracio_general cg
  WHERE s.estat = 'Actiu'

  UNION ALL

  SELECT
    'magatzem' AS tipus,
    mf.id,
    mf.nom,
    tm.nom AS tipus_producte,
    mf.estoc_actual_tones AS estoc_actual,
    'tones' AS unitat,
    COALESCE(mf.estoc_minim_tones, cg.estoc_minim_default_tones) AS llindar_alerta,
    mf.estat,
    CASE
        WHEN mf.estoc_actual_tones = 0 THEN 'Esgotat'
        WHEN mf.estoc_actual_tones <= COALESCE(mf.estoc_minim_tones, cg.estoc_minim_default_tones) THEN 'Baix'
        ELSE 'Normal'
    END AS estat_alerta
  FROM magatzems_farratge mf
  LEFT JOIN tipus_magatzem_cataleg tm ON tm.id = mf.tipus_magatzem_id
  CROSS JOIN configuracio_general cg
  WHERE mf.estat = 'Actiu'
) combined;

SET search_path TO public;

-- ================================================================
-- Verificació
-- ================================================================
SET search_path TO tenant_00001, public;

SELECT * FROM tipus_magatzem_cataleg ORDER BY nom;
-- RESULTAT ESPERAT: com a mínim "Palla", "Alfals", "Llet en pols"

SELECT id, nom, ubicacio_id, tipus_magatzem_id, estoc_actual_tones, zona_vinculada_id
FROM magatzems_farratge;
-- RESULTAT ESPERAT: 1 fila, nom = nom de l'antiga zona, ubicacio_id
-- poblat, tipus_magatzem_id apuntant a "Palla", estoc_actual_tones
-- = 1.000 sense canvis, zona_vinculada_id = null

SELECT * FROM v_estoc_magatzems;
-- RESULTAT ESPERAT: sense error, mostra sitges + magatzems

SET search_path TO public;
-- ================================================================
