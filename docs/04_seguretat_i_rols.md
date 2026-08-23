# 04 — Seguretat i Control d'Accés per Rols

> **Versió:** 1.0.0  
> **Última actualització:** Juny de 2026

---

## 1. Principis de Seguretat

- **Mínim privilegi:** Cada rol té accés únicament a les operacions que necessita per a la seva funció.
- **Defensa en profunditat:** L'accés es controla a tres nivells: schema de BD, RLS, i capa d'aplicació (API).
- **Autenticació robusta:** JWT de curta durada amb refresh tokens.
- **Auditoria:** Totes les operacions crítiques deixen rastre identificable.

---

## 2. Rols d'Usuari

### 2.1. Definició de Rols

| Rol | Perfil Típic | Descripció |
|-----|-------------|-----------|
| **Admin** | Propietari de la granja, cap d'explotació | Accés complet a tots els mòduls i a la configuració del tenant |
| **Veterinari** | Veterinari extern o de la granja | Accés al mòdul sanitari i consulta de fitxes d'animals |
| **Treballador** | Peó, operari diari | Registre de dades del dia: pesos, consums, estat de salut bàsic |

### 2.2. Matriu de Permisos per Mòdul

> **Llegenda:** ✅ Accés total · 📖 Només lectura · ✏️ Lectura + creació (sense editar/esborrar) · ❌ Sense accés

| Mòdul / Acció | Admin | Veterinari | Treballador |
|---------------|-------|-----------|------------|
| **Dashboard** | ✅ | 📖 | 📖 (limitat) |
| **Animals — Llistat actius** | ✅ | 📖 | ✏️ (pes, llet, estat salut) |
| **Animals — Alta individual** | ✅ | ✅ | ❌ |
| **Animals — Alta massiva CSV** | ✅ | ❌ | ❌ |
| **Animals — Baixa (venda/mort)** | ✅ | ✅ | ❌ |
| **Animals — Selecció múltiple / Moure a lot** | ✅ | ✅ | ❌ |
| **Animals — Fitxa de detall (consulta)** | ✅ | ✅ | 📖 |
| **Animals — Donar de baixa des de la fitxa** | ✅ | ✅ | ❌ |
| **Granja/Corts — Consulta** | ✅ | ✅ | 📖 |
| **Granja/Corts — Crear/editar granges, zones i corts** | ✅ | ✅ | ❌ |
| **Lots — Consulta i detall d'animals** | ✅ | ✅ | 📖 |
| **Lots — Crear lots** | ✅ | ✅ | ❌ |
| **Lots — Moure animals entre lots** | ✅ | ✅ | ❌ |
| **Moviment Animals — Moure entre corts/naus (mai de lot)** | ✅ | ✅ | ✅ |
| **Mòdul Sanitari — Consulta (inventari i tractaments)** | ✅ | ✅ | 📖 |
| **Mòdul Sanitari — Gestió (alta medicament, aplicar tractament)** | ✅ | ✅ | ❌ |
| **Mòdul Sanitari — Càrrega CSV fàrmacs** | ✅ | ✅ | ❌ |
| **Logística — Consums massius** | ✅ | ❌ | ✅ |
| **Logística — Estoc magatzems** | ✅ | ❌ | 📖 |
| **Arxiu / Històric** | ✅ | 📖 | ❌ |
| **Vedells Mamons — Registre lactància** | ✅ | ❌ | ✅ |
| **Vedells Mamons — Configuració presets** | ✅ | ❌ | ❌ |
| **Configuració — Catàleg de races** | ✅ | ❌ | ❌ |
| **Configuració — Gestió d'usuaris** | ✅ | ❌ | ❌ |
| **Configuració — Paràmetres generals** | ✅ | ❌ | ❌ |
| **Llistats — Crear/editar/exportar (Animals, Tractaments, Baixes, Pesades, Llet)** | ✅ | ✅ | ❌ |
| **Llistats — Origen "Estoc" (sitges/magatzems)** | ✅ | ❌ | ❌ |

> Les variants massives de baixa (`baixa-massiva`, `abarrar-massiva`,
> `abarrar-completar-massiu`) apliquen el mateix criteri que la seva
> contrapart individual: Admin i Veterinari.

---

## 3. Autenticació

### 3.1. Flux d'Autenticació JWT

```
Client                        API                          BD (public)
  │                            │                               │
  │── POST /api/v1/auth/login ─►│                               │
  │   { email, password }       │── SELECT users WHERE email ──►│
  │                            │◄── { user, tenant, rol } ──────│
  │                            │                               │
  │                            │  [Valida bcrypt password_hash] │
  │                            │  [Genera JWT + Refresh Token]  │
  │                            │                               │
  │◄── 200 { access_token,     │                               │
  │          refresh_token } ──│                               │
  │                            │                               │
  │── GET /api/v1/animals ─────►│                               │
  │   Authorization: Bearer... │  [Valida JWT]                 │
  │                            │  [Extreu tenant_id, rol]      │
  │                            │── SET search_path TO ─────────►│
  │                            │   tenant_00001, public        │
  │◄── 200 { animals: [...] } ─│◄── [ ResultSet ] ─────────────│
```

