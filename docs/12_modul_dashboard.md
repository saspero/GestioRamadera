# 12 — Mòdul Dashboard

> **Versió:** 1.0.0  
> **Última actualització:** Juliol de 2026  
> **Basat en:** Requisits directes de l'usuari + alertes ja previstes a `docs/README.md` (Estructura de Navegació)

> **⏸️ Mòdul ajornat (desembre 2026):** no surt al menú. El codi i les dades es conserven (marca `ajornat` a `src/lib/navigation/menuItems.ts`).

---

## 1. Descripció General

El Dashboard és la pàgina d'inici de l'aplicació. Mostra un resum operatiu consolidat en una única crida (`GET /api/dashboard`), amb el contingut **filtrat pel backend segons el rol** de l'usuari autenticat — el frontend no fa cap comprovació de permisos pròpia, confia completament en els blocs que rep.

**Rols amb accés:** Admin, Veterinari, Treballador (contingut diferent per a cadascun).

---

## 2. Blocs del Dashboard i Permisos per Rol

| Bloc | Admin | Veterinari | Treballador | Contingut |
|------|:-----:|:----------:|:-----------:|-----------|
| **Total d'animals actius** | ✅ | ✅ | ✅ | Recompte simple d'animals amb `estat_actiu = TRUE` |
| **Lots actius** | ✅ | ✅ | ✅ | Nom, nombre d'animals, dies des de l'entrada, consum mitjà de pinso |
| **Estoc de magatzems** | ✅ | ❌ | ✅ | Totes les sitges/magatzems amb el seu estat d'alerta |
| **Alertes d'estoc** | ✅ | ❌ | ✅ | Subconjunt crític (només `BAIX`/`ESGOTAT`), destacat a dalt de tot |
| **Animals en supressió** | ✅ | ✅ | ❌ | Animals amb bloqueig comercial actiu (període de retirada) |
| **Últimes baixes** | ✅ | ✅ | ❌ | Últimes vendes/morts registrades |
| **Distribució per estat de salut** | ✅ | ✅ | ❌ | Recompte d'animals per `Sa`/`En tractament`/`Observació`/`Crític` |

**Criteri de filtratge:** Admin veu tots els blocs (unió de Veterinari + Treballador). Veterinari veu dades clíniques/sanitàries. Treballador veu dades operatives (animals, logística) sense res sanitari ni de baixes.

---

## 3. Lògica de Càlcul: Consum Mitjà de Pinso per Lot

### 3.1. El problema

La taula `consums_pinso_nau` registra kg consumits **per zona/nau**, no per lot. Un lot pot estar repartit entre diverses corts d'una mateixa zona, o coexistir amb altres lots a la mateixa zona. No hi ha una relació directa lot↔consum a la base de dades.

### 3.2. La solució: repartiment proporcional

El consum es reparteix entre els lots d'una zona proporcionalment al nombre d'animals actius de cada lot:

```
consum_mitjà_lot (kg/dia) =
    (Σ kg consumits per la zona, tot l'històric)
    ÷ (dies transcorreguts des de l'entrada dels animals del lot)
    × (animals del lot a la zona ÷ animals totals actius a la zona)
```

### 3.3. Definició de "dies del lot" [CORREGIT — agost 2026]

**Dies des de `MIN(distribucio_animals.data_entrada)`** dels animals actius del lot, fins avui — **no** `lots.data_creacio` com abans.

**Per què es va canviar:** `lots.data_creacio` és només la marca de temps de creació de la FILA del lot a la base de dades — no reflecteix quan els animals hi van entrar realment. Des que l'alta massiva permet indicar una data d'entrada diferent d'avui (`docs/08_modul_llistat_actius.md`, secció 4.3c) i que aquesta data es pot corregir a posteriori des de l'edició del lot (`docs/14_modul_lots.md`, secció 2b), calcular els "dies" a partir de `data_creacio` quedava totalment desconnectat d'aquell camp: una alta retroactiva (animals que ja eren a la granja fa setmanes, donats d'alta avui) sempre mostrava "dies" ≈ 0, i corregir la data d'entrada del lot no tenia cap efecte visible al Dashboard.

Un lot pot rebre animals en moments diferents (distintes `data_entrada` per animal); es fa servir el `MIN()` (l'entrada més antiga entre els animals actius) com a data de referència única.

### 3.4. Casos especials

| Situació | Resultat |
|---------|---------|
| Lot sense cap consum registrat a la seva zona | `consumMitjaKgDia: null` (mai `0` — distingeix "sense dades" de "consum real zero") |
| Lot repartit entre diverses corts de zones diferents | El repartiment es calcula zona per zona i se suma (implícit al `GROUP BY` de la query) |
| Tots els animals del lot van entrar avui | Divisor mínim d'1 dia (`GREATEST(..., 1)`), evita divisió per zero |

---

## 4. Endpoint API

### `GET /api/dashboard`

**Autenticació:** requereix JWT vàlid (gestionat pel middleware).

**Resposta:** `DashboardResponse` (veure `src/types/dashboard.ts`), amb els blocs presents segons el rol:

```typescript
type DashboardResponse = {
  totalAnimals?: TotalAnimalsBlock
  lotsActius?: LotActiuBlock[]
  estocMagatzems?: EstocMagatzemBlock[]
  animalsEnSupressio?: AnimalEnSupressioBlock[]
  alertesEstoc?: AlertaEstocBlock[]
  ultimesBaixes?: BaixaRecentBlock[]
  distribucioSalut?: DistribucioSalutBlock[]
}
```

Un bloc **absent** (no `undefined` explícit, sinó no present a l'objecte) significa que el rol de l'usuari no hi té accés — no s'ha de confondre amb un array buit (`[]`), que significa "hi té accés però no hi ha dades".

---

## 5. Taules i Vistes de Base de Dades Implicades

| Taula / Vista | Ús |
|---|---|
| `animals` | Total d'animals actius, distribució per estat de salut |
| `lots` | Llistat de lots |
| `distribucio_animals` | Relació animal↔lot↔cort actual (`data_sortida IS NULL`) i `data_entrada` (base dels "dies del lot", secció 3.3) |
| `corts` | Relació cort↔zona per al repartiment de consum |
| `consums_pinso_nau` | Kg consumits per zona (base del repartiment proporcional) |
| `v_estoc_magatzems` | Vista ja existent; estoc + estat d'alerta de sitges i magatzems |
| `v_animals_en_supressio` | Vista ja existent; animals amb bloqueig comercial actiu |
| `baixes` | Últimes vendes/morts |

> DDL complet d'aquestes taules i vistes: [`02_model_de_dades.md`](./02_model_de_dades.md) i `database/02_schema_tenant_template.sql`.

---

## 6. Fitxers del Projecte

| Fitxer | Responsabilitat |
|--------|-----------------|
| `src/types/dashboard.ts` | Tipus TypeScript de tots els blocs i de la resposta consolidada |
| `src/lib/db/queries/dashboard.ts` | Funcions SQL, una per bloc |
| `src/app/api/dashboard/route.ts` | Endpoint que orquestra les queries i filtra per rol |
| `src/app/(app)/dashboard/page.tsx` | Pàgina: crida l'endpoint i renderitza els blocs presents |
| `src/components/dashboard/*.tsx` | Un component de presentació per bloc |
| `src/lib/format.ts` | Utilitats `formatNumber()` (coma decimal, punt de milers) i `formatDate()` |
