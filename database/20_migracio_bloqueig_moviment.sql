-- ================================================================
-- MIGRACIÓ: Bloqueig de moviment fora de la granja per tractament
-- Versió: 1.0.0 | Agost 2026
-- ================================================================
-- ⚠️ EXECUTAR AL SQL EDITOR DE SUPABASE (tenant_00001)
--
-- Motiu: en aplicar un tractament (ex. vacunació), l'usuari pot
-- voler marcar que l'animal queda bloquejat de moviment fora de la
-- granja durant un nombre de dies concret — independent del
-- dies_supressio del medicament (que ja bloqueja únicament la venda
-- via v_animals_en_supressio / comprovarBloquejComercial). Els dies
-- de bloqueig de moviment es fixen per tractament, no pel catàleg de
-- medicaments, perquè poden variar cas a cas.
-- ================================================================

SET search_path TO tenant_00001, public;

ALTER TABLE tractaments ADD COLUMN bloqueig_moviment_dies INTEGER;
ALTER TABLE tractaments ADD COLUMN data_fi_bloqueig_moviment DATE;
ALTER TABLE tractaments ADD CONSTRAINT tractament_bloqueig_moviment_dies_positiu
    CHECK (bloqueig_moviment_dies IS NULL OR bloqueig_moviment_dies >= 0);

COMMENT ON COLUMN tractaments.bloqueig_moviment_dies IS
    'Dies durant els quals l''animal queda bloquejat de moviment fora de la granja des de data_inici, opcional i independent del dies_supressio del medicament. Informat des del check "Bloquejat de moviment" del formulari d''aplicar tractament.';
COMMENT ON COLUMN tractaments.data_fi_bloqueig_moviment IS
    'Data a partir de la qual l''animal pot sortir de la granja (Escorxador/Abarrar). Calculada automàticament pel trigger: data_inici + bloqueig_moviment_dies. NULL si no s''ha marcat cap bloqueig de moviment.';

-- Amplia el trigger existent de data_alliberament (BEFORE INSERT a
-- tractaments) perquè calculi també data_fi_bloqueig_moviment en la
-- mateixa passada. Es preserva intacte el càlcul de data_alliberament
-- (JOIN a medicaments_cataleg) introduït per 11_fix_trigger_data_alliberament.sql.
CREATE OR REPLACE FUNCTION fn_calcula_data_alliberament()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = tenant_00001, public
AS $function$
DECLARE
    v_dies_supressio INTEGER;
BEGIN
    SELECT mc.dies_supressio INTO v_dies_supressio
    FROM medicaments m
    JOIN medicaments_cataleg mc ON mc.id = m.medicament_cataleg_id
    WHERE m.id = NEW.medicament_id;

    NEW.data_alliberament := NEW.data_inici + v_dies_supressio;

    IF NEW.bloqueig_moviment_dies IS NOT NULL THEN
        NEW.data_fi_bloqueig_moviment := NEW.data_inici + NEW.bloqueig_moviment_dies;
    ELSE
        NEW.data_fi_bloqueig_moviment := NULL;
    END IF;

    RETURN NEW;
END;
$function$;

CREATE INDEX idx_tractaments_bloqueig_moviment ON tractaments(data_fi_bloqueig_moviment)
    WHERE data_fi_bloqueig_moviment IS NOT NULL;

-- Vista: animals amb bloqueig de moviment fora de la granja actiu
-- (mirall de v_animals_en_supressio, però per al nou camp — inclou
-- el JOIN a medicaments_cataleg perquè nom_medicament ja no viu a
-- medicaments des de 10_migracio_cataleg_medicaments.sql)
CREATE VIEW v_animals_bloqueig_moviment AS
SELECT
    a.id          AS animal_id,
    a.dib,
    a.estat_salut,
    t.data_inici,
    t.data_fi_bloqueig_moviment,
    (t.data_fi_bloqueig_moviment - CURRENT_DATE) AS dies_restants_bloqueig,
    mc.nom_medicament
FROM tractaments t
JOIN animals     a  ON a.id = t.animal_id
JOIN medicaments m  ON m.id = t.medicament_id
JOIN medicaments_cataleg mc ON mc.id = m.medicament_cataleg_id
WHERE t.data_fi_bloqueig_moviment > CURRENT_DATE
  AND a.estat_actiu = TRUE
ORDER BY t.data_fi_bloqueig_moviment ASC;

COMMENT ON VIEW v_animals_bloqueig_moviment IS
    'Animals amb bloqueig de moviment fora de la granja actiu (Escorxador/Abarrar bloquejats fins data_fi_bloqueig_moviment). Independent de v_animals_en_supressio (bloqueig comercial per venda).';

SET search_path TO public;

-- ================================================================
-- Verificació
-- ================================================================
SET search_path TO tenant_00001, public;
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name = 'tractaments' AND column_name IN ('bloqueig_moviment_dies', 'data_fi_bloqueig_moviment');
-- RESULTAT ESPERAT: les dues columnes, nullable
SELECT pg_get_functiondef('fn_calcula_data_alliberament'::regproc);
-- RESULTAT ESPERAT: la definició inclou el bloc IF NEW.bloqueig_moviment_dies
SET search_path TO public;
-- ================================================================
