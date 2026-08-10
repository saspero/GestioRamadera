# 16 — Mòdul Moviment Animals

> **Versió:** 1.0.0
> **Última actualització:** Agost 2026
> **Origen:** Petició directa de l'usuari — "hem de poder moure els animals d'una manera àgil, sobretot quan estem a peu de granja".

---

## 0. Origen i Decisió de Disseny

### 0.1. Per què no reutilitzar `ModalMoureAnimals` (mòdul Lots)?

El mòdul Lots ja té un flux de moviment (`docs/14_modul_lots.md`, secció 2 — "Moviment d'Animals entre Lots"): selecció múltiple d'animals des d'una taula, un modal amb desplegables de lot/nau/cort de destí, i confirmació. Pensat per a algú davant d'un ordinador gestionant diversos animals alhora.

**Moviment Animals** cobreix un cas d'ús diferent i complementari: algú físicament a la granja, mòbil a la mà, mirant una cort concreta i afegint-hi animals un a un a mesura que els va identificant — sense haver de saber ni triar el lot (que no canvia mai en aquest flux), i sense haver de fer una selecció múltiple prèvia. Per això és una pantalla nova, no una variant del modal existent.

### 0.2. Rols amb accés — decisió confirmada amb l'usuari

Tot el que mou animals al mòdul Lots (`/api/lots/moure`) és exclusiu d'**Admin i Veterinari**. Per a Moviment Animals es va decidir obrir-ho també a **Treballador**, ja que és qui normalment és físicament a la granja fent aquesta feina. Per fer-ho sense ampliar els permisos del Treballador més enllà del necessari:

- Endpoint **nou i dedicat** (`POST /api/animals/moviment`), no una ampliació del rol gate de `/api/lots/moure`.
- El seu schema de validació **no accepta `lotDestiId` en cap cas** — només `cortDestiId` o `zonaDestiId` (excloents). Un Treballador mai pot canviar el lot d'un animal des d'aquesta pantalla, només la seva cort/nau física.

---

## 1. Descripció General

Flux de 3 passos, mòbil-first, per moure animals entre corts (o directament a una nau, sense cort concreta) de manera ràpida i repetitiva:

1. **Triar la nau** — botons grans amb el nombre d'animals i de corts de cadascuna.
2. **Triar la cort** — botons amb el codi de la cort i el seu nombre d'animals actual (útil també només per consultar qui hi ha, sense moure ningú).
3. **Omplir la cort** — cercador de DIB (filtrat al client, sense debounce ni petició de xarxa per tecla) que, en seleccionar un animal, el mou a l'instant a la cort/nau triada.

**Rols amb accés:** Admin, Veterinari i Treballador (secció 0.2) — únic mòdul de moviment d'animals obert als 3 rols.

---

## 2. Flux Detallat

```
1. [Selecciona Nau]
   Botons per a cada zona de tipus NAU_ANIMALS (totes les granges,
   agrupades si el tenant en té més d'una), amb nombreAnimals i
   nombre de corts.
        │
        ▼
2. [Selecciona Cort]
   Botons per a cada cort de la nau triada, amb el seu nombreAnimals
   actual + una opció "Sense cort concreta" (assigna directament a
   la nau, zona_id sense cort_id).
        │
        ▼
3. [Omplir Cort]
   Cercador de DIB → en triar un resultat:
     · Si l'animal JA és a la cort/nau de destí → avís, no es mou
       (docs, secció 2.1)
     · Si no → POST /api/animals/moviment { animalId, cortDestiId | zonaDestiId }
       Es mou a l'instant, apareix a "Afegits en aquesta sessió"
       (amb botó "Desfer") i a la llista d'animals de la cort.
   Botó "Cort següent" → torna al pas 2 (selecció manual, secció 2.2)
   Enllaç "Canviar de nau" → torna al pas 1
```

### 2.1. Avís de duplicat — decisió confirmada amb l'usuari

L'avís ("Aquest animal ja és en aquesta cort/nau") només es mostra quan l'animal cercat **ja és exactament al destí que s'està omplint** — no quan ve d'una cort diferent (aquest és el cas normal, es mou sense avisar). Evita moviments en fals i clics duplicats mentre es va escanejant DIB ràpidament, sense frenar el flux amb una confirmació a cada moviment normal.

### 2.2. "Cort següent" — decisió confirmada amb l'usuari

En acabar d'omplir una cort, el botó "Cort següent" **torna sempre al selector de corts** (pas 2, mateixa nau) perquè l'usuari triï manualment quina segueix — no es proposa automàticament cap cort concreta.

