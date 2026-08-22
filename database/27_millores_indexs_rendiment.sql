-- ================================================================
-- MILLORES D'ÍNDEXS DE RENDIMENT (auditoria BD, agost 2026)
-- Versió: 1.0.0 | Agost 2026
-- ================================================================
-- ⚠️ NOMÉS PROPOSTA — NO s'ha aplicat automàticament. Revisa i executa
--    manualment al SQL Editor de Supabase (ajusta "tenant_00001" si
--    cal aplicar-ho a un altre tenant).
--
-- ⚠️ IMPORTANT sobre CONCURRENTLY: cada sentència CREATE INDEX
--    CONCURRENTLY ha d'executar-se TOTA SOLA (no dins d'un bloc de
--    transacció ni enganxada amb altres sentències en una sola
--    execució del SQL Editor, que Supabase pot embolcallar en una
--    transacció implícita). Executa-les una per una, o com a mínim
--    verifica que el teu client no les agrupi en una transacció.
--    CONCURRENTLY evita bloquejar escriptures a la taula mentre es
--    construeix l'índex — a canvi, si falla a mitges pot deixar un
--    índex INVALID (consulta pg_indexes / "\di" i fes
--    DROP INDEX CONCURRENTLY del que hagi quedat invàlid abans de
--    reintentar).
--
-- Origen de les troballes: get_advisors (performance) de Supabase +
-- contrast manual amb els patrons WHERE/JOIN reals de
-- src/lib/db/queries/*.ts. Vegeu informe_rendiment_bd.md per al
-- detall i la justificació de cada índex.
-- ================================================================

SET search_path TO tenant_00001, public;

-- ----------------------------------------------------------------
-- PRIORITAT ALTA
-- Cobreixen columnes filtrades directament en WHERE a codi real
-- (no només FK sense cobrir), en taules de creixement ràpid.
-- ----------------------------------------------------------------

-- eliminarCort() fa `WHERE cort_id = $1 AND data_sortida IS NULL`
-- (src/lib/db/queries/infraestructura.ts) a cada intent d'esborrar
-- una cort; és també el patró natural de "qui ocupa aquesta cort
-- ara mateix", que es tornarà freqüent en créixer distribucio_animals
-- (una fila per cada moviment d'animal, per sempre).
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_distribucio_cort_activa
    ON distribucio_animals(cort_id)
    WHERE data_sortida IS NULL;

-- registrarEntradaEstoc() fa `UPDATE consums_pinso_nau ...
-- WHERE sitge_id = $1 AND data >= $4` (src/lib/db/queries/logistica.ts)
-- per repercutir preu a consums ja registrats. FK sense cobrir
-- (advisor) + taula de "historial de consums" explícitament
-- assenyalada com de creixement ràpid.
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_consums_pinso_sitge_data
    ON consums_pinso_nau(sitge_id, data);

-- FK sense cobrir (advisor). moviments_farratge és l'altra taula de
-- "historial de consums" (farratge) de creixement ràpid; zona_desti_id
-- s'usa en JOIN a costos.ts (desglossament per zona).
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_moviments_farratge_zona_desti
    ON moviments_farratge(zona_desti_id);

-- ----------------------------------------------------------------
-- PRIORITAT MITJANA
-- FK sense cobrir en taules amb JOIN reals identificats al codi
-- (vistes v_animals_en_supressio / v_animals_bloqueig_moviment /
-- v_estoc_magatzems, consultades sovint des del Dashboard), o
-- filtres WHERE de baixa freqüència però reals.
-- ----------------------------------------------------------------

-- eliminarZona() fa `WHERE zona_id = $1` sobre corts; també és el
-- FK corts_zona_id_fkey sense cobrir (advisor).
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_corts_zona
    ON corts(zona_id);

-- tractaments.medicament_id: FK sense cobrir (advisor), JOIN constant
-- a v_animals_en_supressio / v_animals_bloqueig_moviment i a l'historial
-- de la fitxa d'animal (arxiu.ts). tractaments és taula de creixement
-- ràpid (una fila per tractament aplicat, per sempre).
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_tractaments_medicament
    ON tractaments(medicament_id);

-- medicaments.medicament_cataleg_id: FK sense cobrir (advisor), JOIN
-- a les mateixes vistes que l'índex anterior.
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_medicaments_cataleg
    ON medicaments(medicament_cataleg_id);

-- sitges.tipus_pinso_id i magatzems_farratge.tipus_magatzem_id: FK
-- sense cobrir (advisor), LEFT JOIN dins v_estoc_magatzems — vista
-- consultada molt sovint (Dashboard + pantalla d'Estoc; >250 crides
-- observades a pg_stat_statements en un entorn de proves petit).
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_sitges_tipus_pinso
    ON sitges(tipus_pinso_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_magatzems_tipus_magatzem
    ON magatzems_farratge(tipus_magatzem_id);

-- consums_pinso_nau.zona_id: FK sense cobrir (advisor), JOIN a
-- costos.ts (rendibilitat / desglossament d'alimentació per zona).
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_consums_pinso_zona
    ON consums_pinso_nau(zona_id);

-- ----------------------------------------------------------------
-- PRIORITAT BAIXA
-- FK sense cobrir (advisor) sobre columnes "qui ho ha fet"
-- (registrat_per / aplicat_per / canviat_per / eliminat_per) o de
-- vinculació opcional, sense cap ús actual en WHERE/JOIN al codi.
-- Baix cost de manteniment, bona pràctica per higiene de FK i per
-- si en el futur s'afegeixen informes "per usuari". No urgent.
-- ----------------------------------------------------------------

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_baixes_registrat_per
    ON baixes(registrat_per);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_consums_pinso_registrat_per
    ON consums_pinso_nau(registrat_per);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_entrades_estoc_registrat_per
    ON entrades_estoc(registrat_per);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_historial_salut_canviat_per
    ON historial_estat_salut(canviat_per);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_magatzems_ubicacio
    ON magatzems_farratge(ubicacio_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_magatzems_zona_vinculada
    ON magatzems_farratge(zona_vinculada_id)
    WHERE zona_vinculada_id IS NOT NULL;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_moviments_farratge_registrat_per
    ON moviments_farratge(registrat_per);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_registre_llet_registrat_per
    ON registre_llet(registrat_per);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_registre_pes_registrat_per
    ON registre_pes(registrat_per);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_sitges_ubicacio
    ON sitges(ubicacio_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_sitges_zona_vinculada
    ON sitges(zona_vinculada_id)
    WHERE zona_vinculada_id IS NOT NULL;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_tractaments_aplicat_per
    ON tractaments(aplicat_per);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_tractaments_eliminats_eliminat_per
    ON tractaments_eliminats_log(eliminat_per);

-- ----------------------------------------------------------------
-- NOTA: public.audit_log.user_id ja té índex (idx_audit_user), però
-- l'advisor el marca "unused" — normal en un entorn amb poc trànsit
-- real; NO es toca aquí (vegeu informe_rendiment_bd.md, apartat
-- "Índexos no utilitzats").
-- ----------------------------------------------------------------

SET search_path TO public;

-- ================================================================
-- Verificació (executar DESPRÉS que totes les CREATE INDEX
-- CONCURRENTLY anteriors hagin acabat, cadascuna en la seva pròpia
-- execució)
-- ================================================================
SET search_path TO tenant_00001, public;

SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'tenant_00001'
  AND indexname IN (
    'idx_distribucio_cort_activa', 'idx_consums_pinso_sitge_data',
    'idx_moviments_farratge_zona_desti', 'idx_corts_zona',
    'idx_tractaments_medicament', 'idx_medicaments_cataleg',
    'idx_sitges_tipus_pinso', 'idx_magatzems_tipus_magatzem',
    'idx_consums_pinso_zona', 'idx_baixes_registrat_per',
    'idx_consums_pinso_registrat_per', 'idx_entrades_estoc_registrat_per',
    'idx_historial_salut_canviat_per', 'idx_magatzems_ubicacio',
    'idx_magatzems_zona_vinculada', 'idx_moviments_farratge_registrat_per',
    'idx_registre_llet_registrat_per', 'idx_registre_pes_registrat_per',
    'idx_sitges_ubicacio', 'idx_sitges_zona_vinculada',
    'idx_tractaments_aplicat_per', 'idx_tractaments_eliminats_eliminat_per'
  )
ORDER BY indexname;

-- Comprova també que cap índex hagi quedat INVALID (falla a mitges
-- d'una CONCURRENTLY):
SELECT indexrelid::regclass AS index_name, indisvalid
FROM pg_index
WHERE NOT indisvalid;

SET search_path TO public;
-- ================================================================
