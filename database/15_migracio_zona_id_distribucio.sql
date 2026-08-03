-- ================================================================
-- MIGRACIÓ: Permet assignar un animal directament a una nau (zona),
--           sense triar encara una cort concreta dins seu
-- Versió: 1.0.0 | Agost 2026
-- ================================================================
-- ⚠️ EXECUTAR AL SQL EDITOR DE SUPABASE (tenant_00001), TOT EN UNA
--    SOLA EXECUCIÓ.
-- ⚠️ PRESERVA totes les files existents (distribucio_animals.zona_id
--    queda NULL per a totes elles; cort_id no es toca).
--
-- Context: fins ara `distribucio_animals` només permetia ubicar un
-- animal via `cort_id` (obligatori a l'alta individual, l'alta
-- massiva i el moviment d'animals). Es vol poder assignar un animal
-- directament a la nau (ex: alta massiva d'un ramat nou, on encara
-- no s'ha decidit el repartiment intern per corts) i assignar-li la
-- cort concreta més endavant. Per això calia una columna pròpia — no
-- n'hi havia prou amb deixar `cort_id` a NULL, perquè aleshores no
-- quedaria cap rastre de a quina nau pertany l'animal.
--
-- `v_animals_actius` (definida a 02_schema_tenant_template.sql) NO
-- es toca en aquesta migració: cap codi de l'aplicació la consulta
-- (substituïda per JOINs directes a src/lib/db/queries/animals.ts,
-- vegeu el comentari a getAnimalsActius) — únicament documental/
-- per a consultes manuals, i redefinir-la no és necessari per a la
-- funcionalitat.
-- ================================================================

SET search_path TO tenant_00001, public;

ALTER TABLE distribucio_animals
    ADD COLUMN zona_id INTEGER REFERENCES zones_infraestructura(id) ON DELETE SET NULL;

-- Un animal està ubicat via cort_id (nau implícita) O via zona_id
-- (nau directa, sense cort concreta encara) — mai els dos alhora.
ALTER TABLE distribucio_animals
    ADD CONSTRAINT distribucio_cort_o_zona_check
    CHECK (cort_id IS NULL OR zona_id IS NULL);

CREATE INDEX idx_distribucio_zona ON distribucio_animals(zona_id);

COMMENT ON COLUMN distribucio_animals.zona_id IS
    'Nau on és l''animal quan encara no se li ha assignat una cort concreta (cort_id NULL en aquest cas). Si cort_id està informat, la nau es dedueix de corts.zona_id i aquesta columna queda NULL.';