### 3.2. Estructura del JWT

```json
{
  "header": {
    "alg": "HS256",
    "typ": "JWT"
  },
  "payload": {
    "sub": "42",
    "tenant_id": "1",
    "tenant_schema": "tenant_00001",
    "rol": "Treballador",
    "iat": 1719000000,
    "exp": 1719003600
  }
}
```

> **Durada tokens:**
> - `access_token`: **1 hora** (operativa a peu de granja)
> - `refresh_token`: **30 dies** (renovat en cada ús actiu)

### 3.3. Renovació de Token

```
Client                        API
  │                            │
  │── POST /api/v1/auth/refresh►│
  │   { refresh_token }         │  [Valida refresh_token]
  │                            │  [Comprova que l'usuari segueix actiu]
  │◄── 200 { access_token,     │  [Genera nous tokens]
  │          refresh_token } ──│  [Invalida el refresh_token anterior]
```

### 3.4. Gestió de Contrasenyes

- Emmagatzematge: **bcrypt** amb cost factor **>= 12**
- Longitud mínima: **10 caràcters**
- Sense restriccions de composició (evitar patrons previsibles)
- Restabliment: per correu electrònic amb token d'un sol ús (TTL: 1 hora)

---

## 4. Autorització a Nivell d'API

### 4.1. Middleware de Verificació de Rol

Cada endpoint de l'API declara els rols permesos. El middleware intercepta el request i verifica:

1. Presència i validesa del JWT
2. Que el rol de l'usuari estigui autoritzat per a l'endpoint
3. Que el tenant de l'usuari coincideixi amb els recursos sol·licitats

```
Exemple de decoradors per endpoint (pseudocodi):

@requires_auth
@requires_rol(['Admin'])
POST /api/v1/animals/bulk-import

@requires_auth
@requires_rol(['Admin', 'Veterinari'])
POST /api/v1/medicaments/

@requires_auth
@requires_rol(['Admin', 'Treballador'])
POST /api/v1/registre-pes/
```

### 4.2. Respostes d'Error d'Autorització

| Situació | Codi HTTP | Resposta |
|----------|----------|---------|
| Sense token | 401 | `{ "error": "Token d'autenticació requerit" }` |
| Token expirat | 401 | `{ "error": "Token expirat", "code": "TOKEN_EXPIRED" }` |
| Token invàlid | 401 | `{ "error": "Token invàlid" }` |
| Rol insuficient | 403 | `{ "error": "Sense permisos per a aquesta operació" }` |

---

## 5. Seguretat de les Comunicacions

### 5.1. HTTPS Obligatori

- Tot el tràfic sota **TLS 1.3** (mínim TLS 1.2)
- Redirect automàtic de HTTP a HTTPS
- **HSTS** activat: `Strict-Transport-Security: max-age=31536000; includeSubDomains`
- Certificats: Let's Encrypt amb renovació automàtica

### 5.2. Capçaleres de Seguretat HTTP

```
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
X-XSS-Protection: 1; mode=block
Content-Security-Policy: default-src 'self'; ...
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: geolocation=(), microphone=(), camera=()
```

### 5.3. Protecció contra Atacs Comuns

| Atac | Mesura |
|------|--------|
| **Injecció SQL** | Queries parametritzades (mai concatenació de strings) |
| **Força bruta login** | Rate limiting: màxim 5 intents per IP per 15 minuts |
| **CSRF** | Tokens CSRF per a formularis; APIs REST usen JWT (immune per disseny) |
| **XSS** | CSP estricta + sanitització d'inputs al backend |
| **Exposició de dades** | Cap dada de tenant en URLs; sempre body o capçaleres |

---

## 6. Auditoria d'Accions Crítiques

Les següents accions generen un registre d'auditoria immutable:

| Acció | Dades registrades |
|-------|------------------|
| Login / Logout | Usuari, IP, timestamp, èxit/error |
| Alta/Baixa d'animals | Usuari, animal_id, timestamp, rol |
| Aplicació de tractaments | Usuari, animal_id, medicament, dosi, timestamp |
| Baixa per mort | Usuari, animal_id, causa, codi recollida, timestamp |
| Baixa per venda | Usuari, animal_id, comprador, pes, preu, timestamp |
| Càrrega de CSV | Usuari, tipus (animals/fàrmacs), nº registres, timestamp |
| Canvi de contrasenya | Usuari, timestamp, IP |
| Creació/eliminació d'usuaris | Admin, usuari afectat, timestamp |

