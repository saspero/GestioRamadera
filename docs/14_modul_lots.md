# 14 — Mòdul Lots

> **Versió:** 1.0.0  
> **Última actualització:** Juliol de 2026  
> **Basat en:** Ampliació sobre `08_modul_llistat_actius.md` (secció "Lots i Corts" del disseny original) i `13_modul_granja_corts.md` (secció 0.1 — separació de seccions)

---

## 0. Descripció General

Aquest mòdul gestiona l'agrupació d'animals per lots: creació de lots nous, consulta dels animals que conté cadascun, i moviment d'animals entre lots (individual o massiu).

**Rols amb accés:**
- **Admin i Veterinari** — Accés complet (crear lots, moure animals)
- **Treballador** — Només consulta (lectura)

---

## 1. Pantalla Principal: Llistat de Lots

Llista de tots els lots amb el **nombre d'animals actius** que contenen. En clicar un lot, s'expandeix i carrega el **detall dels animals** que hi pertanyen (DIB, raça, cort actual, data d'entrada al lot).

Cada càrrega de detall és una crida independent (`GET /api/lots/[id]/animals`), no es precarrega tot d'un cop, per evitar sobrecarregar la pàgina en tenants amb molts lots.

---

## 2. Moviment d'Animals entre Lots

### 2.1. Dues vies d'accés (component compartit)

El moviment d'animals a un altre lot es pot fer des de **dos llocs diferents**, tots dos utilitzant el mateix component `ModalMoureAnimals` i el mateix endpoint:

| Via | Selecció d'animals |
|---|---|
| **Des de Lots** | Un únic animal, des del detall expandit d'un lot (botó "Moure" a la fila de l'animal) |
| **Des d'Animals** | Un o més animals, mitjançant checkboxes a la taula del llistat general (botó "Moure X animals a un lot") |

### 2.2. Cort de destí opcional

En moure animals, la **cort es pot mantenir o canviar**:
- Per defecte, cada animal mogut **manté la seva cort actual**.
- Si es marca "Canviar també la cort de destí", tots els animals seleccionats es mouen a la mateixa cort nova.

### 2.3. Flux tècnic del moviment

Segueix exactament el patró ja documentat a `08_modul_llistat_actius.md`, secció 3.3 (Flux de Canvi de Lot):

```
Per cada animal seleccionat:
  1. UPDATE distribucio_animals
     SET data_sortida = CURRENT_DATE
     WHERE animal_id = X AND data_sortida IS NULL

  2. INSERT distribucio_animals
     (animal_id, lot_id_nou, cort_id, data_entrada = CURRENT_DATE)
     — cort_id: la nova si s'ha especificat, si no la mateixa d'abans
```

Tota l'operació (per a tots els animals seleccionats) s'executa en una **única transacció**: si qualsevol animal fallés, el moviment sencer es desfà — no hi ha estats intermedis amb alguns animals moguts i altres no.

---

## 2b. Edició d'un Lot [NOU — agost 2026]

### 2b.1. Accés

Botó d'edició (llapis), visible per a **Admin i Veterinari**, a cada fila de la llista de lots.

### 2b.2. Camps

| Camp | Obligatori | Descripció |
|---|---|---|
| Nom del lot | ✅ | Precompleta amb el nom actual |
| Pes mitjà (kg) | ❌ | Si s'informa, es desa com un **nou pesatge** (`registre_pes`, data d'avui) per a cada animal actiu del lot — no sobreescriu l'historial de pesos |
| Cost per animal (€) | ❌ | Si s'informa, **sobreescriu** `animals.preu_compra` de cada animal actiu del lot |
| Data d'entrada | ❌ | Si s'informa, **sobreescriu** `distribucio_animals.data_entrada` de la distribució vigent (`data_sortida IS NULL`) de cada animal actiu del lot — mateix camp que s'informa a l'alta massiva (`docs/08_modul_llistat_actius.md`, secció 4.3c). Buit = no la toca |

### 2b.3. Diferència de criteri entre pes i preu

