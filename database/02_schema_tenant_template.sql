-- ================================================================
-- GESTIÓ RAMADERA BOVINA — SCHEMA TENANT (PLANTILLA)
-- Versió: 1.2.0 | Agost 2026 — sincronitzat amb l'schema real de
--          tenant_00001 (migracions 06 a 25 retro-integrades)
-- Motor: PostgreSQL 16+ (Supabase)
-- ================================================================
-- ⚠️ EXECUTAR UN COP PER CADA TENANT NOU (cada granja client).
-- Prerequisit: 01_schema_public.sql ja ha d'estar executat.
--
-- INSTRUCCIONS D'ÚS:
--   1. Substitueix TOTES les aparicions de "tenant_00001" per
--      l'identificador real del nou tenant (ex: tenant_00002).
--      Pots fer-ho amb cerca i reemplaça abans d'enganxar al
--      SQL Editor de Supabase.
--   2. Executa el fitxer sencer d'un sol cop.
--   3. Després de crear el schema, recorda inserir el registre
--      corresponent a public.tenants amb el mateix schema_name.
--
-- Per al primer tenant de prova, ja ve preparat amb "tenant_00001".
-- ================================================================

-- Crea el schema aïllat per a aquest tenant
CREATE SCHEMA IF NOT EXISTS tenant_00001;

-- A partir d'aquí, totes les taules es creen DINS d'aquest schema
SET search_path TO tenant_00001, public;

-- ================================================================
-- BLOC 3 — TAULES DEL TENANT
-- ================================================================

-- Tipus enumerats per schema tenant
CREATE TYPE tipus_zona_enum     AS ENUM ('NAU_ANIMALS', 'COBERT_EMMAGATZEMATGE', 'PASTURA');
CREATE TYPE estat_salut_enum    AS ENUM ('Sa', 'En tractament', 'Observació', 'Crític');
CREATE TYPE sexe_enum           AS ENUM ('Mascle', 'Femella');
CREATE TYPE motiu_baixa_enum    AS ENUM ('Venda', 'Mort', 'Abarrar');
CREATE TYPE unitat_mesura_enum  AS ENUM ('kg', 'Tones', 'Unitats');
CREATE TYPE estat_magatzem_enum AS ENUM ('Actiu', 'Deshabilitat');


-- ----------------------------------------------------------------
-- Infraestructura física
-- ----------------------------------------------------------------