```sql
-- Taula d'auditoria al schema públic (transversal a tots els tenants)
CREATE TABLE public.audit_log (
    id              BIGSERIAL PRIMARY KEY,
    tenant_id       INTEGER REFERENCES public.tenants(id),
    user_id         INTEGER REFERENCES public.users(id),
    accio           VARCHAR(100) NOT NULL,
    taula_afectada  VARCHAR(100),
    registre_id     INTEGER,
    dades_json      JSONB,
    ip_origen       INET,
    creat_el        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_tenant ON public.audit_log(tenant_id, creat_el DESC);
CREATE INDEX idx_audit_user ON public.audit_log(user_id, creat_el DESC);
```

> **Retenció:** Els logs d'auditoria es conserven un mínim de **5 anys** per compliment legal (normativa sectorial agrícola i RGPD).

### 6.1. Convenció de Valors del Camp `accio` per a Login

| Valor de `accio` | Quan es registra | `user_id` |
|-------------------|------------------|-----------|
| `LOGIN` | Login amb èxit | Informat (usuari identificat) |
| `LOGIN_FAILED` | Intent fallit (email no existent o contrasenya incorrecta) | `NULL` (no es pot identificar l'usuari amb certesa) |
| `LOGIN_BLOCKED` | Intent rebutjat per rate limiting (massa intents) | `NULL` |
| `LOGOUT` | Tancament de sessió | Informat |

### 6.2. Relació amb `login_attempts` (Rate Limiting Tècnic)

El rate limiting del login utilitza una taula separada, **`public.login_attempts`** (vegeu [`database/04_schema_login_attempts.sql`](../database/04_schema_login_attempts.sql)), amb un propòsit diferent del d'`audit_log`:

| | `login_attempts` | `audit_log` |
|---|---|---|
| **Propòsit** | Mecanisme tècnic de rate limiting (finestra de 15 min) | Auditoria legal a llarg termini |
| **Retenció** | 48 hores (purga automàtica) | 5 anys |
| **Base legal** | Minimització de dades (Art. 5.1.c RGPD) — la finalitat tècnica no requereix conservació més llarga | Obligació de traçabilitat i seguretat |
| **Conté dades personals de llarga durada?** | No (es purga) | Sí, amb política de retenció definida |

Un mateix esdeveniment de login fallit genera **una fila a cada taula**: una a `login_attempts` (per decidir si bloquejar el següent intent) i una a `audit_log` amb `accio = 'LOGIN_FAILED'` (per a l'auditoria permanent). Són responsabilitats independents i no s'han de fusionar.

### 6.3. `public.login_log` — Registre Permanent d'Intents de Login (Geolocalitzat)

A més de `login_attempts` i `audit_log`, cada intent de login (èxit o
fracàs) genera també una fila a **`public.login_log`**
([`database/28_migracio_login_log.sql`](../database/28_migracio_login_log.sql)):
un registre **permanent (sense purga)**, específic de login, pensat per
a investigació de seguretat — amb detall que `audit_log` no guarda per
disseny (és genèric per a totes les accions):

| Columna | Contingut |
|---------|-----------|
| `email` | Email introduït a l'intent |
| `ip` | IP real del client (mateixa extracció que `login_attempts`, vegeu `extreureIp()`) |
| `user_agent` | Capçalera `User-Agent` del navegador |
| `pais` / `regio` / `ciutat` / `latitud` / `longitud` | Geolocalització de la IP (servei extern, `ipinfo.io`) — `NULL` si el servei falla o la IP no és geolocalitzable |
| `exit` | Èxit o fracàs de l'intent |
| `attempted_el` | Data/hora |

**Geolocalització:** es crida `ipinfo.io` en **servidor** (mai des del
middleware Edge ni del client) dins `src/lib/auth/loginLog.ts`, envoltat
amb `after()` de `next/server` perquè la crida externa no bloquegi la
resposta de login — si falla o triga, es desen camps `NULL`, mai
trenca el login. Admet un token opcional (`IPINFO_TOKEN`) per ampliar
la quota gratuïta.

**Nombre d'intents:** es calcula per **consulta d'agregació** (`COUNT`
sobre `attempted_el` en una finestra de temps, agrupat per `ip` o
`email`) en lloc de guardar-se com a columna mutable — més auditable i
sense condicions de carrera.

`login_log` és additiva, no substitueix cap responsabilitat existent:
`login_attempts` segueix sent l'únic mecanisme de rate limiting
(purga 48h) i `audit_log` segueix sent l'auditoria legal transversal
(retenció 5 anys). No tocar cap de les dues en implementar canvis sobre
`login_log`.