El pes és un **historial** (cada pesatge és un esdeveniment nou, com el pesatge individual de la fitxa d'un animal) — editar el lot mai esborra pesatges anteriors. El preu de compra i la data d'entrada són **valors únics** per animal (no historial, a diferència del pes) — editar el lot els sobreescriu, encara que s'haguessin fixat individualment a l'alta massiva (`docs/08_modul_llistat_actius.md`, secció 4.3b/4.3c).

### 2b.4. Abast: només animals actius del lot en el moment de desar

Els dos camps s'apliquen únicament als animals amb una `distribucio_animals` activa (`data_sortida IS NULL`) a aquest lot en el moment de confirmar. Animals que ja n'han sortit no es toquen.

### 2b.5. Ús amb el mòdul de Costos

El cost per animal introduït aquí alimenta el "cost d'adquisició" del mòdul de Costos (`docs/15_modul_costos.md`), exactament igual que el preu introduït a l'alta massiva.

---

## 3. Endpoints API

| Endpoint | Mètode | Rol | Descripció |
|---|---|---|---|
| `/api/lots` | GET | Tots (lectura) | Llistat de lots amb recompte d'animals |
| `/api/lots` | POST | Admin, Veterinari | Crear un lot nou |
| `/api/lots/[id]` | PATCH | Admin, Veterinari | Editar un lot (nom, pes mitjà i cost per animal opcionals — secció 2b) |
| `/api/lots/[id]` | DELETE | Admin, Veterinari | Eliminar un lot (bloqueja amb 409 si té animals actius) |
| `/api/lots/[id]/animals` | GET | Tots (lectura) | Animals actius d'un lot concret |
| `/api/lots/moure` | POST | Admin, Veterinari | Moure un o més animals a un altre lot (endpoint compartit) |

---

## 4. Fora d'Abast d'Aquesta Versió

| Funcionalitat | Estat |
|---|---|
| Dividir un lot en dos | ❌ Pendent (previst al disseny original, secció 2.1 de `08_modul_llistat_actius.md`) |
| Eliminar un lot | ✅ Implementat (agost 2026) — només si no té animals actius assignats |
| Editar un lot (nom, pes mitjà, cost per animal) | ✅ Implementat (agost 2026) — secció 2b |
| Selector de vista "Per Lot" a la pantalla d'Animals | ❌ Pendent |

---

## 5. Taules de Base de Dades Implicades

| Taula | Operació |
|-------|---------|
| `lots` | Lectura, INSERT, UPDATE (nom) |
| `distribucio_animals` | Lectura, UPDATE (tancament), INSERT (nova distribució) |
| `animals` | Lectura (DIB, estat actiu), UPDATE (`preu_compra` en editar un lot) |
| `registre_pes` | INSERT (pes mitjà en editar un lot) |
| `corts` | Lectura (codi de cort actual/destí) |
| `races_cataleg` | Lectura (raça per al detall d'animals del lot) |
| `public.audit_log` | Registre de creació de lots (`CREAR_LOT`), edició (`ACTUALITZAR_LOT`), eliminació (`ELIMINAR_LOT`) i moviments (`MOURE_ANIMALS_LOT`) |

---

## 6. Fitxers del Projecte

| Fitxer | Responsabilitat |
|---|---|
| `src/types/lots.ts` | Tipus TypeScript: LotResum, AnimalDelLot, ActualitzarLotInput, MoureAnimalsInput |
| `src/lib/validators/lots.ts` | Schemas Zod: crear lot, editar lot, moure animals |
| `src/lib/db/queries/lots.ts` | Totes les queries: llistat amb recompte, detall, crear, editar, eliminar, moure |
| `src/app/api/lots/route.ts` | GET (llistat) i POST (crear lot) |
| `src/app/api/lots/[id]/route.ts` | PATCH (editar lot), DELETE (eliminar lot) |
| `src/app/api/lots/[id]/animals/route.ts` | GET (animals d'un lot) |
| `src/app/api/lots/moure/route.ts` | POST (moviment, endpoint compartit) |
| `src/hooks/useMoureAnimals.ts` | Hook compartit per l'enviament del moviment |
| `src/components/lots/LlistaLots.tsx` | Llista amb detall expandible |
| `src/components/lots/ModalNouLot.tsx` | Modal de creació de lot |
| `src/components/lots/ModalEditarLot.tsx` | Modal d'edició de lot (nom, pes mitjà, cost per animal) |
| `src/components/lots/ModalMoureAnimals.tsx` | Modal compartit de moviment (Lots + Animals) |
| `src/app/(app)/lots/page.tsx` | Pàgina principal del mòdul Lots |
| `src/components/animals/TaulaAnimals.tsx` | **Ampliat**: checkboxes + acció "Moure a lot" |
| `src/app/(app)/animals/page.tsx` | **Ampliat**: passa `potMoure`/`onAnimalsMoguts` a TaulaAnimals |