CREATE TABLE ubicacions (
    id                    SERIAL PRIMARY KEY,
    nom                   VARCHAR(255) NOT NULL,
    codi_pastura_extensiu VARCHAR(50),
    creat_el              TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

COMMENT ON COLUMN ubicacions.codi_pastura_extensiu IS
    'Nul·lable. Només per a explotacions extensives amb parcel·les de pastura identificades.';


CREATE TABLE zones_infraestructura (
    id          SERIAL PRIMARY KEY,
    ubicacio_id INTEGER         NOT NULL REFERENCES ubicacions(id) ON DELETE RESTRICT,
    nom         VARCHAR(255)    NOT NULL,
    tipus_zona  tipus_zona_enum NOT NULL,
    creat_el    TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_zones_ubicacio   ON zones_infraestructura(ubicacio_id);
CREATE INDEX idx_zones_tipus_zona ON zones_infraestructura(tipus_zona);

COMMENT ON TABLE zones_infraestructura IS
    'Zones dins d''una ubicació. El tipus_zona determina quins elements es poden crear dins (corts, magatzems...).';


CREATE TABLE corts (
    id               SERIAL PRIMARY KEY,
    zona_id          INTEGER      NOT NULL REFERENCES zones_infraestructura(id) ON DELETE RESTRICT,
    codi_cort        VARCHAR(50)  NOT NULL,
    capacitat_maxima INTEGER,
    creat_el         TIMESTAMPTZ  NOT NULL DEFAULT NOW()
    -- Validació de tipus_zona: gestionada pel trigger trg_corts_valida_zona
);

COMMENT ON TABLE corts IS
    'Corts físiques on s''allotgen animals. Només poden existir en zones de tipus NAU_ANIMALS (validat per trigger).';


-- ----------------------------------------------------------------
-- Catàlegs de pinso i de tipus de magatzem
-- (introduïts per 07_migracio_pinsos_magatzems_v2.sql — han d'existir
--  abans de sitges/magatzems_farratge, que hi referencien FKs)
-- ----------------------------------------------------------------

CREATE TABLE tipus_pinso_cataleg (
    id       SERIAL PRIMARY KEY,
    codi     VARCHAR(50)  NOT NULL UNIQUE,
    nom      VARCHAR(255) NOT NULL,
    creat_el TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE tipus_pinso_cataleg IS
    'Catàleg de tipus de pinso disponibles al tenant, amb la seva composició a component_pinso.';


CREATE TABLE component_pinso (
    id              SERIAL PRIMARY KEY,
    tipus_pinso_id  INTEGER      NOT NULL REFERENCES tipus_pinso_cataleg(id) ON DELETE CASCADE,
    nom_component   VARCHAR(255) NOT NULL,
    percentatge     DECIMAL(5,2) NOT NULL,
    CONSTRAINT component_percentatge_valid CHECK (percentatge > 0 AND percentatge <= 100)
);

CREATE INDEX idx_component_pinso_tipus ON component_pinso(tipus_pinso_id);

COMMENT ON TABLE component_pinso IS
    'Ingredients que composen un tipus de pinso del catàleg, amb el seu percentatge. La suma dels percentatges d''un mateix tipus_pinso_id s''hauria d''aproximar a 100 — es valida a la capa d''aplicació, no amb un CHECK de BD (restricció multi-fila).';


CREATE TABLE tipus_magatzem_cataleg (
    id             SERIAL PRIMARY KEY,
    nom            VARCHAR(100) NOT NULL UNIQUE,
    categoria_cost VARCHAR(10)  NOT NULL DEFAULT 'Farratge',
    creat_el       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT tipus_magatzem_cataleg_categoria_cost_check
        CHECK (categoria_cost IN ('Farratge', 'Llet', 'Cap'))
);

COMMENT ON TABLE tipus_magatzem_cataleg IS
    'Catàleg tancat de tipus de magatzem (Ex: Palla, Alfals, Llet en pols). Substitueix magatzems_farratge.tipus_farratge (abans text lliure) des de juliol 2026.';
COMMENT ON COLUMN tipus_magatzem_cataleg.categoria_cost IS
    'Categoria de cost a Costos: "Farratge"/"Llet" imputen el cost dels seus magatzems a Cost alimentació (sota la columna corresponent al desglossament); "Cap" els exclou (Ex: palla per a jaç, no alimentació).';


-- ----------------------------------------------------------------
-- Emmagatzematge d'aliments
-- ----------------------------------------------------------------

CREATE TABLE sitges (
    id                SERIAL PRIMARY KEY,
    ubicacio_id       INTEGER             NOT NULL REFERENCES ubicacions(id)          ON DELETE RESTRICT,
    nom               VARCHAR(255)        NOT NULL,
    tipus_pinso_id    INTEGER             REFERENCES tipus_pinso_cataleg(id)          ON DELETE RESTRICT,
    capacitat_kg      DECIMAL(12,2),
    estoc_actual_kg   DECIMAL(12,2)       NOT NULL DEFAULT 0,
    estoc_minim_kg    DECIMAL(12,2),
    preu_mitja_kg     DECIMAL(10,4)       NOT NULL DEFAULT 0,
    zona_vinculada_id INTEGER             REFERENCES zones_infraestructura(id)        ON DELETE SET NULL,
    estat             estat_magatzem_enum NOT NULL DEFAULT 'Actiu',
    creat_el          TIMESTAMPTZ         NOT NULL DEFAULT NOW(),
    actualitzat_el    TIMESTAMPTZ         NOT NULL DEFAULT NOW(),
    CONSTRAINT sitges_estoc_positiu CHECK (estoc_actual_kg >= 0)
    -- Validació que zona_vinculada_id és NAU_ANIMALS o PASTURA: trigger trg_sitges_zona_vinculada
);

COMMENT ON COLUMN sitges.estoc_minim_kg IS
    'Llindar d''alerta d''estoc mínim específic per a aquesta sitja. Si NULL, hereta el valor de configuracio_general.';
COMMENT ON COLUMN sitges.tipus_pinso_id IS
    'Tipus de pinso emmagatzemat, referenciant tipus_pinso_cataleg. ON DELETE RESTRICT: no es pot eliminar un tipus de pinso del catàleg mentre hi hagi sitges que l''utilitzin.';
COMMENT ON COLUMN sitges.zona_vinculada_id IS
    'Nau o pastura on habitualment es consumeix el contingut d''aquesta sitja (opcional). Si s''informa, el formulari de Consums Massius precompleta i bloqueja el Destí automàticament.';
COMMENT ON COLUMN sitges.preu_mitja_kg IS
    'Preu mitjà ponderat de compra per kg, recalculat a cada entrada d''estoc (registrarEntradaEstoc). 0 si encara no s''ha registrat cap entrada amb preu.';


CREATE TABLE magatzems_farratge (
    id                     SERIAL PRIMARY KEY,
    ubicacio_id            INTEGER             NOT NULL REFERENCES ubicacions(id)              ON DELETE RESTRICT,
    nom                    VARCHAR(255)        NOT NULL,
    tipus_magatzem_id      INTEGER             NOT NULL REFERENCES tipus_magatzem_cataleg(id)   ON DELETE RESTRICT,
    estoc_actual_tones     DECIMAL(12,3)       NOT NULL DEFAULT 0,
    capacitat_maxima_tones DECIMAL(12,3),
    pes_mitja_bala_kg      DECIMAL(8,2),
    estoc_minim_tones      DECIMAL(12,3),
    preu_mitja_tona        DECIMAL(12,2)       NOT NULL DEFAULT 0,
    zona_vinculada_id      INTEGER             REFERENCES zones_infraestructura(id)             ON DELETE SET NULL,
    estat                  estat_magatzem_enum NOT NULL DEFAULT 'Actiu',
    creat_el               TIMESTAMPTZ         NOT NULL DEFAULT NOW(),
    actualitzat_el         TIMESTAMPTZ         NOT NULL DEFAULT NOW(),
    -- Vinculació directa a ubicacions des de juliol 2026 (abans calia una zona
    -- de tipus COBERT_EMMAGATZEMATGE pel mig — vegeu 14_migracio_magatzems_granja_directa_v3.sql).
    -- Validació que zona_vinculada_id és NAU_ANIMALS o PASTURA: trigger trg_magatzem_zona_vinculada
    CONSTRAINT magatzem_estoc_positiu CHECK (estoc_actual_tones >= 0)
);

COMMENT ON COLUMN magatzems_farratge.pes_mitja_bala_kg IS
    'Pes mitjà en kg per bala. Necessari per convertir "Unitats" a kg en el formulari de consums massius.';
COMMENT ON COLUMN magatzems_farratge.estoc_minim_tones IS
    'Llindar d''alerta específic. Si NULL, hereta el valor de configuracio_general.';
COMMENT ON COLUMN magatzems_farratge.nom IS
    'Nom propi del magatzem — abans es mostrava el nom de la zona (cobert) on vivia; ara és una columna pròpia perquè ja no hi ha zona.';
COMMENT ON COLUMN magatzems_farratge.ubicacio_id IS
    'Granja on es troba el magatzem. Vinculació directa des de juliol 2026 — abans calia una zona de tipus COBERT_EMMAGATZEMATGE pel mig.';
COMMENT ON COLUMN magatzems_farratge.tipus_magatzem_id IS
    'Tipus de magatzem (catàleg tancat: Palla, Alfals, Llet en pols...). Abans "tipus_farratge", text lliure.';
COMMENT ON COLUMN magatzems_farratge.zona_vinculada_id IS
    'Nau/pastura on s''acredita el consum (per a la precompleció del Destí als Consums Massius) — concepte DIFERENT d''ubicacio_id, sense canvis en aquesta migració.';
COMMENT ON COLUMN magatzems_farratge.preu_mitja_tona IS
    'Preu mitjà ponderat de compra per tona, recalculat a cada entrada d''estoc (registrarEntradaEstoc). 0 si encara no s''ha registrat cap entrada amb preu.';


-- ----------------------------------------------------------------
-- Entrades d'estoc (sitges i magatzems de farratge)
-- ----------------------------------------------------------------

CREATE TABLE entrades_estoc (
    id            SERIAL PRIMARY KEY,
    tipus         VARCHAR(10)   NOT NULL,
    sitja_id      INTEGER       REFERENCES sitges(id)             ON DELETE RESTRICT,
    magatzem_id   INTEGER       REFERENCES magatzems_farratge(id) ON DELETE RESTRICT,
    data          DATE          NOT NULL,
    quantitat     DECIMAL(12,3) NOT NULL,
    preu_total    DECIMAL(12,2),
    nombre_bales  DECIMAL(10,2),
    registrat_per INTEGER       REFERENCES public.users(id) ON DELETE SET NULL,
    creat_el      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    CONSTRAINT entrades_estoc_tipus_check     CHECK (tipus IN ('sitja', 'magatzem')),
    CONSTRAINT entrades_estoc_quantitat_positiva CHECK (quantitat > 0),
    CONSTRAINT entrades_estoc_preu_valid       CHECK (preu_total IS NULL OR preu_total >= 0),
    CONSTRAINT entrades_estoc_nombre_bales_check CHECK (nombre_bales IS NULL OR nombre_bales > 0),
    CONSTRAINT entrades_estoc_origen_check CHECK (
        (tipus = 'sitja'    AND sitja_id    IS NOT NULL AND magatzem_id IS NULL) OR
        (tipus = 'magatzem' AND magatzem_id IS NOT NULL AND sitja_id    IS NULL)
    )
);

CREATE INDEX idx_entrades_estoc_data     ON entrades_estoc(data);
CREATE INDEX idx_entrades_estoc_sitja    ON entrades_estoc(sitja_id)    WHERE sitja_id    IS NOT NULL;
CREATE INDEX idx_entrades_estoc_magatzem ON entrades_estoc(magatzem_id) WHERE magatzem_id IS NOT NULL;
CREATE INDEX idx_entrades_estoc_pendents ON entrades_estoc(preu_total)  WHERE preu_total  IS NULL;

COMMENT ON TABLE entrades_estoc IS
    'Historial datat de cada entrada d''estoc a una sitja o magatzem de farratge. preu_total NULL = entrada pendent de preu (es pot completar més tard des de "Entrades pendents de preu", que repercuteix el preu al preu mitjà ponderat i als consums ja registrats des de la data d''aquesta entrada).';
COMMENT ON COLUMN entrades_estoc.preu_total IS
    'Cost total pagat per aquesta quantitat. NULL si encara es desconeix — a diferència del comportament antic, NO es tracta com 0 (que diluïa el preu mitjà cap avall).';
COMMENT ON COLUMN entrades_estoc.nombre_bales IS
    'Nombre de bales d''aquesta entrada concreta, opcional — típicament informat per a magatzems de tipus "Palla". Purament informatiu, no es fa servir per calcular estoc ni cost.';


-- ----------------------------------------------------------------
-- Catàleg de races
-- ----------------------------------------------------------------

CREATE TABLE races_cataleg (
    id        SERIAL PRIMARY KEY,
    nom_raca  VARCHAR(100) NOT NULL,
    es_global BOOLEAN      NOT NULL DEFAULT FALSE,
    creat_el  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT races_nom_unic UNIQUE (nom_raca)
);

CREATE INDEX idx_races_global ON races_cataleg(es_global);

COMMENT ON COLUMN races_cataleg.es_global IS
    'TRUE = raça estàndard precarregada (Frisona, Limousin...). FALSE = raça personalitzada per aquest tenant.';
COMMENT ON TABLE races_cataleg IS
    'Les races amb es_global=TRUE es precarreguen automàticament en crear el schema tenant. El tenant pot afegir-ne de pròpies.';


-- ----------------------------------------------------------------
-- Lots i animals
-- ----------------------------------------------------------------

CREATE TABLE lots (
    id           SERIAL PRIMARY KEY,
    nom_lot      VARCHAR(100) NOT NULL,
    data_creacio DATE         NOT NULL DEFAULT CURRENT_DATE,
    creat_el     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);


CREATE TABLE animals (
    id             SERIAL PRIMARY KEY,
    dib            VARCHAR(50)     NOT NULL UNIQUE,
    raca_id        INTEGER         REFERENCES races_cataleg(id) ON DELETE SET NULL,
    data_naixement DATE,
    estat_salut    estat_salut_enum NOT NULL DEFAULT 'Sa',
    sexe           sexe_enum,
    estat_actiu    BOOLEAN          NOT NULL DEFAULT TRUE,
    preu_compra    DECIMAL(10,2),
    creat_el       TIMESTAMPTZ      NOT NULL DEFAULT NOW(),
    actualitzat_el TIMESTAMPTZ      NOT NULL DEFAULT NOW(),
    CONSTRAINT animals_preu_compra_positiu CHECK (preu_compra IS NULL OR preu_compra >= 0)
);

-- Índex estàndard
CREATE INDEX idx_animals_actiu ON animals(estat_actiu);
CREATE INDEX idx_animals_raca  ON animals(raca_id);

-- Índex de text complet per cerca ràpida pel DIB (parcial, com fa el cercador)
CREATE INDEX idx_animals_dib_trgm ON animals USING gin (dib extensions.gin_trgm_ops);

COMMENT ON COLUMN animals.dib IS
    'Identificador oficial únic de l''animal (Document d''Identificació Bovina). El crotal físic a l''orella porta el mateix número — no és un camp separat.';
COMMENT ON COLUMN animals.estat_actiu IS
    'Mai s''esborra un animal. estat_actiu=FALSE indica baixa (venda o mort). L''historial es preserva sempre.';
COMMENT ON COLUMN animals.estat_salut IS
    'Estat actual. Els canvis queden enregistrats a historial_estat_salut per traçabilitat clínica.';
COMMENT ON COLUMN animals.preu_compra IS
    'Preu de compra de l''animal, opcional. Introduït a l''alta massiva (per animal, o repartit a parts iguals des d''un import total del lot) — NULL si es desconeix o l''animal ha nascut a la granja. Font del "cost d''adquisició" al mòdul de Costos.';
COMMENT ON INDEX  idx_animals_dib_trgm IS
    'Índex trigram per a cerques parcials ràpides per crotal (LIKE, ILIKE). Requereix extensió pg_trgm.';


-- ----------------------------------------------------------------
-- MILLORA: Historial d'estat de salut
-- ----------------------------------------------------------------

CREATE TABLE historial_estat_salut (
    id          BIGSERIAL PRIMARY KEY,
    animal_id   INTEGER          NOT NULL REFERENCES animals(id) ON DELETE RESTRICT,
    estat_antic estat_salut_enum NOT NULL,
    estat_nou   estat_salut_enum NOT NULL,
    motiu       TEXT,
    canviat_per INTEGER          REFERENCES public.users(id) ON DELETE SET NULL,
    canviat_el  TIMESTAMPTZ      NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_historial_salut_animal ON historial_estat_salut(animal_id, canviat_el DESC);

COMMENT ON TABLE historial_estat_salut IS
    'Registre cronològic de tots els canvis d''estat de salut d''un animal. Permet traçabilitat clínica completa. Populat automàticament pel trigger trg_animals_historial_salut.';


-- ----------------------------------------------------------------
-- Distribució d'animals (lot + cort)
-- ----------------------------------------------------------------

CREATE TABLE distribucio_animals (
    id           SERIAL PRIMARY KEY,
    animal_id    INTEGER     NOT NULL REFERENCES animals(id)  ON DELETE RESTRICT,
    lot_id       INTEGER     REFERENCES lots(id)              ON DELETE SET NULL,
    cort_id      INTEGER     REFERENCES corts(id)             ON DELETE SET NULL,
    zona_id      INTEGER     REFERENCES zones_infraestructura(id) ON DELETE SET NULL,
    data_entrada DATE        NOT NULL DEFAULT CURRENT_DATE,
    data_sortida DATE,
    creat_el     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT distribucio_dates_check CHECK (data_sortida IS NULL OR data_sortida >= data_entrada),
    -- Un animal està ubicat via cort_id (nau implícita) O via zona_id
    -- (nau directa, sense cort concreta encara) — mai els dos alhora.
    CONSTRAINT distribucio_cort_o_zona_check CHECK (cort_id IS NULL OR zona_id IS NULL)
);

CREATE INDEX idx_distribucio_animal ON distribucio_animals(animal_id);
CREATE INDEX idx_distribucio_lot    ON distribucio_animals(lot_id);
CREATE INDEX idx_distribucio_zona   ON distribucio_animals(zona_id);
CREATE INDEX idx_distribucio_activa ON distribucio_animals(animal_id) WHERE data_sortida IS NULL;

COMMENT ON INDEX idx_distribucio_activa IS
    'Índex parcial per recuperar ràpidament la distribució activa d''un animal (data_sortida IS NULL).';


-- ----------------------------------------------------------------
-- Registres de producció
-- ----------------------------------------------------------------

CREATE TABLE registre_pes (
    id            SERIAL PRIMARY KEY,
    animal_id     INTEGER       NOT NULL REFERENCES animals(id) ON DELETE RESTRICT,
    data          DATE          NOT NULL,
    pes_kg        DECIMAL(8,2)  NOT NULL,
    registrat_per INTEGER       REFERENCES public.users(id) ON DELETE SET NULL,
    creat_el      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    CONSTRAINT pes_positiu CHECK (pes_kg > 0)
);

CREATE INDEX idx_pes_animal_data ON registre_pes(animal_id, data DESC);


CREATE TABLE registre_llet (
    id            SERIAL PRIMARY KEY,
    animal_id     INTEGER       NOT NULL REFERENCES animals(id) ON DELETE RESTRICT,
    data          DATE          NOT NULL,
    litres        DECIMAL(8,2)  NOT NULL,
    registrat_per INTEGER       REFERENCES public.users(id) ON DELETE SET NULL,
    creat_el      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    CONSTRAINT litres_positius CHECK (litres >= 0)
);

CREATE INDEX idx_llet_animal_data ON registre_llet(animal_id, data DESC);


-- ----------------------------------------------------------------
-- Logística d'alimentació
-- ----------------------------------------------------------------

CREATE TABLE consums_pinso_nau (
    id            SERIAL PRIMARY KEY,
    zona_id       INTEGER       NOT NULL REFERENCES zones_infraestructura(id) ON DELETE RESTRICT,
    sitge_id      INTEGER       NOT NULL REFERENCES sitges(id)                ON DELETE RESTRICT,
    data          DATE          NOT NULL,
    kg_consumits  DECIMAL(10,2) NOT NULL,
    cost_total    DECIMAL(12,2),
    registrat_per INTEGER       REFERENCES public.users(id) ON DELETE SET NULL,
    creat_el      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    CONSTRAINT kg_positius CHECK (kg_consumits > 0)
);

CREATE INDEX idx_consums_pinso_data ON consums_pinso_nau(data DESC);

COMMENT ON COLUMN consums_pinso_nau.cost_total IS
    'Cost del consum, calculat com kg_consumits × preu_mitja_kg de la sitja EN EL MOMENT del consum (snapshot — no es recalcula si el preu mitjà canvia després). NULL en consums anteriors a aquesta migració.';


CREATE TABLE moviments_farratge (
    id               SERIAL PRIMARY KEY,
    magatzem_id      INTEGER            NOT NULL REFERENCES magatzems_farratge(id)     ON DELETE RESTRICT,
    zona_desti_id    INTEGER            NOT NULL REFERENCES zones_infraestructura(id)  ON DELETE RESTRICT,
    data             DATE               NOT NULL,
    quantitat        DECIMAL(12,3)      NOT NULL,
    unitat           unitat_mesura_enum NOT NULL,
    quantitat_kg_real DECIMAL(12,3)     NOT NULL,
    cost_total       DECIMAL(12,2),
    registrat_per    INTEGER            REFERENCES public.users(id) ON DELETE SET NULL,
    creat_el         TIMESTAMPTZ        NOT NULL DEFAULT NOW(),
    CONSTRAINT quantitat_positiva CHECK (quantitat > 0)
);

CREATE INDEX idx_moviments_farratge_data     ON moviments_farratge(data DESC);
CREATE INDEX idx_moviments_farratge_magatzem ON moviments_farratge(magatzem_id);

COMMENT ON COLUMN moviments_farratge.quantitat_kg_real IS
    'Sempre en kg. Si unitat=Unitats (bales), = quantitat * pes_mitja_bala_kg del magatzem origen.';
COMMENT ON COLUMN moviments_farratge.cost_total IS
    'Cost del moviment, calculat com (quantitat_kg_real / 1000) × preu_mitja_tona del magatzem EN EL MOMENT del consum (snapshot). NULL en moviments anteriors a aquesta migració.';


-- ----------------------------------------------------------------
-- Mòdul sanitari
-- ----------------------------------------------------------------

-- Catàleg de medicaments (dades mestres). Separat de "medicaments" (entrades
-- d'estoc/compra concretes) des de 10_migracio_cataleg_medicaments_v2.sql.
CREATE TABLE medicaments_cataleg (
    id                 SERIAL PRIMARY KEY,
    nom_medicament     VARCHAR(255) NOT NULL,
    principi_actiu     VARCHAR(255) NOT NULL,
    posologia_standard TEXT,
    dies_supressio     INTEGER      NOT NULL,
    es_barreja         BOOLEAN      NOT NULL DEFAULT FALSE,
    creat_el           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT medicaments_cataleg_nom_unic UNIQUE (nom_medicament),
    CONSTRAINT medicaments_cataleg_dies_supressio_valid CHECK (dies_supressio >= 0)
);

COMMENT ON TABLE medicaments_cataleg IS
    'Dades mestres de cada medicament (nom, principi actiu, posologia, dies de supressió). Separat de medicaments (entrades d''estoc/compra) des de juliol 2026.';
COMMENT ON COLUMN medicaments_cataleg.dies_supressio IS
    'Dies d''espera obligatoris abans de vendre l''animal tractat. Genera bloqueig comercial automàtic.';
COMMENT ON COLUMN medicaments_cataleg.es_barreja IS
    'TRUE si aquest medicament del catàleg és una barreja creada a partir d''altres medicaments de l''estoc (veure barreges_components), no un medicament comprat directament.';


-- Entrades d'estoc/compra d'un medicament del catàleg
CREATE TABLE medicaments (
    id                    SERIAL PRIMARY KEY,
    medicament_cataleg_id INTEGER       NOT NULL REFERENCES medicaments_cataleg(id) ON DELETE RESTRICT,
    lot                   VARCHAR(100)  NOT NULL,
    nombre_unitats        DECIMAL(10,3) NOT NULL,
    unitat_paquet         VARCHAR(20)   NOT NULL,
    quantitat_per_unitat  DECIMAL(10,3) NOT NULL,
    unitat_contingut      VARCHAR(20)   NOT NULL,
    preu_compra           DECIMAL(10,2) NOT NULL,
    creat_el              TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    actualitzat_el        TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    CONSTRAINT medicament_preu_positiu               CHECK (preu_compra >= 0),
    CONSTRAINT medicaments_nombre_unitats_valid       CHECK (nombre_unitats >= 0),
    CONSTRAINT medicaments_quantitat_per_unitat_valid CHECK (quantitat_per_unitat > 0)
);

COMMENT ON COLUMN medicaments.medicament_cataleg_id IS
    'Referència al medicament del catàleg (medicaments_cataleg). ON DELETE RESTRICT: no es pot eliminar un medicament del catàleg mentre hi hagi entrades d''estoc que el referenciïn.';
COMMENT ON COLUMN medicaments.nombre_unitats IS
    'Nombre d''ampolles/sobres/unitats restants. Pot quedar amb decimals després de consumir dosi parcial d''una unitat (Ex: 9,4 ampolles). L''estoc total = nombre_unitats × quantitat_per_unitat.';
COMMENT ON COLUMN medicaments.quantitat_per_unitat IS
    'Quantitat que conté cada ampolla/sobre (Ex: 50 ml). Fix un cop creada l''entrada — no varia amb el consum.';


CREATE TABLE tractaments (
    id                         SERIAL PRIMARY KEY,
    animal_id                  INTEGER       NOT NULL REFERENCES animals(id)     ON DELETE RESTRICT,
    medicament_id               INTEGER       NOT NULL REFERENCES medicaments(id)  ON DELETE RESTRICT,
    data_inici                  DATE          NOT NULL,
    data_fi_prevista             DATE,
    data_fi_real                 DATE,
    dosi_aplicada                DECIMAL(10,3),
    unitat_dosi                  VARCHAR(20),
    data_alliberament            DATE,
    -- Calculat automàticament pel trigger trg_tractaments_alliberament:
    -- data_inici + dies_supressio del medicament del catàleg associat
    bloqueig_moviment_dies       INTEGER,
    data_fi_bloqueig_moviment    DATE,
    -- Calculat automàticament pel mateix trigger: data_inici + bloqueig_moviment_dies
    cost_calculat                 DECIMAL(10,2),
    notes                        TEXT,
    aplicat_per                  INTEGER       REFERENCES public.users(id) ON DELETE SET NULL,
    creat_el                     TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    CONSTRAINT tractament_dates_check CHECK (data_fi_prevista IS NULL OR data_fi_prevista >= data_inici),
    CONSTRAINT tractament_bloqueig_moviment_dies_positiu CHECK (bloqueig_moviment_dies IS NULL OR bloqueig_moviment_dies >= 0)
);

CREATE INDEX idx_tractaments_animal            ON tractaments(animal_id);
CREATE INDEX idx_tractaments_alliberament      ON tractaments(data_alliberament)
    WHERE data_alliberament IS NOT NULL;
CREATE INDEX idx_tractaments_bloqueig_moviment ON tractaments(data_fi_bloqueig_moviment)
    WHERE data_fi_bloqueig_moviment IS NOT NULL;

COMMENT ON COLUMN tractaments.data_alliberament IS
    'Data a partir de la qual l''animal pot ser comercialitzat. Calculada automàticament pel trigger: data_inici + dies_supressio del medicament.';
COMMENT ON COLUMN tractaments.bloqueig_moviment_dies IS
    'Dies durant els quals l''animal queda bloquejat de moviment fora de la granja des de data_inici, opcional i independent del dies_supressio del medicament. Informat des del check "Bloquejat de moviment" del formulari d''aplicar tractament.';
COMMENT ON COLUMN tractaments.data_fi_bloqueig_moviment IS
    'Data a partir de la qual l''animal pot sortir de la granja (Escorxador/Abarrar). Calculada automàticament pel trigger: data_inici + bloqueig_moviment_dies. NULL si no s''ha marcat cap bloqueig de moviment.';
COMMENT ON COLUMN tractaments.cost_calculat IS
    'Cost del tractament: (dosi_aplicada / quantitat_per_unitat) × preu_compra del medicament, calculat en el moment d''aplicar el tractament (snapshot, no es recalcula si el preu del medicament canvia després). NULL si no hi havia dosi_aplicada.';


-- ----------------------------------------------------------------
-- Log de tractaments eliminats (traçabilitat clínica dels DELETE)
-- ----------------------------------------------------------------

CREATE TABLE tractaments_eliminats_log (
    id                      SERIAL PRIMARY KEY,
    tractament_id_original  INTEGER      NOT NULL,
    animal_id               INTEGER      NOT NULL REFERENCES animals(id),
    animal_dib              VARCHAR(50)  NOT NULL,
    nom_medicament          VARCHAR(255) NOT NULL,
    data_inici              DATE         NOT NULL,
    data_alliberament       DATE,
    dosi_aplicada           DECIMAL(10,3),
    unitat_dosi              VARCHAR(20),
    motiu                    VARCHAR(100) NOT NULL,
    motiu_altres             TEXT,
    eliminat_per             INTEGER      NOT NULL REFERENCES public.users(id),
    eliminat_el              TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_tractaments_eliminats_animal ON tractaments_eliminats_log(animal_id);

COMMENT ON TABLE tractaments_eliminats_log IS
    'Còpia (snapshot) de les dades clau d''un tractament eliminat, amb el motiu. tractament_id_original NO és una FK (el registre original ja no existeix a tractaments després del DELETE) — es guarda només com a referència informativa.';
COMMENT ON COLUMN tractaments_eliminats_log.motiu IS
    'Motiu predefinit (Ex: "Error d''entrada", "Duplicat", "Dosi incorrecta", "Medicament incorrecte", "Altres"). Si motiu = "Altres", motiu_altres conté el text lliure introduït.';


-- ----------------------------------------------------------------
-- Barreges de medicaments (traçabilitat de mescles fetes a partir
-- d'entrades d'estoc existents)
-- ----------------------------------------------------------------

CREATE TABLE barreges_components (
    id                      SERIAL PRIMARY KEY,
    medicament_resultat_id  INTEGER       NOT NULL REFERENCES medicaments(id) ON DELETE CASCADE,
    medicament_origen_id    INTEGER       NOT NULL REFERENCES medicaments(id) ON DELETE RESTRICT,
    quantitat_utilitzada    DECIMAL(10,3) NOT NULL,
    creat_el                TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    CONSTRAINT barreges_quantitat_positiva CHECK (quantitat_utilitzada > 0)
);

CREATE INDEX idx_barreges_resultat ON barreges_components(medicament_resultat_id);
CREATE INDEX idx_barreges_origen   ON barreges_components(medicament_origen_id);

COMMENT ON TABLE barreges_components IS
    'Traçabilitat d''una barreja de medicaments: per cada entrada d''estoc resultant (medicament_resultat_id), quines entrades d''estoc origen s''hi van fer servir i en quina quantitat (en la unitat_contingut de l''origen).';
COMMENT ON COLUMN barreges_components.medicament_origen_id IS
    'ON DELETE RESTRICT: no es pot eliminar una entrada d''estoc que s''ha fet servir en una barreja, per no perdre traçabilitat clínica.';


-- ----------------------------------------------------------------
-- Baixes (vendes i morts)
-- ----------------------------------------------------------------

CREATE TABLE baixes (
    id                      SERIAL PRIMARY KEY,
    animal_id               INTEGER         NOT NULL REFERENCES animals(id) ON DELETE RESTRICT,
    motiu                   motiu_baixa_enum NOT NULL,
    data_baixa              DATE            NOT NULL,
    -- Camps de venda
    pes_viu_kg              DECIMAL(8,2),
    pes_canal_kg            DECIMAL(8,2),
    preu_kg                 DECIMAL(8,2),
    cost_transport          DECIMAL(10,2),
    comprador_escorxador    VARCHAR(255),
    -- Camps de mort
    causa_mort              VARCHAR(255),
    codi_recollida_cadavers VARCHAR(100),
    -- Camps de contracte d'abarrar (motiu = 'Abarrar')
    pes_entrada_kg          DECIMAL(8,2),
    pes_sortida_kg          DECIMAL(8,2),
    preu_kg_fins_llindar    DECIMAL(8,2),
    preu_kg_mes_llindar     DECIMAL(8,2),
    llindar_kg              DECIMAL(8,2)    NOT NULL DEFAULT 100,
    -- Auditoria
    registrat_per           INTEGER         REFERENCES public.users(id) ON DELETE SET NULL,
    creat_el                TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
    -- Validacions de negoci
    CONSTRAINT baixa_venda_check CHECK (
        motiu != 'Venda' OR (pes_viu_kg IS NOT NULL AND preu_kg IS NOT NULL)
    ),
    CONSTRAINT baixa_mort_check CHECK (
        motiu != 'Mort' OR (causa_mort IS NOT NULL AND codi_recollida_cadavers IS NOT NULL)
    )
);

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

CREATE INDEX idx_baixes_animal ON baixes(animal_id);
CREATE INDEX idx_baixes_motiu  ON baixes(motiu);
CREATE INDEX idx_baixes_data   ON baixes(data_baixa DESC);

COMMENT ON COLUMN baixes.codi_recollida_cadavers IS
    'Obligatori per a morts. Número de bitllet de l''empresa de retirada de cadàvers. Necessari per a DARP i assegurança.';


-- ----------------------------------------------------------------
-- Configuració general del tenant
-- ----------------------------------------------------------------

CREATE TABLE configuracio_general (
    id                          SERIAL PRIMARY KEY,
    estoc_minim_default_kg      DECIMAL(12,2) NOT NULL DEFAULT 500,
    estoc_minim_default_tones   DECIMAL(12,3) NOT NULL DEFAULT 1,
    timeout_inactivitat_minuts  INTEGER       NOT NULL DEFAULT 30,
    creat_el                    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    actualitzat_el               TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    CONSTRAINT un_sol_registre CHECK (id = 1),
    CONSTRAINT configuracio_general_timeout_valid CHECK (timeout_inactivitat_minuts >= 0)
);

INSERT INTO configuracio_general (id) VALUES (1);

COMMENT ON TABLE configuracio_general IS
    'Sempre exactament una fila per tenant. Valors de fallback per a magatzems sense estoc mínim específic.';
COMMENT ON COLUMN configuracio_general.timeout_inactivitat_minuts IS
    'Minuts d''inactivitat abans de desconnectar automàticament un usuari del tenant, per defecte. 0 = desactivat. Cada usuari el pot sobreescriure (public.users.timeout_inactivitat_minuts).';


-- ----------------------------------------------------------------
-- Presets de llet en pols (vedells mamons)
-- ----------------------------------------------------------------

CREATE TABLE presets_llet_pols (
    id                  SERIAL PRIMARY KEY,
    nom                 VARCHAR(100)  NOT NULL,
    preu_compra_sac_kg  DECIMAL(10,4) NOT NULL,
    dosi_standard_g_dia DECIMAL(10,2) NOT NULL,
    preu_repercutit_dia DECIMAL(10,4) GENERATED ALWAYS AS
                        ((dosi_standard_g_dia / 1000.0) * preu_compra_sac_kg) STORED,
    actiu               BOOLEAN       NOT NULL DEFAULT TRUE,
    creat_el            TIMESTAMPTZ   NOT NULL DEFAULT NOW()
    -- Sense actualitzat_el: un preset no es modifica mai, se'n crea un de nou
);

COMMENT ON TABLE presets_llet_pols IS
    'Un preset no es modifica: quan canvia el preu es crea un preset nou i l''anterior es marca actiu=FALSE.';
COMMENT ON COLUMN presets_llet_pols.preu_repercutit_dia IS
    'Camp calculat automàticament: (dosi_standard_g_dia / 1000) * preu_compra_sac_kg. Cost diari per vedell.';


-- ----------------------------------------------------------------
-- Catàleg de fórmules de llet en pols (vedells mamons)
-- Pensat per a un futur mòdul de costos de vedells — no vinculat
-- directament a magatzems.
-- ----------------------------------------------------------------

CREATE TABLE tipus_llet_cataleg (
    id       SERIAL PRIMARY KEY,
    codi     VARCHAR(50)  NOT NULL UNIQUE,
    nom      VARCHAR(255) NOT NULL,
    creat_el TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE tipus_llet_cataleg IS
    'Catàleg de fórmules/composicions de llet en pols, amb la seva composició a component_llet. Pensat per a un futur mòdul de costos de vedells mamons — no vinculat directament a magatzems.';


CREATE TABLE component_llet (
    id             SERIAL PRIMARY KEY,
    tipus_llet_id  INTEGER      NOT NULL REFERENCES tipus_llet_cataleg(id) ON DELETE CASCADE,
    nom_component  VARCHAR(255) NOT NULL,
    percentatge    DECIMAL(5,2) NOT NULL,
    CONSTRAINT component_llet_percentatge_valid CHECK (percentatge > 0 AND percentatge <= 100)
);

CREATE INDEX idx_component_llet_tipus ON component_llet(tipus_llet_id);


-- ----------------------------------------------------------------
-- Llistats personalitzables (mòdul Llistats, agost 2026 —
-- database/30_migracio_llistats.sql)
-- ----------------------------------------------------------------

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

COMMENT ON TABLE llistats_desats IS
    'Definicions d''informes personalitzables desats pel mòdul Llistats: origen, columnes seleccionades, filtres i ordre. La traducció a SQL viu al servidor (src/lib/db/queries/llistats.ts), mai al client.';


-- ================================================================
-- BLOC 3B — ÍNDEXS ADDICIONALS DE RENDIMENT (auditoria BD, agost 2026)
-- ================================================================
-- Mateixos 21 índexs de database/27_millores_indexs_rendiment.sql
-- (aplicats manualment a tenant_00001 via CREATE INDEX CONCURRENTLY),
-- afegits aquí perquè qualsevol tenant nou neixi ja amb ells. Com que
-- aquest schema es crea buit i d'un sol cop (sense contenció
-- d'escriptures concurrents), no cal CONCURRENTLY aquí — a diferència
-- del fitxer 27, que sí que l'usa perquè s'aplica sobre un tenant en
-- producció.
--
-- NOTA: alguns d'aquests índexs cobreixen columnes/taules
-- (medicaments.medicament_cataleg_id, sitges.tipus_pinso_id,
-- sitges.zona_vinculada_id, magatzems_farratge.tipus_magatzem_id/
-- ubicacio_id/zona_vinculada_id, entrades_estoc,
-- tractaments_eliminats_log) introduïdes per migracions incrementals
-- posteriors (06+). Aquesta plantilla ja les ha retro-integrat més
-- amunt (agost 2026), de manera que totes les taules/columnes que
-- referencien aquests índexs ja existeixen abans d'arribar aquí.
-- ----------------------------------------------------------------

-- PRIORITAT ALTA
CREATE INDEX idx_distribucio_cort_activa
    ON distribucio_animals(cort_id)
    WHERE data_sortida IS NULL;

CREATE INDEX idx_consums_pinso_sitge_data
    ON consums_pinso_nau(sitge_id, data);

CREATE INDEX idx_moviments_farratge_zona_desti
    ON moviments_farratge(zona_desti_id);

-- PRIORITAT MITJANA
CREATE INDEX idx_corts_zona
    ON corts(zona_id);

CREATE INDEX idx_tractaments_medicament
    ON tractaments(medicament_id);

CREATE INDEX idx_medicaments_cataleg
    ON medicaments(medicament_cataleg_id);

CREATE INDEX idx_sitges_tipus_pinso
    ON sitges(tipus_pinso_id);

CREATE INDEX idx_magatzems_tipus_magatzem
    ON magatzems_farratge(tipus_magatzem_id);

CREATE INDEX idx_consums_pinso_zona
    ON consums_pinso_nau(zona_id);

-- PRIORITAT BAIXA
CREATE INDEX idx_baixes_registrat_per
    ON baixes(registrat_per);

CREATE INDEX idx_consums_pinso_registrat_per
    ON consums_pinso_nau(registrat_per);

CREATE INDEX idx_entrades_estoc_registrat_per
    ON entrades_estoc(registrat_per);

CREATE INDEX idx_historial_salut_canviat_per
    ON historial_estat_salut(canviat_per);

CREATE INDEX idx_magatzems_ubicacio
    ON magatzems_farratge(ubicacio_id);

CREATE INDEX idx_magatzems_zona_vinculada
    ON magatzems_farratge(zona_vinculada_id)
    WHERE zona_vinculada_id IS NOT NULL;

CREATE INDEX idx_moviments_farratge_registrat_per
    ON moviments_farratge(registrat_per);

CREATE INDEX idx_registre_llet_registrat_per
    ON registre_llet(registrat_per);

CREATE INDEX idx_registre_pes_registrat_per
    ON registre_pes(registrat_per);

CREATE INDEX idx_sitges_ubicacio
    ON sitges(ubicacio_id);

CREATE INDEX idx_sitges_zona_vinculada
    ON sitges(zona_vinculada_id)
    WHERE zona_vinculada_id IS NOT NULL;

CREATE INDEX idx_tractaments_aplicat_per
    ON tractaments(aplicat_per);

CREATE INDEX idx_tractaments_eliminats_eliminat_per
    ON tractaments_eliminats_log(eliminat_per);


-- ================================================================
-- BLOC 4 — TRIGGERS
-- ================================================================

-- ----------------------------------------------------------------
-- T1: updated_at automàtic per a les taules del schema tenant
-- (Els triggers de public.tenants i public.users ja es creen
--  a 01_schema_public.sql — no es repeteixen aquí)
-- ----------------------------------------------------------------

CREATE TRIGGER trg_sitges_updated_at
    BEFORE UPDATE ON sitges
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

CREATE TRIGGER trg_magatzems_updated_at
    BEFORE UPDATE ON magatzems_farratge
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

CREATE TRIGGER trg_animals_updated_at
    BEFORE UPDATE ON animals
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

CREATE TRIGGER trg_medicaments_updated_at
    BEFORE UPDATE ON medicaments
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

CREATE TRIGGER trg_configuracio_updated_at
    BEFORE UPDATE ON configuracio_general
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

CREATE TRIGGER trg_llistats_updated_at
    BEFORE UPDATE ON llistats_desats
    FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


-- ----------------------------------------------------------------
-- T2: Validació que una CORT pertany a una zona NAU_ANIMALS
-- ----------------------------------------------------------------

CREATE OR REPLACE FUNCTION fn_valida_zona_cort()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = tenant_00001, public
AS $$
DECLARE
    v_tipus tipus_zona_enum;
BEGIN
    SELECT tipus_zona INTO v_tipus
    FROM zones_infraestructura
    WHERE id = NEW.zona_id;

    IF v_tipus IS DISTINCT FROM 'NAU_ANIMALS' THEN
        RAISE EXCEPTION
            'La zona_id % té tipus "%". Una cort només pot pertànyer a una zona de tipus NAU_ANIMALS.',
            NEW.zona_id, v_tipus;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_corts_valida_zona
    BEFORE INSERT OR UPDATE OF zona_id ON corts
    FOR EACH ROW EXECUTE FUNCTION fn_valida_zona_cort();


-- ----------------------------------------------------------------
-- T3: Validació que un MAGATZEM pertany a una zona COBERT_EMMAGATZEMATGE
-- ----------------------------------------------------------------

CREATE OR REPLACE FUNCTION fn_valida_zona_magatzem()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = tenant_00001, public
AS $$
DECLARE
    v_tipus tipus_zona_enum;
BEGIN
    SELECT tipus_zona INTO v_tipus
    FROM zones_infraestructura
    WHERE id = NEW.zona_id;

    IF v_tipus IS DISTINCT FROM 'COBERT_EMMAGATZEMATGE' THEN
        RAISE EXCEPTION
            'La zona_id % té tipus "%". Un magatzem de farratge només pot pertànyer a una zona de tipus COBERT_EMMAGATZEMATGE.',
            NEW.zona_id, v_tipus;
    END IF;

    RETURN NEW;
END;
$$;

-- NOTA: trg_magatzems_valida_zona ha estat retirat (i amb ell l'ús de
-- fn_valida_zona_magatzem) des de 14_migracio_magatzems_granja_directa_v3.sql:
-- magatzems_farratge ja no té columna zona_id (vinculació directa a
-- ubicacio_id). La funció fn_valida_zona_magatzem es manté definida més
-- amunt només per paritat amb l'schema real de tenant_00001 (queda òrfena,
-- sense cap trigger que l'invoqui); no cal ni s'ha de tornar a enganxar
-- a un trigger.


-- ----------------------------------------------------------------
-- T4: Càlcul automàtic de data_alliberament i data_fi_bloqueig_moviment
-- en INSERT de tractament
-- ----------------------------------------------------------------

CREATE OR REPLACE FUNCTION fn_calcula_data_alliberament()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = tenant_00001, public
AS $$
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
$$;

CREATE TRIGGER trg_tractaments_alliberament
    BEFORE INSERT ON tractaments
    FOR EACH ROW EXECUTE FUNCTION fn_calcula_data_alliberament();

COMMENT ON FUNCTION fn_calcula_data_alliberament() IS
    'Calcula data_alliberament = data_inici + dies_supressio del medicament (via medicaments_cataleg) i data_fi_bloqueig_moviment = data_inici + bloqueig_moviment_dies (si aquest darrer s''ha informat). Si dies_supressio=0, data_alliberament = data_inici (sense bloqueig).';


-- ----------------------------------------------------------------
-- T5: Historial automàtic de canvis d'estat de salut
-- ----------------------------------------------------------------

CREATE OR REPLACE FUNCTION fn_registra_canvi_estat_salut()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = tenant_00001, public
AS $$
BEGIN
    -- Només registra si l'estat de salut ha canviat realment
    IF NEW.estat_salut IS DISTINCT FROM OLD.estat_salut THEN
        INSERT INTO historial_estat_salut (
            animal_id,
            estat_antic,
            estat_nou,
            canviat_el
        ) VALUES (
            NEW.id,
            OLD.estat_salut,
            NEW.estat_salut,
            NOW()
        );
        -- Nota: canviat_per s'ha d'informar des de l'aplicació via
        -- UPDATE animals SET estat_salut=X, _canviat_per=Y
        -- o bé l'aplicació insereix directament a historial_estat_salut
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_animals_historial_salut
    BEFORE UPDATE OF estat_salut ON animals
    FOR EACH ROW EXECUTE FUNCTION fn_registra_canvi_estat_salut();

COMMENT ON FUNCTION fn_registra_canvi_estat_salut() IS
    'Insereix automàticament un registre a historial_estat_salut quan canvia l''estat_salut d''un animal. El camp canviat_per s''ha d''informar des de la capa d''aplicació.';


-- ----------------------------------------------------------------
-- T6: Validació que zona_vinculada_id (sitges / magatzems_farratge)
-- és una nau d'animals o una pastura, mai un cobert d'emmagatzematge
-- ----------------------------------------------------------------

CREATE OR REPLACE FUNCTION trg_fn_valida_zona_vinculada()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = tenant_00001, public
AS $$
DECLARE
    v_tipus zones_infraestructura.tipus_zona%TYPE;
BEGIN
    IF NEW.zona_vinculada_id IS NULL THEN
        RETURN NEW;
    END IF;

    SELECT tipus_zona INTO v_tipus
    FROM zones_infraestructura
    WHERE id = NEW.zona_vinculada_id;

    IF v_tipus NOT IN ('NAU_ANIMALS', 'PASTURA') THEN
        RAISE EXCEPTION
            'La zona vinculada ha de ser una nau d''animals o una pastura (és %). Un cobert d''emmagatzematge no consumeix aliment, no té sentit vincular-hi un magatzem.',
            v_tipus;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_sitges_zona_vinculada
    BEFORE INSERT OR UPDATE OF zona_vinculada_id ON sitges
    FOR EACH ROW EXECUTE FUNCTION trg_fn_valida_zona_vinculada();

CREATE TRIGGER trg_magatzem_zona_vinculada
    BEFORE INSERT OR UPDATE OF zona_vinculada_id ON magatzems_farratge
    FOR EACH ROW EXECUTE FUNCTION trg_fn_valida_zona_vinculada();


-- ================================================================
-- BLOC 5 — VISTES
-- ================================================================

-- Vista: animals actius amb distribució actual
CREATE VIEW v_animals_actius AS
SELECT
    a.id,
    a.dib,
    r.nom_raca,
    a.data_naixement,
    a.estat_salut,
    a.sexe,
    l.nom_lot,
    c.codi_cort,
    z.nom  AS nom_zona,
    da.data_entrada,
    -- Edat calculada en dies (útil per a GMD i informes)
    (CURRENT_DATE - a.data_naixement) AS edat_dies
FROM animals a
LEFT JOIN distribucio_animals  da ON da.animal_id = a.id AND da.data_sortida IS NULL
LEFT JOIN lots                  l  ON l.id  = da.lot_id
LEFT JOIN corts                 c  ON c.id  = da.cort_id
LEFT JOIN zones_infraestructura z  ON z.id  = c.zona_id
LEFT JOIN races_cataleg         r  ON r.id  = a.raca_id
WHERE a.estat_actiu = TRUE;

COMMENT ON VIEW v_animals_actius IS
    'Animals en actiu amb lot, cort i edat en dies. Utilitzada per al llistat diari i el Dashboard.';


-- Vista: animals en període de supressió (bloqueig comercial actiu)
CREATE VIEW v_animals_en_supressio AS
SELECT
    a.id          AS animal_id,
    a.dib,
    a.estat_salut,
    t.data_inici,
    t.data_alliberament,
    (t.data_alliberament - CURRENT_DATE) AS dies_restants_supressio,
    mc.nom_medicament,
    mc.dies_supressio
FROM tractaments t
JOIN animals             a  ON a.id  = t.animal_id
JOIN medicaments          m  ON m.id  = t.medicament_id
JOIN medicaments_cataleg  mc ON mc.id = m.medicament_cataleg_id
WHERE t.data_alliberament > CURRENT_DATE
  AND a.estat_actiu = TRUE
ORDER BY t.data_alliberament ASC;

COMMENT ON VIEW v_animals_en_supressio IS
    'Animals amb bloqueig comercial actiu per període de supressió. Inclou dies restants. Utilitzada al Dashboard i al mòdul de baixes.';


-- Vista: animals amb bloqueig de moviment actiu (independent del període de
-- supressió comercial — vegeu tractaments.bloqueig_moviment_dies)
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
JOIN animals             a  ON a.id  = t.animal_id
JOIN medicaments          m  ON m.id  = t.medicament_id
JOIN medicaments_cataleg  mc ON mc.id = m.medicament_cataleg_id
WHERE t.data_fi_bloqueig_moviment > CURRENT_DATE
  AND a.estat_actiu = TRUE
ORDER BY t.data_fi_bloqueig_moviment ASC;

COMMENT ON VIEW v_animals_bloqueig_moviment IS
    'Animals amb bloqueig de moviment fora de la granja actiu (Escorxador/Abarrar), independent del període de supressió comercial. Inclou dies restants.';


-- Vista: estoc actual de magatzems amb estat d'alerta (només actius)
CREATE VIEW v_estoc_magatzems AS
SELECT tipus, id, nom, tipus_producte, estoc_actual, unitat, llindar_alerta, estat, estat_alerta
FROM (
    SELECT
        'sitja'            AS tipus,
        s.id,
        s.nom,
        tp.nom             AS tipus_producte,
        s.estoc_actual_kg  AS estoc_actual,
        'kg'               AS unitat,
        COALESCE(s.estoc_minim_kg, cg.estoc_minim_default_kg) AS llindar_alerta,
        s.estat,
        CASE
            WHEN s.estoc_actual_kg = 0                                                       THEN 'Esgotat'
            WHEN s.estoc_actual_kg <= COALESCE(s.estoc_minim_kg, cg.estoc_minim_default_kg) THEN 'Baix'
            ELSE 'Normal'
        END AS estat_alerta
    FROM sitges s
    LEFT JOIN tipus_pinso_cataleg tp ON tp.id = s.tipus_pinso_id
    CROSS JOIN configuracio_general cg
    WHERE s.estat = 'Actiu'

    UNION ALL

    SELECT
        'magatzem'              AS tipus,
        mf.id,
        mf.nom,
        tm.nom                  AS tipus_producte,
        mf.estoc_actual_tones   AS estoc_actual,
        'tones'                 AS unitat,
        COALESCE(mf.estoc_minim_tones, cg.estoc_minim_default_tones) AS llindar_alerta,
        mf.estat,
        CASE
            WHEN mf.estoc_actual_tones = 0                                                               THEN 'Esgotat'
            WHEN mf.estoc_actual_tones <= COALESCE(mf.estoc_minim_tones, cg.estoc_minim_default_tones) THEN 'Baix'
            ELSE 'Normal'
        END AS estat_alerta
    FROM magatzems_farratge mf
    LEFT JOIN tipus_magatzem_cataleg tm ON tm.id = mf.tipus_magatzem_id
    CROSS JOIN configuracio_general cg
    WHERE mf.estat = 'Actiu'
) combined;

COMMENT ON VIEW v_estoc_magatzems IS
    'Vista unificada de sitges i magatzems ACTIUS amb estat d''alerta calculat (Normal/Baix/Esgotat). Aplica el llindar específic o el global per defecte.';


-- ================================================================
-- BLOC 6 — DADES INICIALS: Races globals precarregades
-- S'insereixen en crear cada schema tenant
-- ================================================================

INSERT INTO races_cataleg (nom_raca, es_global) VALUES
    -- Races de carn
    ('Limousin',              TRUE),
    ('Charolais',             TRUE),
    ('Blonde d''Aquitaine',   TRUE),
    ('Angus',                 TRUE),
    ('Hereford',              TRUE),
    ('Simmental',             TRUE),
    ('Bruna dels Pirineus',   TRUE),
    ('Pirenaica',             TRUE),
    ('Asturiana de los Valles', TRUE),
    ('Retinta',               TRUE),
    -- Races lleters
    ('Frisona / Holstein',    TRUE),
    ('Bruna Alpina',          TRUE),
    ('Parda de Muntanya',     TRUE),
    ('Jersey',                TRUE),
    ('Montbéliarde',          TRUE),
    -- Races doble aptitud
    ('Fleckvieh',             TRUE),
    ('Normanda',              TRUE)
ON CONFLICT (nom_raca) DO NOTHING;

COMMENT ON TABLE races_cataleg IS
    'Precarregat amb 17 races estàndard (es_global=TRUE). El tenant pot afegir races pròpies (es_global=FALSE).';


-- ================================================================
-- BLOC 7 — ROW LEVEL SECURITY (RLS)
-- Bloqueja tot accés directe via API REST de Supabase (anon /
-- authenticated). El rol de connexió directa del backend (postgres
-- o rol propietari) NO queda afectat per RLS a PostgreSQL.
-- ================================================================

-- Infraestructura física
ALTER TABLE ubicacions              ENABLE ROW LEVEL SECURITY;
ALTER TABLE zones_infraestructura   ENABLE ROW LEVEL SECURITY;
ALTER TABLE corts                   ENABLE ROW LEVEL SECURITY;

-- Catàlegs de pinso i magatzem
ALTER TABLE tipus_pinso_cataleg     ENABLE ROW LEVEL SECURITY;
ALTER TABLE component_pinso         ENABLE ROW LEVEL SECURITY;
ALTER TABLE tipus_magatzem_cataleg  ENABLE ROW LEVEL SECURITY;

-- Emmagatzematge d'aliments
ALTER TABLE sitges                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE magatzems_farratge      ENABLE ROW LEVEL SECURITY;
ALTER TABLE entrades_estoc          ENABLE ROW LEVEL SECURITY;

-- Animals
ALTER TABLE races_cataleg           ENABLE ROW LEVEL SECURITY;
ALTER TABLE lots                    ENABLE ROW LEVEL SECURITY;
ALTER TABLE animals                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE historial_estat_salut   ENABLE ROW LEVEL SECURITY;
ALTER TABLE distribucio_animals     ENABLE ROW LEVEL SECURITY;

-- Registres de producció
ALTER TABLE registre_pes            ENABLE ROW LEVEL SECURITY;
ALTER TABLE registre_llet           ENABLE ROW LEVEL SECURITY;

-- Logística d'alimentació
ALTER TABLE consums_pinso_nau       ENABLE ROW LEVEL SECURITY;
ALTER TABLE moviments_farratge      ENABLE ROW LEVEL SECURITY;

-- Mòdul sanitari
ALTER TABLE medicaments_cataleg     ENABLE ROW LEVEL SECURITY;
ALTER TABLE medicaments             ENABLE ROW LEVEL SECURITY;
ALTER TABLE tractaments             ENABLE ROW LEVEL SECURITY;
ALTER TABLE tractaments_eliminats_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE barreges_components     ENABLE ROW LEVEL SECURITY;

-- Baixes i configuració
ALTER TABLE baixes                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE configuracio_general    ENABLE ROW LEVEL SECURITY;
ALTER TABLE presets_llet_pols       ENABLE ROW LEVEL SECURITY;
ALTER TABLE tipus_llet_cataleg      ENABLE ROW LEVEL SECURITY;
ALTER TABLE component_llet          ENABLE ROW LEVEL SECURITY;
ALTER TABLE llistats_desats         ENABLE ROW LEVEL SECURITY;


-- ================================================================
-- ÚLTIM PAS — Restaurar search_path i registrar el tenant
-- ================================================================

-- Restaura el search_path per defecte
SET search_path TO public;

-- Registra aquest tenant a la taula global (ajusta les dades reals)
-- Descomenta i edita la línia següent:
-- INSERT INTO public.tenants (nom_empresa, tipus_explotacio, schema_name)
-- VALUES ('Nom de la Granja de Prova', 'Engreix', 'tenant_00001');

-- ================================================================
-- FI DEL SCHEMA TENANT
-- ================================================================
