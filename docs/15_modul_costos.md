# 15 — Mòdul de Costos

> **Versió:** 1.0.0
> **Última actualització:** Agost 2026
> **Origen:** Ampliació sobre el punt pendent "Impacte econòmic" de `docs/06_modul_sanitari.md` (secció 5), més la petició explícita de veure costos per lot/animal/granja/cobert amb comparatives.

> **⏸️ Mòdul ajornat (desembre 2026):** no surt al menú. El codi i les dades es conserven (marca `ajornat` a `src/lib/navigation/menuItems.ts`).

---

## 0. Estat d'Implementació

| Funcionalitat | Estat | Detall |
|---|---|---|
| Resum de cost per animal/lot/cobert/granja (secció 2) | ✅ Implementat (agost 2026) | Cost d'adquisició + sanitari + alimentació, per període |
| Comparativa entre lots (secció 3) | ✅ Implementat (agost 2026) | Inclou cost per animal per comparar lots de mides diferents |
| Comparativa entre anys (secció 3) | ✅ Implementat (agost 2026) | Per a una dimensió i un element concrets |
| Cost d'adquisició | ✅ Implementat (agost 2026) | A partir del preu de compra opcional introduït a l'alta massiva (`docs/08_modul_llistat_actius.md`, secció 4.3b) |
| Visualització amb gràfics (secció 3.4) | ✅ Implementat (agost 2026) | Barra apilada al Resum; columnes apilades a la Comparativa — veure secció 3.4 |
| Cost mitjà per vedell + imputació de baixes (secció 2.1) | ✅ Implementat (agost 2026) | `costTotal ÷ capBestiarActiu` — el cost dels animals donats de baixa dins el període s'imputa a la resta |

---

## 1. Descripció General

Aquest mòdul combina tres fonts de cost ja existents a l'aplicació:

- **Adquisició**: `animals.preu_compra`, introduït opcionalment a l'alta massiva (`docs/08_modul_llistat_actius.md`, secció 4.3b) — per animal, o repartit a parts iguals des d'un import total del lot.
- **Sanitari**: `tractaments.cost_calculat`, desat en el moment d'aplicar cada tractament (`docs/06_modul_sanitari.md`, secció 5).
- **Alimentació**: `consums_pinso_nau.cost_total` i `moviments_farratge.cost_total`, desats en el moment de cada consum a partir del preu mitjà de compra de la sitja/magatzem (`docs/09_modul_logistica_farratges.md`, secció 4e.6).

**Rols amb accés:**
- **Admin i Veterinari** — Accés de lectura (informació econòmica, mateix criteri que `preu_compra` al mòdul Sanitari).
- **Treballador** — Sense accés.

---

## 2. Dimensions i Exactitud