### 2.3. Desfer

Cada animal afegit durant la sessió actual es pot desfer: es captura la seva cort/nau d'origen just abans de moure'l, i "Desfer" simplement torna a cridar `POST /api/animals/moviment` amb el destí invertit. No hi ha cap endpoint especial ni historial persistent de desfer — un cop es surt de la pantalla, la sessió es perd (el moviment en si, evidentment, queda igualment registrat a `distribucio_animals` i a `public.audit_log`).

---

## 3. Interfície

Els tres passos són components separats (`src/components/moviment-animals/`), orquestrats per un únic estat de màquina a la pàgina (`nau` → `cort` → `omplir`). Sense modals — tota la pantalla és el flux, pensada per interacció amb el dit en un mòbil, no amb ratolí.

La llista d'animals que ja hi ha a la cort/nau seleccionada es mostra sempre al pas 3, es refresca automàticament després de cada moviment, i marca amb una etiqueta "nou" els afegits durant la sessió actual.

---

## 4. Endpoints API

| Endpoint | Mètode | Rol | Descripció |
|---|---|---|---|
| `/api/infraestructura` | GET | Admin, Veterinari, Treballador | Jerarquia Granja→Nau→Cort amb comptadors — font dels passos 1 i 2 (ja existent, `docs/13_modul_granja_corts.md`) |
| `/api/animals` | GET | Admin, Veterinari, Treballador | Llistat complet d'animals actius — font del cercador de DIB i de la llista "animals a la cort" (ja existent, `docs/08_modul_llistat_actius.md`); filtrat al client, sense paràmetre de cort |
| `/api/animals/moviment` | POST | **Admin, Veterinari, Treballador** | `{ animalId, cortDestiId? }` o `{ animalId, zonaDestiId? }` (excloents) — mou UN animal, mai canvia de lot |

`POST /api/animals/moviment` delega en `moureAnimalsDeLot` (`src/lib/db/queries/lots.ts`), la mateixa funció que fa servir `/api/lots/moure` — reutilitzada tal qual (ja accepta `lotDestiId` opcional des d'agost 2026), només amb un rol gate diferent i un schema que no permet `lotDestiId`.

---

## 5. Fora d'Abast d'Aquesta Versió

| Funcionalitat | Estat |
|---|---|
| Lectura de codi de barres / RFID per identificar l'animal | ❌ Pendent — només cerca per DIB escrit |
| Moviment múltiple des d'aquesta pantalla (diversos animals alhora) | ❌ No previst — per això ja existeix `ModalMoureAnimals` al mòdul Lots |
| Historial persistent de "desfer" entre sessions | ❌ No previst — la traçabilitat real viu a `distribucio_animals` i `audit_log` |
| Canviar de lot des d'aquesta pantalla | ❌ Deliberadament fora d'abast (secció 0.2) |

---

## 6. Taules de Base de Dades Implicades

| Taula | Operació |
|---|---|
| `distribucio_animals` | Tanca la distribució vigent i n'obre una de nova (mateixa lògica que `moureAnimalsDeLot`) |
| `zones_infraestructura`, `corts` | Lectura per als passos 1 i 2 (naus i corts amb comptadors) |
| `animals` | Lectura per al cercador de DIB i la llista d'animals per cort |
| `public.audit_log` | Registre de cada moviment (`accio: 'MOVIMENT_ANIMAL_CORT'`) |

---

## 7. Fitxers del Projecte

| Fitxer | Responsabilitat |
|---|---|
| `src/app/(app)/moviment-animals/page.tsx` | Pàgina — estat del pas actual (nau/cort/omplir) |
| `src/components/moviment-animals/SelectorNau.tsx` | Pas 1 |
| `src/components/moviment-animals/SelectorCort.tsx` | Pas 2 |
| `src/components/moviment-animals/OmplirCort.tsx` | Pas 3 — cerca, moviment, sessió, desfer |
| `src/types/moviment.ts` | Tipus `DestiMoviment`, compartit pels tres components |
| `src/app/api/animals/moviment/route.ts` | Endpoint POST, obert als 3 rols |
| `src/lib/validators/animals.ts` | `moureCortAnimalSchema` (sense `lotDestiId`) |
| `src/lib/db/queries/lots.ts` | `moureAnimalsDeLot` — reutilitzada, sense canvis |
| `src/lib/navigation/menuItems.ts` | Entrada de menú "Moviment Animals" |
