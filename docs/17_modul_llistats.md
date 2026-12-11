# 17 — Mòdul Llistats

> **Versió:** 1.0.0
> **Data:** Agost 2026

> **⏸️ Mòdul ajornat (desembre 2026):** no surt al menú. El codi i les dades es conserven (marca `ajornat` a `src/lib/navigation/menuItems.ts`).

---

## 0. Origen i Decisió de Disseny

Petició de l'usuari: una pestanya "Llistats" per crear informes personalitzats amb dades d'Animals, Sanitari, Estoc, etc., desar-los i reutilitzar-los, i exportar-los a PDF i Excel, amb un disseny "clar i no caòtic".

### 0.1. Persistència, abast i rols — decisions confirmades amb l'usuari

- **Persistència**: els llistats es desen amb nom i es poden reobrir/editar/re-exportar (no és un constructor d'un sol ús).
- **Abast**: multi-mòdul amb relacions — un llistat pot combinar, per exemple, un animal amb el seu darrer tractament, sense ser dades independents d'orígens diferents.
- **Rols**: Admin i Veterinari.

### 0.2. Per què "origen únic + catàleg curat" i no un query-builder genèric

Un constructor de joins totalment lliure seria potent però obriria dos problemes reals: risc de seguretat (SQL efectivament arbitrari construït a partir d'entrada de l'usuari) i risc de caos d'UX (l'usuari es pot perdre combinant relacions sense sentit). En comptes d'això, cada llistat té un **origen únic** (l'entitat que determina "una fila = un X": animal, tractament, baixa, pesada, producció de llet o estoc) i un **catàleg tancat de camps** per a aquest origen que ja inclou, predefinits, els camps més útils de les entitats relacionades (raça, lot, ubicació actual, darrer tractament, últim pes...). Satisfà "multi-mòdul amb relacions" sense sacrificar seguretat ni claredat.

Aquesta whitelist és el mecanisme de seguretat central: el client només tria **claus** d'un catàleg tancat (`src/lib/llistats/catalegCamps.ts`, metadada pura, segura d'importar des del client); la traducció de cada clau al seu fragment SQL real viu exclusivament al servidor (`CATALEG_SQL` a `src/lib/db/queries/llistats.ts`) i es valida abans de construir cap consulta. Mai s'interpola directament cap valor ni nom de columna vingut del client.

---

## 1. Descripció General

