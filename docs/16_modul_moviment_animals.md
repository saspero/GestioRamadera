# 16 — Mòdul Moviment Animals

> **Versió:** 2.0.0
> **Última actualització:** Desembre 2026

---

## 1. Descripció General

És **l'únic lloc** on els animals entren a la granja, canvien de lloc o en marxen. Té tres pestanyes:

| Pestanya | Què s'hi fa | Rols |
|---|---|---|
| **Altes** | Alta individual (Admin, Veterinari) i alta massiva des d'un Excel (només Admin) | Admin, Veterinari |
| **Moviments** | Un a un (a peu de cort) o en grup | Un a un: tots 3 rols. En grup: Admin, Veterinari |
| **Sortides** | Venda, Abarrar o Mort | Admin, Veterinari |

### 1.1. Per què un sol lloc (desembre 2026)

Abans hi havia dues maneres de vendre, dues de registrar una mort, dues de moure i dues de donar d'alta, repartides entre Animals, Lots i aquesta pantalla, i amb noms diferents per al mateix ("Baixa"/"Mort", "Escorxador"/"Venda"). Ara:

- **Animals** i **Lots** són pantalles de consulta. Els seus botons ("Altes", "Moure", "Registrar sortida") porten aquí amb els animals **ja seleccionats**.
- Els tipus de sortida tenen els mateixos noms a tot arreu, que són els de la BD (`motiu_baixa_enum`) i els de l'Arxiu: **Venda**, **Abarrar** i **Mort**.
- El lloc físic es diu sempre **Nau** (abans, "Cobert" a Animals i Lots).

Els enllaços es construeixen amb `enllacMovimentAnimals(tab, animalIds)` (`src/lib/navigation/movimentAnimals.ts`): `/moviment-animals?tab=sortides&animals=3,8`. Sense `tab` s'obre Moviments.

---

## 2. Altes

Obre els formularis documentats a `docs/08_modul_llistat_actius.md`, seccions 4 (massiva) i 5 (individual).

---

## 3. Moviments

### 3.1. Un a un

Pensat per a algú dret a la cort amb el mòbil a la mà. Obert també a **Treballador** perquè **mai canvia de lot** (decisió confirmada amb l'usuari): l'endpoint propi `POST /api/animals/moviment` no accepta `lotDestiId`.

1. **Triar la nau** — botons amb el nombre d'animals i de corts.
2. **Triar la cort** — o "Sense cort concreta", que assigna l'animal directament a la nau.
3. **Omplir la cort** — es busca pel DIB i, en triar un animal, es mou a l'instant.

Decisions confirmades amb l'usuari:
- L'avís "Ja hi és" només surt si l'animal ja és exactament al destí, no quan ve d'una altra cort.
- "Cort següent" torna sempre al selector de corts; no en proposa cap.
- "Desfer" torna l'animal d'on venia. Només funciona durant la sessió; la traçabilitat real és a `distribucio_animals` i `audit_log`.

### 3.2. En grup

Es trien els animals (per lot, granja, nau o DIB, combinables) i el destí: un altre lot, una altra nau/cort, o totes dues coses. El que no es tria es manté. S'obre directament aquí quan s'arriba amb animals seleccionats. Endpoint: `POST /api/lots/moure` (`docs/14_modul_lots.md`, secció 2).

---

## 4. Sortides

La selecció d'animals és la mateixa per als tres tipus i es conserva en canviar de tipus.

| Tipus | Quants animals | Obligatori | Opcional |
|---|---|---|---|
| **Venda** | Un o més | Data, preu per kg, pes viu de cada animal | Pes canal, transport, comprador |
| **Abarrar** (contracte de pes guanyat) | Un o més | Data | Pesos, llindar i preus, que es poden completar més tard |
| **Mort** | Un a un | Data, causa, codi de recollida de cadàvers | — |

- **Abarrar:** el pes d'entrada és el darrer pes registrat de l'animal, editable. Les sortides incompletes surten al final de la pestanya, agrupades per lot, per completar-les totes de cop.
- **Mort:** si s'arriba amb diversos animals seleccionats, es tria quin és. Amb la causa "Altra" cal escriure quina.
- **Bloquejos:** Venda i Abarrar es rebutgen (409) si algun animal està en supressió o té bloqueig de moviment. És tot o res per a tot el grup. Les morts no es bloquegen mai.
- **Un animal només pot sortir una vegada:** la baixa es crea en la mateixa sentència SQL que el desactiva. Si algun animal del grup ja no és actiu, es rebutja (409) i no es canvia res.
- **Data:** no pot ser anterior a l'entrada de l'animal al seu lot o cort actual (400).

---

## 5. Endpoints API

| Endpoint | Mètode | Rol | Descripció |
|---|---|---|---|
| `/api/animals/moviment` | POST | Tots | Mou un animal de cort o nau, mai de lot |
| `/api/lots/moure` | POST | Admin, Veterinari | Mou un grup de lot, nau o cort |
| `/api/animals/baixa-massiva` | POST | Admin, Veterinari | Venda d'un o més animals |
| `/api/animals/abarrar-massiva` | POST | Admin, Veterinari | Abarrar un o més animals |
| `/api/animals/[id]/baixa` | POST | Admin, Veterinari | Mort d'un animal |
| `/api/animals/sortides-pendents` | GET | Admin, Veterinari | Abarrar pendents de completar |
| `/api/animals/abarrar-completar-massiu` | PATCH | Admin, Veterinari | Completa pesos i preus d'Abarrar |

Les altes són a `docs/08_modul_llistat_actius.md`, secció 7.1.

---

## 6. Fitxers del Projecte

| Fitxer | Responsabilitat |
|---|---|
| `src/app/(app)/moviment-animals/page.tsx` | Pestanyes i lectura de la URL |
| `src/components/moviment-animals/AltesTab.tsx` | Accés a les altes individual i massiva |
| `src/components/moviment-animals/MovimentsTab.tsx` | Un a un (`SelectorNau`, `SelectorCort`, `OmplirCort`) o `MoureEnGrup` |
| `src/components/moviment-animals/SortidesTab.tsx` | `FormVenda`, `FormAbarrar`, `FormMort` i `SortidesAbarrarPendents` |
| `src/components/moviment-animals/SelectorAnimals.tsx`, `src/hooks/useSeleccioAnimals.ts` | Selecció d'animals compartida |
| `src/lib/query/invalidarAnimals.ts` | Refresca llistats, lots, comptadors i arxiu després de qualsevol canvi |
| `src/lib/api/sortides.ts` | Respostes d'error comunes als endpoints de sortida |
| `src/lib/db/queries/baixes.ts` | SQL de les sortides |

---

## 7. Fora d'Abast

Lectura de codi de barres o RFID: només es busca pel DIB escrit.