El cost es pot consultar per quatre dimensions, en aquest ordre a la UI (agost 2026, decisió confirmada amb l'usuari): **Granja** (Ubicació), **Lot**, **Cobert** (Zona/Nau — mateixa terminologia que `FiltresAnimalsSelector.tsx`) i **Animal**.

| Dimensió | Cost adquisició | Cost sanitari | Cost alimentació |
|---|---|---|---|
| Animal | Exacte (`animals.id` és directe) | Exacte (`tractaments.animal_id` és directe) | **Estimat** |
| Lot | Exacte (via la primera `distribucio_animals` de l'animal, la de l'alta) | Exacte (via `distribucio_animals` vigent a la data del tractament) | **Estimat** |
| Cobert | Exacte | Exacte | Exacte |
| Granja | Exacte | Exacte | Exacte |

**Cost d'adquisició — puntual, no recurrent:** és el preu de compra de l'animal, atribuït al període en què l'animal va entrar a la granja (la data de la seva primera `distribucio_animals`) — només apareix al resum/comparativa si aquesta data cau dins el període consultat, no es reparteix ni es repeteix en períodes posteriors.

**Per què el cost d'alimentació és una estimació a nivell d'Animal i de Lot:** els consums de pinso/farratge es registren directament per zona/cobert (mai per animal ni per lot concret). Per repartir el cost d'un cobert entre els animals/lots que hi van estar distribuïts, es fa proporcionalment als **dies** que cada animal hi va estar assignat dins el període consultat (`distribucio_animals.data_entrada`/`data_sortida`):

```
cost_animal = (dies_animal_al_cobert / dies_totals_al_cobert) × cost_total_del_cobert
```

Aquesta estimació es marca sempre com a tal a la UI (`alimentacioEstimada: true`).

**Atribució històrica del cost sanitari:** cada tractament s'atribueix al lot/cobert/granja on estava distribuït l'animal **en la data del tractament** (`data_inici`), no a la seva distribució actual — coherent amb la traçabilitat de la resta de l'aplicació.

### 2.1. Cost mitjà per vedell i imputació de baixes [NOU — agost 2026]

Cada dimensió/element exposa dos comptadors, no un:

- **`capBestiar`** — nombre d'animals diferents que van passar per la dimensió durant el període, **incloent-hi els donats de baixa** (venda o mort). És informatiu ("cap de bestiar implicat").
- **`capBestiarActiu`** — el subconjunt de `capBestiar` que **continua actiu** (`animals.estat_actiu = TRUE`). És el divisor real del **cost mitjà per vedell**.

```
costPerAnimal = costTotal / capBestiarActiu        (NO / capBestiar)
```

**Per què — decisió confirmada amb l'usuari:** cap dels tres components de `costTotal` (adquisició, sanitari, ni la part proporcional d'alimentació per dies) es filtra per `estat_actiu` — el cost acumulat per un animal donat de baixa durant el període (fins al moment de la baixa) ja hi és inclòs. En dividir només entre els animals que **continuen** a la dimensió (`capBestiarActiu`), aquest cost s'imputa efectivament **a la resta del lot/cobert/granja**, en lloc de diluir-se entre tots els animals que hi han passat (inclosos els que ja no hi són) o de perdre's silenciosament.

La UI (Resum i Comparativa) mostra sempre els dos comptadors i avisa quan hi ha diferència ("N donat(s) de baixa — el seu cost s'imputa a la resta").

---

## 3. Pantalles

### 3.1. Resum

