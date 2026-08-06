# 15 — Mòdul de Costos

> **Versió:** 1.0.0
> **Última actualització:** Agost 2026
> **Origen:** Ampliació sobre el punt pendent "Impacte econòmic" de `docs/06_modul_sanitari.md` (secció 5), més la petició explícita de veure costos per lot/animal/granja/cobert amb comparatives.

---

## 0. Estat d'Implementació

| Funcionalitat | Estat | Detall |
|---|---|---|
| Resum de cost per animal/lot/cobert/granja (secció 2) | ✅ Implementat (agost 2026) | Cost d'adquisició + sanitari + alimentació, per període |
| Comparativa entre lots (secció 3) | ✅ Implementat (agost 2026) | Inclou cost per animal per comparar lots de mides diferents |
| Comparativa entre anys (secció 3) | ✅ Implementat (agost 2026) | Per a una dimensió i un element concrets |
| Cost d'adquisició | ✅ Implementat (agost 2026) | A partir del preu de compra opcional introduït a l'alta massiva (`docs/08_modul_llistat_actius.md`, secció 4.3b) |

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

El cost es pot consultar per quatre dimensions: **Animal**, **Lot**, **Cobert** (Zona/Nau — mateixa terminologia que `FiltresAnimalsSelector.tsx`) i **Granja** (Ubicació).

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

---

## 3. Pantalles

### 3.1. Resum

Selecció de dimensió + element (desplegable per a Lot/Cobert/Granja, a partir dels mateixos catàlegs que `/api/animals/filtres`; cercador per DIB per a Animal) + rang de dates (per defecte, l'últim any). Mostra el cost d'adquisició, el cost sanitari, el cost d'alimentació (amb nota "Estimat" quan aplica) i el cost total, més el cap de bestiar implicat.

### 3.2. Comparativa — Entre lots

Selecció de com a mínim dos lots i un rang de dates. Taula amb cost d'adquisició, sanitari, alimentació, total, cap de bestiar i **cost per animal** (cost total ÷ cap de bestiar) per a cada lot — permet comparar lots de mides diferents de manera justa.

### 3.3. Comparativa — Entre anys

Selecció d'una dimensió + element (com al Resum) i com a mínim dos anys. Taula amb el mateix desglossament any a any (cada any es defineix com 1 de gener – 31 de desembre).

---

## 4. Taules de Base de Dades Implicades

| Taula | Ús |
|-------|---|
| `animals.preu_compra` | Font del cost d'adquisició (migració `19_migracio_preu_compra_animals.sql`) |
| `tractaments.cost_calculat` | Font del cost sanitari (migració `18_migracio_cost_tractaments.sql`) |
| `consums_pinso_nau.cost_total`, `moviments_farratge.cost_total` | Font del cost d'alimentació (migració `17_migracio_preu_alimentacio.sql`) |
| `distribucio_animals` | Base per a l'atribució històrica (adquisició i sanitari) i el repartiment proporcional per dies (alimentació) |
| `zones_infraestructura`, `ubicacions`, `lots` | Jerarquia cobert → granja, i noms per a la comparativa |

> DDL de les columnes noves a `database/17_migracio_preu_alimentacio.sql`, `database/18_migracio_cost_tractaments.sql` i `database/19_migracio_preu_compra_animals.sql`.

---

## 5. Endpoints

| Endpoint | Mètode | Rol | Descripció |
|---|---|---|---|
| `/api/costos/resum` | GET | Admin, Veterinari | `?dimensio=animal\|lot\|cobert\|granja&id=&dataInici=&dataFi=` |
| `/api/costos/comparativa` | GET | Admin, Veterinari | `?tipus=lots&lotIds=1,2,3&dataInici=&dataFi=` o `?tipus=anys&dimensio=&id=&anys=2024,2025,2026` |
