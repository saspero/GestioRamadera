-- ================================================================
-- FIX: RLS a entrades_estoc + FK animal_id que faltaven
-- Versió: 1.0.0 | Agost 2026
-- ================================================================
-- ⚠️ JA APLICADA MANUALMENT a tenant_00001 (agost 2026). Aquest
-- fitxer documenta el canvi i serveix per aplicar-lo a qualsevol
-- altre tenant que hagi quedat amb la mateixa deriva.
--
-- Origen: detectat durant la sincronització de
-- database/02_schema_tenant_template.sql (que ja tenia totes dues
-- coses correctes) contra l'schema real de tenant_00001:
--
--   1. entrades_estoc tenia RLS DESACTIVAT (rowsecurity=false) —
--      única taula del tenant en aquest estat, marcada ERROR per
--      l'advisor de seguretat de Supabase (rls_disabled_in_public).
--      La resta de taules del tenant ja tenen RLS actiu des de
--      02_schema_tenant_template.sql.
--
--   2. Sis taules amb columna animal_id NOT NULL però SENSE la
--      restricció FOREIGN KEY cap a animals(id): tractaments,
--      baixes, distribucio_animals, historial_estat_salut,
--      registre_pes, registre_llet. Deriva accidental — cap
--      migració documentada la va treure expressament, i
--      tractaments_eliminats_log (taula més nova, mateix concepte)
--      sí que la té. Verificat abans d'aplicar que no hi havia cap
--      fila òrfena (animal_id sense animal corresponent) a cap de
--      les sis taules.
--
-- Substitueix "tenant_00001" pel schema del tenant corresponent
-- abans d'executar-ho en un altre tenant.
-- ================================================================

SET search_path TO tenant_00001, public;

-- 1. RLS a entrades_estoc (bloqueja accés directe via API REST de
--    Supabase, igual que la resta de taules del tenant — el backend
--    hi accedeix sempre amb el rol de connexió directa, no afectat
--    per RLS).
ALTER TABLE entrades_estoc ENABLE ROW LEVEL SECURITY;

-- 2. FK animal_id que faltaven (ON DELETE RESTRICT, coherent amb la
--    resta de FK a animals(id) i amb el fet que un animal mai
--    s'esborra físicament — només es marca estat_actiu=FALSE).
ALTER TABLE tractaments
    ADD CONSTRAINT tractaments_animal_id_fkey
    FOREIGN KEY (animal_id) REFERENCES animals(id) ON DELETE RESTRICT;

ALTER TABLE baixes
    ADD CONSTRAINT baixes_animal_id_fkey
    FOREIGN KEY (animal_id) REFERENCES animals(id) ON DELETE RESTRICT;

ALTER TABLE distribucio_animals
    ADD CONSTRAINT distribucio_animals_animal_id_fkey
    FOREIGN KEY (animal_id) REFERENCES animals(id) ON DELETE RESTRICT;

ALTER TABLE historial_estat_salut
    ADD CONSTRAINT historial_estat_salut_animal_id_fkey
    FOREIGN KEY (animal_id) REFERENCES animals(id) ON DELETE RESTRICT;

ALTER TABLE registre_pes
    ADD CONSTRAINT registre_pes_animal_id_fkey
    FOREIGN KEY (animal_id) REFERENCES animals(id) ON DELETE RESTRICT;

ALTER TABLE registre_llet
    ADD CONSTRAINT registre_llet_animal_id_fkey
    FOREIGN KEY (animal_id) REFERENCES animals(id) ON DELETE RESTRICT;

SET search_path TO public;

-- ================================================================
-- Verificació
-- ================================================================
SET search_path TO tenant_00001, public;

SELECT tablename, rowsecurity FROM pg_tables
WHERE schemaname = 'tenant_00001' AND tablename = 'entrades_estoc';
-- RESULTAT ESPERAT: rowsecurity = true

SELECT conrelid::regclass AS taula, conname
FROM pg_constraint
WHERE conname LIKE '%animal_id_fkey'
ORDER BY conrelid::regclass::text;
-- RESULTAT ESPERAT: 7 files (les 6 d'aquí + tractaments_eliminats_log,
-- que ja la tenia)

SET search_path TO public;
-- ================================================================
