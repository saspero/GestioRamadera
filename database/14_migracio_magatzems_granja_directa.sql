-- ================================================================
-- MIGRACIÓ: Magatzems vinculats directament a la granja (no a un
--           cobert), catàleg tancat de tipus, i nou catàleg de
--           Tipus de Llet (per a un futur mòdul de costos de
--           vedells mamons)
-- Versió: 1.0.0 | Juliol 2026
-- ================================================================
-- ⚠️ EXECUTAR AL SQL EDITOR DE SUPABASE (tenant_00001), TOT EN UNA
--    SOLA EXECUCIÓ.
-- ⚠️ PRESERVA la fila existent (confirmat: 1 fila, zona_id=4,
--    tipus_farratge='Palla').
--
-- Motiu: un magatzem (abans "magatzem de farratge") havia d'estar
-- dins d'una zona de tipus COBERT_EMMAGATZEMATGE — decisió
-- confirmada amb l'usuari: ara es vincula directament a la granja
-- (ubicacions), sense cap zona intermèdia. El tipus (abans text
-- lliure "Palla"/"Alfals"...) passa a ser un catàleg tancat, amb
-- "Llet en pols" com a opció més.
--
-- IMPORTANT: zona_vinculada_id (la nau/pastura on s'acredita el
-- consum, per a la precompleció del Destí als Consums Massius) NO
-- canvia — és un concepte diferent del cobert físic i es manté
-- intacte.
-- ================================================================

SET search_path TO tenant_00001, public;

