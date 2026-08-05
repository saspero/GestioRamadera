-- ================================================================
-- MIGRACIÓ: Barreges de medicaments ("porros")
-- Versió: 1.0.0 | Agost 2026
-- ================================================================
-- ⚠️ EXECUTAR AL SQL EDITOR DE SUPABASE (tenant_00001)
--
-- Motiu: de vegades es barreja l'estoc de diversos medicaments per
-- crear-ne un de nou ("porro" en el llenguatge de la granja). Cal
-- poder crear aquesta barreja com una entrada d'estoc més (amb el
-- seu propi catàleg, per poder-la seleccionar després a
-- "Aplicar tractament" igual que qualsevol altre medicament),
-- descomptant l'estoc dels medicaments origen i deixant traçabilitat
-- de quins medicaments i quantitats la componen.
-- ================================================================

SET search_path TO tenant_00001, public;

ALTER TABLE medicaments_cataleg ADD COLUMN es_barreja BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN medicaments_cataleg.es_barreja IS
    'TRUE si aquest medicament del catàleg és una barreja creada a partir d''altres medicaments de l''estoc (veure barreges_components), no un medicament comprat directament.';

CREATE TABLE barreges_components (
    id                     SERIAL PRIMARY KEY,
    medicament_resultat_id INTEGER       NOT NULL REFERENCES medicaments(id) ON DELETE CASCADE,
    medicament_origen_id   INTEGER       NOT NULL REFERENCES medicaments(id) ON DELETE RESTRICT,
    quantitat_utilitzada   DECIMAL(10,3) NOT NULL,
    creat_el               TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    CONSTRAINT barreges_quantitat_positiva CHECK (quantitat_utilitzada > 0)
);

ALTER TABLE barreges_components ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_barreges_resultat ON barreges_components(medicament_resultat_id);
CREATE INDEX idx_barreges_origen   ON barreges_components(medicament_origen_id);

COMMENT ON TABLE barreges_components IS
    'Traçabilitat d''una barreja de medicaments: per cada entrada d''estoc resultant (medicament_resultat_id), quines entrades d''estoc origen s''hi van fer servir i en quina quantitat (en la unitat_contingut de l''origen).';
COMMENT ON COLUMN barreges_components.medicament_origen_id IS
    'ON DELETE RESTRICT: no es pot eliminar una entrada d''estoc que s''ha fet servir en una barreja, per no perdre traçabilitat clínica.';

SET search_path TO public;

-- ================================================================
-- Verificació
-- ================================================================
SET search_path TO tenant_00001, public;
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name = 'medicaments_cataleg'
ORDER BY ordinal_position;
-- RESULTAT ESPERAT: inclou es_barreja (boolean, NO)

SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name = 'barreges_components'
ORDER BY ordinal_position;
SET search_path TO public;
-- ================================================================
