-- ================================================================
-- GESTIÓ RAMADERA BOVINA — MÒDUL LLISTATS (informes personalitzables)
-- Versió: 1.0.0 | Agost 2026
-- ================================================================
-- ⚠️ EXECUTAR sobre CADA schema de tenant (ajusta "tenant_00001" si
-- cal aplicar-ho a un altre tenant). També afegida a
-- database/02_schema_tenant_template.sql perquè els tenants nous ja
-- neixin amb aquesta taula.
--
-- Desa definicions de llistats (origen + columnes + filtres + ordre)
-- perquè es puguin reobrir, editar i re-exportar. Vegeu
-- docs/17_modul_llistats.md i src/lib/db/queries/llistats.ts.
-- ================================================================

SET search_path TO tenant_00001, public;

CREATE TABLE llistats_desats (
    id             SERIAL PRIMARY KEY,
    nom            VARCHAR(255) NOT NULL,
    descripcio     TEXT,
    origen         VARCHAR(30)  NOT NULL,
    columnes       JSONB        NOT NULL,
    filtres        JSONB        NOT NULL DEFAULT '[]',
    ordre          JSONB,
    creat_per      INTEGER      REFERENCES public.users(id) ON DELETE SET NULL,
    creat_el       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    actualitzat_el TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT llistats_desats_columnes_no_buit CHECK (jsonb_array_length(columnes) > 0)
);

CREATE INDEX idx_llistats_desats_origen ON llistats_desats(origen);

CREATE TRIGGER trg_llistats_updated_at
    BEFORE UPDATE ON llistats_desats
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

COMMENT ON TABLE llistats_desats IS
    'Definicions d''informes personalitzables desats pel mòdul Llistats: origen (animals/tractaments/baixes/registre_pes/registre_llet/estoc), columnes seleccionades, filtres i ordre. La traducció de columnes/filtres a SQL viu al servidor (src/lib/db/queries/llistats.ts), mai al client.';
COMMENT ON COLUMN llistats_desats.columnes IS
    'Array JSON ordenat de claus del catàleg de camps (p.ex. ["dib","raca_nom","lot_nom"]) — determina també l''ordre de les columnes a la previsualització i l''exportació.';
COMMENT ON COLUMN llistats_desats.filtres IS
    'Array JSON de { camp, operador, valor } combinats sempre amb AND (v1, sense grups OR).';

ALTER TABLE llistats_desats ENABLE ROW LEVEL SECURITY;

SET search_path TO public;

-- ================================================================
-- Verificació
-- ================================================================
SELECT schemaname, tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'tenant_00001' AND tablename = 'llistats_desats';
-- RESULTAT ESPERAT: rowsecurity = true