-- ----------------------------------------------------------------
-- Pas 0: Comprovacions de seguretat (lliçó aplicada de migracions
-- anteriors d'aquest mateix projecte)
-- ----------------------------------------------------------------
DO $$
DECLARE
    v_vistes TEXT;
    v_funcions TEXT;
BEGIN
    SELECT string_agg(viewname, ', ')
    INTO v_vistes
    FROM pg_views
    WHERE schemaname = 'tenant_00001'
      AND (definition ILIKE '%magatzems_farratge%')
      AND (definition ILIKE '%zona_id%' OR definition ILIKE '%tipus_farratge%');

    IF v_vistes IS NOT NULL THEN
        RAISE EXCEPTION 'Hi ha vistes que referencien magatzems_farratge.zona_id o .tipus_farratge i cal revisar-les abans de continuar: %', v_vistes;
    END IF;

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

-- Diagnòstic informatiu: llista els triggers actuals sobre
-- magatzems_farratge (per verificar visualment que el que eliminem
-- al Pas 5 és l'únic relacionat amb zona_id)
SELECT tgname AS "triggers_actuals_sobre_magatzems_farratge"
FROM pg_trigger
WHERE tgrelid = 'magatzems_farratge'::regclass AND NOT tgisinternal;

-- ----------------------------------------------------------------
-- Pas 1: Catàleg tancat de Tipus de Magatzem (Palla, Alfals, Llet
-- en pols...)
-- ----------------------------------------------------------------
CREATE TABLE tipus_magatzem_cataleg (
    id       SERIAL PRIMARY KEY,
    nom      VARCHAR(100) NOT NULL UNIQUE,
    creat_el TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

ALTER TABLE tipus_magatzem_cataleg ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE tipus_magatzem_cataleg IS
    'Catàleg tancat de tipus de magatzem (Ex: Palla, Alfals, Llet en pols). Substitueix magatzems_farratge.tipus_farratge (abans text lliure) des de juliol 2026.';

-- ----------------------------------------------------------------
-- Pas 2: Nou catàleg de Tipus de Llet (fórmules/composicions de
-- llet en pols, per a un futur mòdul de costos de vedells mamons —
-- mateix patró que tipus_pinso_cataleg + component_pinso)
-- ----------------------------------------------------------------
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
-- Pas 3: Columnes noves a magatzems_farratge
-- ----------------------------------------------------------------
ALTER TABLE magatzems_farratge ADD COLUMN ubicacio_id INTEGER REFERENCES ubicacions(id) ON DELETE RESTRICT;
ALTER TABLE magatzems_farratge ADD COLUMN tipus_magatzem_id INTEGER REFERENCES tipus_magatzem_cataleg(id) ON DELETE RESTRICT;

-- ----------------------------------------------------------------
-- Pas 4: Migrar la fila existent
-- ----------------------------------------------------------------
-- 4a. Resoldre ubicacio_id a partir de la zona (cobert) actual
UPDATE magatzems_farratge mf
SET ubicacio_id = z.ubicacio_id
FROM zones_infraestructura z
WHERE z.id = mf.zona_id;

-- 4b. Crear al catàleg qualsevol valor de tipus_farratge ja existent
INSERT INTO tipus_magatzem_cataleg (nom)
SELECT DISTINCT tipus_farratge FROM magatzems_farratge
WHERE tipus_farratge IS NOT NULL
ON CONFLICT (nom) DO NOTHING;

-- 4c. Resoldre tipus_magatzem_id a partir del text existent
UPDATE magatzems_farratge mf
SET tipus_magatzem_id = tc.id
FROM tipus_magatzem_cataleg tc
WHERE tc.nom = mf.tipus_farratge;

-- 4d. Pre-sembrar el catàleg amb els tipus habituals esmentats per
-- l'usuari, si encara no hi són (no afecta la fila migrada, que ja
-- té el seu propi valor)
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
    WHERE ubicacio_id IS NULL OR tipus_magatzem_id IS NULL;
    IF v_sense_poblar > 0 THEN
        RAISE EXCEPTION 'Hi ha % files sense poblar correctament. Migració aturada.', v_sense_poblar;
    END IF;
END $$;

ALTER TABLE magatzems_farratge ALTER COLUMN ubicacio_id SET NOT NULL;
ALTER TABLE magatzems_farratge ALTER COLUMN tipus_magatzem_id SET NOT NULL;

-- ----------------------------------------------------------------
-- Pas 6: Eliminar el trigger de validació de zona (ja no aplica —
-- ja no hi ha zona_id) i les columnes antigues
-- ----------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_magatzem_zona_tipus ON magatzems_farratge;

ALTER TABLE magatzems_farratge DROP COLUMN zona_id;
ALTER TABLE magatzems_farratge DROP COLUMN tipus_farratge;

COMMENT ON COLUMN magatzems_farratge.ubicacio_id IS
    'Granja on es troba el magatzem. Vinculació directa des de juliol 2026 — abans calia una zona de tipus COBERT_EMMAGATZEMATGE pel mig.';
COMMENT ON COLUMN magatzems_farratge.tipus_magatzem_id IS
    'Tipus de magatzem (catàleg tancat: Palla, Alfals, Llet en pols...). Abans "tipus_farratge", text lliure.';
COMMENT ON COLUMN magatzems_farratge.zona_vinculada_id IS
    'Nau/pastura on s''acredita el consum (per a la precompleció del Destí als Consums Massius) — concepte DIFERENT d''ubicacio_id, sense canvis en aquesta migració.';

SET search_path TO public;

-- ================================================================
-- Verificació
-- ================================================================
SET search_path TO tenant_00001, public;

SELECT * FROM tipus_magatzem_cataleg ORDER BY nom;
-- RESULTAT ESPERAT: com a mínim "Palla", "Alfals", "Llet en pols"

SELECT id, ubicacio_id, tipus_magatzem_id, estoc_actual_tones, zona_vinculada_id
FROM magatzems_farratge;
-- RESULTAT ESPERAT: 1 fila, ubicacio_id poblat (la granja on era la
-- zona 4), tipus_magatzem_id apuntant a "Palla", estoc_actual_tones
-- = 1.000 sense canvis, zona_vinculada_id = null (sense canvis)

SET search_path TO public;
-- ================================================================
