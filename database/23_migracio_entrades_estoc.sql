-- ================================================================
-- MIGRACIÓ: Historial datat d'entrades d'estoc (sitges/magatzems)
-- Versió: 1.0.0 | Agost 2026
-- ================================================================
-- ⚠️ EXECUTAR AL SQL EDITOR DE SUPABASE
--
-- Motiu: registrarEntradaEstoc() només feia un UPDATE cec de l'estoc
-- i el preu mitjà de la sitja/magatzem, sense cap fila datada ni
-- traçabilitat pròpia (a diferència dels consums, que ja tenen
-- `data`). Això impedia (a) triar la data real d'una entrada que
-- arriba amb retard, i (b) saber més tard quina entrada concreta
-- s'havia registrat sense preu, per poder-lo completar i repercutir
-- als consums que ja s'havien fet amb aquell producte.
-- @remarks Relacionat amb el fix del bug de dilució a preu 0 a
-- registrarEntradaEstoc (canvi de codi, no d'aquesta migració): fins
-- ara, deixar el preu en blanc es tractava com preu_total=0 i
-- s'arrossegava immediatament al preu mitjà ponderat cap avall.
-- ================================================================

SET search_path TO tenant_00001, public;

CREATE TABLE entrades_estoc (
    id             SERIAL PRIMARY KEY,
    tipus          VARCHAR(10)   NOT NULL CHECK (tipus IN ('sitja', 'magatzem')),
    sitja_id       INTEGER       REFERENCES sitges(id) ON DELETE RESTRICT,
    magatzem_id    INTEGER       REFERENCES magatzems_farratge(id) ON DELETE RESTRICT,
    data           DATE          NOT NULL,
    quantitat      DECIMAL(12,3) NOT NULL,
    preu_total     DECIMAL(12,2),
    registrat_per  INTEGER       REFERENCES public.users(id) ON DELETE SET NULL,
    creat_el       TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    CONSTRAINT entrades_estoc_origen_check CHECK (
      (tipus = 'sitja'    AND sitja_id    IS NOT NULL AND magatzem_id IS NULL) OR
      (tipus = 'magatzem' AND magatzem_id IS NOT NULL AND sitja_id    IS NULL)
    ),
    CONSTRAINT entrades_estoc_quantitat_positiva CHECK (quantitat > 0),
    CONSTRAINT entrades_estoc_preu_valid CHECK (preu_total IS NULL OR preu_total >= 0)
);

CREATE INDEX idx_entrades_estoc_sitja    ON entrades_estoc(sitja_id)    WHERE sitja_id IS NOT NULL;
CREATE INDEX idx_entrades_estoc_magatzem ON entrades_estoc(magatzem_id) WHERE magatzem_id IS NOT NULL;
CREATE INDEX idx_entrades_estoc_data     ON entrades_estoc(data);
CREATE INDEX idx_entrades_estoc_pendents ON entrades_estoc(preu_total) WHERE preu_total IS NULL;

COMMENT ON TABLE entrades_estoc IS
    'Historial datat de cada entrada d''estoc a una sitja o magatzem de farratge. preu_total NULL = entrada pendent de preu (es pot completar més tard des de "Entrades pendents de preu", que repercuteix el preu al preu mitjà ponderat i als consums ja registrats des de la data d''aquesta entrada).';
COMMENT ON COLUMN entrades_estoc.preu_total IS
    'Cost total pagat per aquesta quantitat. NULL si encara es desconeix — a diferència del comportament antic, NO es tracta com 0 (que diluïa el preu mitjà cap avall).';

SET search_path TO public;

-- ================================================================
-- Verificació
-- ================================================================
SET search_path TO tenant_00001, public;
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name = 'entrades_estoc'
ORDER BY ordinal_position;
SET search_path TO public;
-- ================================================================