Selecció de dimensió + element (desplegable per a Granja/Lot/Cobert, a partir dels mateixos catàlegs que `/api/animals/filtres`; cercador per DIB per a Animal) + rang de dates (per defecte, l'últim any). Mostra el cost d'adquisició, el cost sanitari, el cost d'alimentació (amb nota "Estimat" quan aplica), el cost total, el **cost mitjà per vedell** (secció 2.1) i el cap de bestiar implicat.

**Per defecte (agost 2026, decisió confirmada amb l'usuari):** dimensió **Granja** — abans "Lot", que sempre exigia triar-ne un abans de veure cap xifra. Si el tenant només gestiona una granja, l'element es preselecciona automàticament perquè el resum de costos totals aparegui ja en entrar a la pantalla, sense cap clic addicional; amb més d'una granja, cal triar-ne una igualment (no hi ha un "total combinat de totes les granges").

### 3.2. Comparativa — Entre lots

Selecció de com a mínim dos lots i un rang de dates. Taula amb cost d'adquisició, sanitari, alimentació, total, cap de bestiar i **cost per vedell** (`costTotal ÷ capBestiarActiu`, secció 2.1) per a cada lot — permet comparar lots de mides diferents de manera justa i imputa el cost de les baixes a la resta del lot.

### 3.3. Comparativa — Entre anys

Selecció d'una dimensió + element (com al Resum) i com a mínim dos anys (per defecte, l'any actual i l'anterior). Taula amb el mateix desglossament any a any (cada any es defineix com 1 de gener – 31 de desembre).

**Per defecte:** dimensió **Granja**, amb el mateix criteri i la mateixa preselecció automàtica (si n'hi ha només una) que la pestanya Resum (secció 3.1) — abans per defecte mostrava la comparativa d'un lot concret, no els totals de l'explotació.

### 3.4. Visualització amb gràfics [NOU — agost 2026]

Redisseny confirmat amb l'usuari ("visualització més àgil i visual"), construït a mà amb divs/CSS (sense llibreria de gràfics de tercers, mateix criteri que `src/components/ui/` — evitar dependències noves quan es pot resoldre amb primitives pròpies) seguint el mètode de la skill de dataviz del projecte:

- **Resum:** sota les targetes de xifres, una **barra apilada horitzontal** única mostra el desglossament part-a-tot (Adquisició/Sanitari/Alimentació) del cost total de l'element seleccionat. Sense escala pròpia — representa sempre el 100% del cost.
- **Comparativa (Entre lots / Entre anys):** sobre la taula existent (que es manté sense canvis, com a vista de xifres exactes), un **gràfic de columnes apilades** — una columna per lot/any, cadascuna desglossada per categoria, amb eix Y de marques "netes" i el total etiquetat al capdamunt de cada columna.
- **Colors:** els tres primers slots de la paleta categòrica de referència de la skill (blau `#2a78d6` Adquisició, taronja `#eb6834` Sanitari, aiguamarina `#1baf7a` Alimentació) — validats amb `validate_palette.js` contra la superfície blanca real de l'app. Es descarten deliberadament el verd i el vermell perquè ja tenen significat reservat a la resta de l'app (`primary` = verd, accions destructives = vermell).
- **Interacció:** tooltip en passar el ratolí o amb focus de teclat sobre cada segment (categoria + import); la llegenda és sempre present (3 categories).
- **Accessibilitat:** cap gràfic substitueix la informació en text — les targetes de xifres (Resum) i la taula (Comparativa) es mantenen intactes com la seva "vista de taula".

**Fitxers:** `src/lib/costos/colors.ts`, `src/lib/costos/escala.ts`, `src/components/costos/BarraApiladaCost.tsx`, `src/components/costos/GraficComparativaCost.tsx`, `src/components/costos/LlegendaCost.tsx`, `src/components/costos/CostTooltip.tsx`.

---

## 4. Taules de Base de Dades Implicades

| Taula | Ús |
|-------|---|
| `animals.preu_compra` | Font del cost d'adquisició (migració `19_migracio_preu_compra_animals.sql`) |
| `tractaments.cost_calculat` | Font del cost sanitari (migració `18_migracio_cost_tractaments.sql`) |
| `consums_pinso_nau.cost_total`, `moviments_farratge.cost_total` | Font del cost d'alimentació (migració `17_migracio_preu_alimentacio.sql`) |
| `distribucio_animals` | Base per a l'atribució històrica (adquisició i sanitari) i el repartiment proporcional per dies (alimentació) |
| `animals.estat_actiu` | Base de `capBestiarActiu` (secció 2.1) — distingeix els animals que continuen actius dels donats de baixa dins el període |
| `zones_infraestructura`, `ubicacions`, `lots` | Jerarquia cobert → granja, i noms per a la comparativa |

> DDL de les columnes noves a `database/17_migracio_preu_alimentacio.sql`, `database/18_migracio_cost_tractaments.sql` i `database/19_migracio_preu_compra_animals.sql`.

---

## 5. Endpoints

| Endpoint | Mètode | Rol | Descripció |
|---|---|---|---|
| `/api/costos/resum` | GET | Admin, Veterinari | `?dimensio=animal\|lot\|cobert\|granja&id=&dataInici=&dataFi=` |
| `/api/costos/comparativa` | GET | Admin, Veterinari | `?tipus=lots&lotIds=1,2,3&dataInici=&dataFi=` o `?tipus=anys&dimensio=&id=&anys=2024,2025,2026` |