Sis orígens disponibles, cadascun amb el seu propi catàleg de camps i restricció de rol pròpia (no totes les combinacions d'Admin+Veterinari tenen accés a tot):

| Origen | Grain (1 fila =) | Rols |
|---|---|---|
| Animals | 1 animal | Admin, Veterinari |
| Tractaments | 1 tractament | Admin, Veterinari |
| Baixes | 1 baixa (venda/mort/abarrar) | Admin, Veterinari |
| Pesades | 1 pesada | Admin, Veterinari |
| Producció de llet | 1 registre | Admin, Veterinari |
| Estoc | 1 sitja o magatzem (snapshot actual) | **Admin únicament** |

L'origen "Estoc" és Admin-únicament dins del mòdul perquè segueix el mateix criteri que "Logística — Estoc magatzems" a la resta de l'aplicació (Veterinari ❌).

Camps de cost (`preu_compra`, `cost_calculat`, `preu_kg`...) es mostren igual a Admin i Veterinari — el mòdul Costos ja els exposa a tots dos rols, no hi ha precedent de restringir-los més dins de Llistats.

---

## 2. Flux

1. **Origen** — l'usuari tria l'entitat base (targetes, no desplegable, perquè la descripció de cada origen sigui visible d'un cop d'ull).
2. **Columnes** — selector de dues zones: catàleg disponible (esquerra, agrupat temàticament) i columnes seleccionades en ordre real de sortida (dreta, reordenables).
3. **Filtres** — llista de files "camp + operador + valor", sempre combinats amb **AND** (v1, sense grups OR — limitació explícita per mantenir-ho llegible).
4. **Ordenació** — un sol camp + direcció.
5. **Previsualització en viu** — mateixos `DataTable`/`PaginacioControls` que la resta de l'app, es refresca en canviar columnes/filtres/ordre; l'usuari sempre veu el resultat abans de desar o exportar.
6. **Desar / Exportar** — "Desar" demana nom (+ descripció opcional); "Exportar Excel"/"Exportar PDF" generen el fitxer client-side a partir de les mateixes dades de previsualització (sense pagina, capades a `MIDA_EXPORT_MAX`).

---

## 3. Exportació

- **Excel**: `src/lib/export/exportarExcel.ts`, mateix patró que la plantilla d'alta massiva d'animals (`XLSX.utils.aoa_to_sheet` + `XLSX.write` + `Blob`), generalitzat a taules de mida variable.
- **PDF**: `src/lib/export/exportarPdf.ts`, amb `jspdf` + `jspdf-autotable` (llibreries noves, no n'hi havia cap al repositori abans d'aquest mòdul). 100% client-side — no calen crides de xarxa ni tocar el CSP. Orientació apaïsada automàtica a partir de 6 columnes.
- Totes dues exportacions estan capades a **5.000 files** (`MIDA_EXPORT_MAX`, `src/lib/llistats/catalegCamps.ts`) — si el llistat en té més, s'exporten només les primeres i s'avisa l'usuari amb un toast.

---

## 4. Endpoints API

| Mètode | Ruta | Descripció | Rols |
|---|---|---|---|
| GET | `/api/llistats` | Llista els llistats desats (metadades) | Admin, Veterinari |
| POST | `/api/llistats` | Desa un llistat nou | Admin, Veterinari |
| GET | `/api/llistats/[id]` | Definició completa d'un llistat desat | Admin, Veterinari |
| PATCH | `/api/llistats/[id]` | Actualitza un llistat desat | Admin, Veterinari |
| DELETE | `/api/llistats/[id]` | Elimina un llistat desat | Admin, Veterinari |
| GET | `/api/llistats/catalegs` | Catàleg de camps disponibles, filtrat pel rol | Admin, Veterinari |
| POST | `/api/llistats/previsualitzar` | Executa una definició (previsualització paginada, o font de dades per a l'exportació sense `pagina`) | Admin, Veterinari |

Cada origen es revalida contra el rol dins de la capa de consultes (`src/lib/db/queries/llistats.ts`), no només al catàleg exposat al client — defensa en profunditat: encara que algú manipuli la crida directa a l'API, l'origen "Estoc" segueix rebutjant Veterinari amb 400.

---

## 5. Fora d'Abast d'Aquesta Versió

- Filtres combinats amb OR o agrupats — només AND.
- Orígens addicionals (Entrades d'estoc, Consums, Moviments de farratge) — el disseny és extensible (afegir una entrada al catàleg), però queden fora d'aquesta primera entrega.
- Programació/enviament automàtic de llistats (per exemple per correu, periòdic).
- Compartir un llistat desat només amb el seu creador — avui qualsevol Admin/Veterinari pot veure, editar i eliminar qualsevol llistat del tenant (eines de treball compartides, no propietat individual).

---

## 6. Taules de Base de Dades Implicades

- `llistats_desats` (nova, `database/30_migracio_llistats.sql`, també a `database/02_schema_tenant_template.sql`): definicions desades (origen, columnes, filtres, ordre).
- Lectura (segons origen): `animals`, `tractaments`, `baixes`, `registre_pes`, `registre_llet`, `sitges`, `magatzems_farratge`, i les taules de catàleg/ubicació relacionades (`races_cataleg`, `lots`, `corts`, `zones_infraestructura`, `ubicacions`, `medicaments`, `medicaments_cataleg`, `tipus_pinso_cataleg`, `tipus_magatzem_cataleg`, `configuracio_general`, `public.users`).

---

## 7. Fitxers del Projecte

```
database/30_migracio_llistats.sql
src/types/llistats.ts
src/lib/llistats/catalegCamps.ts          # catàleg client-safe (metadada, sense SQL)
src/lib/db/queries/llistats.ts             # catàleg SQL (servidor) + constructor de consultes + CRUD
src/lib/validators/llistats.ts
src/lib/export/exportarExcel.ts
src/lib/export/exportarPdf.ts
src/app/api/llistats/route.ts
src/app/api/llistats/[id]/route.ts
src/app/api/llistats/catalegs/route.ts
src/app/api/llistats/previsualitzar/route.ts
src/app/(app)/llistats/page.tsx
src/app/(app)/llistats/nou/page.tsx
src/app/(app)/llistats/[id]/page.tsx
src/components/llistats/ConstructorLlistat.tsx
src/components/llistats/SelectorOrigen.tsx
src/components/llistats/SelectorColumnes.tsx
src/components/llistats/EditorFiltres.tsx
src/components/llistats/PrevisualitzacioLlistat.tsx
src/components/llistats/TaulaLlistatsDesats.tsx
src/hooks/useLlistats.ts
```
