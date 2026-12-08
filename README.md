<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/hero-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/readme/hero-light.png" />
  <img alt="UAM Connect — Universidad Americana · Facultad de Ingeniería y Arquitectura" src="docs/assets/readme/hero-light.png" width="100%" />
</picture>

<br />

[![Node.js](https://img.shields.io/badge/Node.js-22_LTS-339933?style=flat-square&logo=nodedotjs&logoColor=white)](backend_api/package.json)
[![Express](https://img.shields.io/badge/Express-5.3-07262E?style=flat-square&logo=express&logoColor=white)](backend_api/package.json)
[![Prisma](https://img.shields.io/badge/Prisma_ORM-7.10-2D3748?style=flat-square&logo=prisma&logoColor=white)](backend_api/prisma/schema.prisma)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17%2F18-336791?style=flat-square&logo=postgresql&logoColor=white)](backend_api/prisma/schema.prisma)
[![Next.js](https://img.shields.io/badge/Next.js-16.4-000000?style=flat-square&logo=nextdotjs&logoColor=white)](app_web/package.json)
[![React](https://img.shields.io/badge/React-19.3-0099A8?style=flat-square&logo=react&logoColor=white)](app_web/package.json)
[![Flutter](https://img.shields.io/badge/Flutter-3.44%2B-02569B?style=flat-square&logo=flutter&logoColor=white)](app_movil/pubspec.yaml)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker&logoColor=white)](docker-compose.dev.yml)

<p align="center">
  <strong>«Desarrollo de un sistema multiplataforma para la gestión de vacantes, pasantías y postulaciones de estudiantes y egresados de la Universidad Americana»</strong>
</p>

<p align="center">
  <a href="#-resumen-del-proyecto">Resumen</a> ·
  <a href="#-ecosistema-multiplataforma">Ecosistema</a> ·
  <a href="#-arquitectura-y-diagramas-del-sistema">Arquitectura y Diagramas</a> ·
  <a href="#-seguridad-integridad-y-gobernanza">Seguridad</a> ·
  <a href="#-estructura-del-repositorio">Estructura</a> ·
  <a href="#-puesta-en-marcha">Ejecución</a> ·
  <a href="#-verificación-y-documentación">Pruebas y Docs</a>
</p>

</div>

---

## 🏛️ Ficha Académica e Institucional

| Campo | Detalle Oficial |
| :--- | :--- |
| **Institución** | Universidad Americana (**UAM**) — Managua, Nicaragua |
| **Unidad Académica** | **Facultad de Ingeniería y Arquitectura (FIA)** · Carrera de **Ingeniería en Sistemas de Información** |
| **Vinculación Institucional** | Dirección de Extensión e Innovación (**DIEX**) |
| **Modalidad** | Tesis de Grado para optar al título de Ingeniero en Sistemas de Información |
| **Autores** | **Br. Edmundo Gabriel Martínez De Valle** · **Br. Hoowerts Jousepp Gross Castillo** |
| **Docente / Tutor** | **MSc. Carlos Alexander Mendoza Jacomino** |
| **Fecha de Defensa** | Noviembre de 2026 |

---

## 📌 Resumen del Proyecto

**UAM Connect** es una plataforma institucional multiplataforma concebida para centralizar, formalizar y auditar el ciclo completo de vinculación laboral y académica entre **estudiantes activos**, **egresados**, **empresas aliadas** y la coordinación administrativa de **DIEX** en la Universidad Americana.

El sistema sustituye la difusión dispersa por canales informales mediante una arquitectura centrada en una **API REST única como límite de confianza**, garantizando:

1. **Identidad académica verificada:** cotejo contra el padrón institucional multicarrera mediante **CIF textual de 8 dígitos** y política de correo institucional `@uamv.edu.ni` para altas de estudiantes y egresados.
2. **Trazabilidad extremo a extremo:** ciclo formal de 5 estados de postulación (`SUBMITTED`, `IN_REVIEW`, `INTERVIEW`, `SELECTED`, `REJECTED`), gobernanza de empresas y moderación versionada de ofertas laborales y pasantías (`CURRICULAR` y `NON_CURRICULAR`).
3. **Inmutabilidad histórica y privacidad documental:** cada postulación preserva la versión exacta de la oferta (`JobVersion`) y del currículum (`CvDocument`) vigente al momento del envío, con resguardo privado verificado por huella `SHA-256` y estructura PDF (`qpdf`), sin exponer enlaces públicos ni adjuntos por correo.
4. **Sincronización multiplataforma inmediata:** cualquier acción ejecutada desde la aplicación móvil Android se refleja en tiempo real sobre el portal web y el panel administrativo institucional.

---

## 🧩 Ecosistema Multiplataforma

El repositorio integra **cuatro módulos de software desacoplados** que convergen sobre contratos tipados (`Zod` / `TypeScript` / `Dart`):

| Módulo | Identidad Visual | Rol y Usuarios | Stack Principal | Puerto Local |
| :--- | :---: | :--- | :--- | :---: |
| **[`app_movil/`](app_movil)**<br/>App Móvil Android | <img src="docs/assets/readme/jaguar-emblem.png" alt="UAM Connect Mobile" height="38" /> | **Estudiantes y Egresados**<br/>Exploración de vacantes y pasantías, perfil académico, horario/disponibilidad, carga segura de CV, postulación única y seguimiento de estados. | `Flutter 3.44+` · `Dart 3.12`<br/>`Riverpod 3` · `GoRouter 17`<br/>`Dio 5` · `ScreenUtil` | Dispositivo / Emulador Android |
| **[`app_web/`](app_web)**<br/>Portal Web Institucional | <picture><source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/uam-connect-dark.png" /><img src="docs/assets/readme/uam-connect-light.png" alt="UAM Connect Web" height="28" /></picture> | **Participantes y Empresas**<br/>Portal unificado en escritorio y móvil web para postulantes y reclutadores: publicación estructurada de ofertas, recepción de candidatos y descarga autorizada de CV. | `Next.js 16.4` · `React 19.3`<br/>`TypeScript 5.9` · `Tailwind 4`<br/>`Radix UI` · `Vitest` · `Playwright` | `3000` |
| **[`web_admin/`](web_admin)**<br/>Panel Administrativo | <picture><source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/uam-panel-dark.png" /><img src="docs/assets/readme/uam-panel-light.png" alt="UAM Panel Administrator" height="30" /></picture> | **Coordinación DIEX**<br/>Importación del padrón institucional CIF, aprobación/suspensión de empresas, moderación de ofertas, supervisión de pasantías y exportación `XLSX` / `PDF`. | `Next.js 16.4` · `React 19.3`<br/>`TypeScript 5.9` · `Tailwind 4`<br/>`shadcn/ui` · `Framer Motion` | `3001` |
| **[`backend_api/`](backend_api)**<br/>API REST + Worker | <img src="docs/assets/readme/fia-icon.png" alt="API Core" height="32" /> | **Núcleo Transaccional Único**<br/>Autenticación `JWT` + sesiones revocables, control `RBAC`, reglas de negocio, transacciones `ACID`, custodia documental, bitácora auditable y cola de correo. | `Node.js 22` · `Express 5.3`<br/>`Prisma 7.10` · `Zod 4.6`<br/>`PostgreSQL` · `Cloudflare R2` | `5000` |

---

## 🏗️ Arquitectura y Diagramas del Sistema

### 1. Topología General y Límite Único de Confianza

Ningún cliente accede de forma directa a la base de datos ni a los contenedores de almacenamiento. Toda lectura, mutación o descarga documental atraviesa la capa de autenticación, autorización por rol (`RBAC`) y validación esquemática de `backend_api`.

```mermaid
flowchart LR
    subgraph Clientes["Capa de Presentación Multiplataforma"]
        MOB["App Móvil Android — Flutter · Riverpod · Dio"]
        WEB["Portal Web — Next.js 16 · Participantes y Empresas"]
        ADM["Panel Administrativo DIEX — Next.js 16 · Gobernanza"]
    end

    subgraph Nucleo["Límite Único de Confianza — backend_api"]
        API["API REST Centralizada — Express 5 · JWT · RBAC · Zod 4"]
        WRK["Worker Asíncrono — Outbox de Notificaciones y Limpieza"]
    end

    subgraph Datos["Persistencia e Infraestructura"]
        PG[("PostgreSQL — 41 Modelos · 38 Migraciones")]
        DOC[("Almacenamiento Privado — CVs PDF · Padrón · R2")]
        SMTP["Despacho de Correo — SMTP Transaccional / Mailpit"]
    end

    MOB <-->|"HTTPS + JSON / JWT"| API
    WEB <-->|"HTTPS + JSON / JWT"| API
    ADM <-->|"HTTPS + JSON / JWT"| API

    API <-->|"Transacciones ACID · Prisma 7"| PG
    API <-->|"SHA-256 + qpdf · FileUploadIntent"| DOC
    API -->|"Encolado Outbox"| PG
    WRK <-->|"Lectura de Cola y Latido"| PG
    WRK -->|"Avisos sin Adjuntos"| SMTP
    WRK -->|"Depuración de Huérfanos"| DOC
```

---

### 2. Flujo Transaccional de Postulación e Inmutabilidad Histórica

Para impedir condiciones de carrera, postulaciones duplicadas o alteraciones retroactivas de requisitos o currículums, el registro de una candidatura ejecuta un bloqueo pesimista con anclaje inmutable de versiones:

```mermaid
sequenceDiagram
    autonumber
    actor P as Estudiante / Egresado
    participant C as App Móvil / Portal Web
    participant A as API REST (Express 5)
    participant DB as PostgreSQL (Prisma 7)
    participant S as Almacenamiento Privado
    participant W as Worker de Notificaciones

    P->>C: Confirma postulación a vacante o pasantía
    C->>A: POST /api/applications (JWT + jobId + consentimientos)
    A->>A: Verifica sesión activa, rol (STUDENT/ALUMNI) y elegibilidad
    A->>DB: BEGIN TRANSACTION + SELECT Job FOR UPDATE
    DB-->>A: Oferta APPROVED + JobVersion vigente + CvDocument activo
    A->>DB: Valida UNIQUE(userId, jobId) y exclusividad de pasantía activa
    A->>DB: INSERT Application (anclada a jobVersionId y cvDocumentId)
    A->>DB: INSERT ApplicationEvent + Notification (Outbox)
    A->>DB: COMMIT
    A-->>C: 201 Created — Estado inicial SUBMITTED
    W->>DB: Procesa evento pendiente en cola
    W-->>P: Notificación institucional de confirmación (sin adjuntar CV)
    Note over A,S: La empresa reclutadora solo accede al CV mediante descarga autenticada (nosniff)
```

---

### 3. Máquinas de Estado de Gobernanza Institucional

El sistema modela explícitamente los ciclos de vida de **ofertas**, **postulaciones** (5 estados verificables) y **pasantías** conforme a las enumeraciones definidas en [`backend_api/prisma/schema.prisma`](backend_api/prisma/schema.prisma):

```mermaid
stateDiagram-v2
    direction LR

    state "Ciclo de Oferta (JobStatus)" as Oferta {
        [*] --> DRAFT: Creación por Empresa
        DRAFT --> PENDING_APPROVAL: Envío a revisión
        PENDING_APPROVAL --> APPROVED: Aprobación DIEX (crea JobVersion)
        PENDING_APPROVAL --> REJECTED_JOB: Observaciones DIEX
        REJECTED_JOB --> PENDING_APPROVAL: Corrección y reenvío
        APPROVED --> CLOSED: Cierre de convocatoria / cupo
    }

    state "Ciclo de Postulación (ApplicationStatus)" as Postulacion {
        [*] --> SUBMITTED: Postulación única registrada
        SUBMITTED --> IN_REVIEW: Revisión por Empresa
        IN_REVIEW --> INTERVIEW: Convocatoria a entrevista
        IN_REVIEW --> REJECTED_APP: No seleccionada
        INTERVIEW --> SELECTED: Candidatura seleccionada
        INTERVIEW --> REJECTED_APP: No seleccionada
    }

    state "Ciclo de Pasantía (InternshipStatus)" as Pasantia {
        [*] --> RESERVED: Candidatura seleccionada
        RESERVED --> ACTIVE: Inicio autorizado por DIEX
        ACTIVE --> COMPLETED: Finalización + Resultado laboral
        RESERVED --> CANCELLED: Cancelación auditada
        ACTIVE --> CANCELLED: Interrupción justificada
    }
```

> [!NOTE]
> **Alcance del estado `SELECTED`:** En coherencia con la delimitación metodológica de la tesis, el estado *«Seleccionada»* representa la decisión final del proceso de evaluación dentro de la plataforma; para pasantías completadas, el seguimiento posterior se registra de forma separada en `InternshipEmploymentRevision` (`HIRED`, `NOT_HIRED`, `UNKNOWN`).

---

### 4. Modelo Relacional Nuclear (Síntesis de Dominios)

El esquema relacional en [`backend_api/prisma/schema.prisma`](backend_api/prisma/schema.prisma) comprende **41 modelos** y **15 enumeraciones** evolucionados a través de **38 migraciones versionadas**. Sus entidades nucleares se articulan alrededor de cinco dominios:

```mermaid
erDiagram
    InstitutionalRecord ||--o| StudentProfile : "valida CIF (8 digitos)"
    InstitutionalRecord ||--o{ AcademicEnrollment : "padron multicarrera"
    AcademicProgram ||--o{ AcademicEnrollment : "programa academico"

    User ||--o| StudentProfile : "STUDENT / ALUMNI"
    User ||--o| CompanyProfile : "COMPANY"
    User ||--o| AdminProfile : "ADMIN (DIEX)"
    User ||--o{ AuthSession : "sesiones revocables"

    StudentProfile ||--o{ CvDocument : "versiones SHA-256"
    StudentProfile ||--o| ParticipantWeeklySchedule : "horario y disponibilidad"
    StudentProfile ||--o| StudentPersonalInformation : "AES-256-GCM opcional"

    CompanyProfile ||--o{ Job : "publica ofertas"
    CompanyProfile ||--o{ CompanyOperationEvent : "ENABLED / SUSPENDED"
    Job ||--o{ JobVersion : "instantanea aprobada"

    User ||--o{ Application : "UNIQUE(userId, jobId)"
    Job ||--o{ Application : "recibe candidaturas"
    JobVersion ||--o{ Application : "congela requisitos"
    CvDocument ||--o{ Application : "congela CV enviado"

    Application ||--o{ ApplicationEvent : "trazabilidad de estados"
    Application ||--o{ AcademicGradeConsent : "consentimiento de promedio"
    Application ||--o| InternshipPlacement : "ciclo de pasantia"
    InternshipPlacement ||--o{ InternshipEmploymentRevision : "resultado post-pasantia"
```

---

## 🔐 Seguridad, Integridad y Gobernanza

| Dominio | Mecanismo Implementado en Código |
| :--- | :--- |
| **Identidad Académica y Dominio** | Validación estricta de **CIF de 8 dígitos** (conservando ceros iniciales) frente al padrón institucional y obligatoriedad de correo `@uamv.edu.ni` en nuevos registros `STUDENT` y `ALUMNI` ([`docs/T19_ROLLBACK_DOMINIO_INSTITUCIONAL.md`](docs/T19_ROLLBACK_DOMINIO_INSTITUCIONAL.md)). |
| **Sesiones y Control de Acceso** | `JWT` respaldado por sesiones persistentes (`AuthSession`, `AuthRefreshToken`) con **revocación inmediata** (`401 SESSION_REVOKED`) ante cambio de contraseña o suspensión administrativa, más cabeceras `Helmet` y `express-rate-limit`. |
| **Custodia Privada de Documentos** | Validación de bytes mágicos `%PDF-`, verificación estructural con `qpdf`, huella criptográfica `SHA-256`, registro previo `FileUploadIntent` para limpieza de huérfanos, descarga autenticada (`nosniff`) y bloqueo explícito de adjuntos en correo (`CV_ATTACHMENT_FORBIDDEN`). |
| **Privacidad por Diseño** | Consentimiento granular del participante por cada postulación para compartir su promedio académico verificado (`AcademicGradeConsent`) y cifrado autenticado `AES-256-GCM` para información personal sensible (`StudentPersonalInformation`). |
| **Gobernanza Empresarial Dual** | Aprobación inicial, suspensión operativa inmediata (`403 COMPANY_SUSPENDED` sin republicación automática al reactivar) y segregación de funciones para cambios de razón social o RUC/NIF (`CompanyIdentityChange`). |
| **IA Fuera del Núcleo Crítico** | En el perfil oficial de tesis ([`docker-compose.thesis.yml`](docker-compose.thesis.yml)), los proveedores externos de IA permanecen deshabilitados por defecto (`AI_EXTERNAL_ENABLED=false`, `ACADEMIC_SCHEDULE_AI_ENABLED=false`); las ayudas de revisión operan con reglas locales deterministas y **nunca** toman decisiones de selección o autorización. |

---

## 📂 Estructura del Repositorio

```text
uam-connect-tesis/
├── app_movil/                     # Aplicación móvil Android en Flutter (Participantes)
│   ├── assets/                    # Tipografía Poppins, logotipos oficiales, ilustraciones y Lottie
│   ├── lib/                       # Arquitectura por capas (core, features, providers Riverpod, router)
│   └── test/                      # +540 pruebas automatizadas de widgets, sesión, rutas y validación
├── app_web/                       # Portal Web Institucional en Next.js 16 (Participantes y Empresas)
│   ├── public/assets/             # Recursos gráficos del portal y landing institucional
│   ├── src/                       # App Router, vistas por rol, componentes accesibles y cliente API
│   └── tests/                     # Suites unitarias (Vitest) y pruebas E2E (Playwright Chromium)
├── web_admin/                     # Panel Administrativo DIEX en Next.js 16 (UAM Panel Administrator)
│   ├── app/                       # Módulos de dashboard: usuarios/padrón, empresas, vacantes, pasantías, reportes
│   ├── components/                # Componentes de gobernanza y primitivas UI (shadcn/ui)
│   └── lib/                       # Cliente HTTP centralizado (apiClient.ts) y utilidades de exportación
├── backend_api/                   # API REST Centralizada (Express 5 + Prisma 7) y Worker asíncrono
│   ├── contracts/                 # Contratos transversales Zod de identidad académica
│   ├── prisma/                    # schema.prisma (41 modelos) y 38 migraciones SQL versionadas
│   ├── scripts/                   # Ejecutores de pruebas aisladas, preflight, respaldos y verificación
│   ├── src/                       # Controladores, servicios, middlewares RBAC, utilidades y workers
│   └── tests/                     # Suites unitarias y de integración sobre PostgreSQL aislado
├── infra/                         # Configuraciones Caddy, Dockerfile operativo, systemd y Cloudflare Worker
├── docs/                          # Contratos técnicos (T01–T20), matrices de QA, diseño y guías de entorno
│   └── assets/readme/             # Banners y logotipos institucionales adaptativos (Light / Dark)
├── docker-compose.dev.yml         # Entorno local completo (PostgreSQL + Mailpit + API + Worker + Web Admin)
├── docker-compose.thesis.yml      # Perfil endurecido de defensa de tesis (Safe-Off por defecto)
├── docker-compose.staging.yml     # Perfil de preproducción con proxy inverso
└── docker-compose.pilot.yml       # Perfil de piloto institucional controlado
```

---

## 🚀 Puesta en Marcha

> [!IMPORTANT]
> Este repositorio agrupa cuatro aplicaciones independientes (sin *workspace* raíz de `npm`). Ejecute siempre los comandos de paquetes desde el directorio del módulo correspondiente. Nunca versione archivos `.env` con credenciales reales.

### Requisitos Previos

- **Node.js** `>= 22.x` y **npm** `>= 10.x`
- **PostgreSQL** `16+` / `17+` / `18` (local o mediante **Docker Desktop**)
- **Flutter SDK** `>= 3.44.0` (Dart `^3.12.0`) para compilar o ejecutar `app_movil`

---

### Opción A · Entorno Rápido con Docker Compose (Backend + BD + Mailpit + Panel DIEX)

Levanta PostgreSQL (`5433`), Mailpit (`8025`), migraciones Prisma, API REST (`5000`), Worker de notificaciones y Panel Administrativo (`3001`):

```bash
docker compose -f docker-compose.dev.yml up --build
```

- **API REST:** `http://localhost:5000/api`
- **Panel Administrativo DIEX (`web_admin`):** `http://localhost:3001`
- **Bandeja local de correos (`Mailpit`):** `http://localhost:8025`

---

### Opción B · Ejecución Modular en Desarrollo Local

#### 1. API REST Centralizada (`backend_api`)

```bash
cd backend_api
npm install
# Configurar DATABASE_URL, JWT_SECRET y PORT=5000 en backend_api/.env
npx prisma migrate deploy
npm run dev
```

#### 2. Portal Web Institucional (`app_web`)

```bash
cd app_web
npm install
# Por defecto consume NEXT_PUBLIC_API_URL=http://localhost:5000/api
npm run dev
```

Disponible en `http://localhost:3000`.

#### 3. Panel Administrativo DIEX (`web_admin`)

```bash
cd web_admin
npm install
# Configurar NEXT_PUBLIC_API_URL=http://localhost:5000/api en .env.local
npm run dev
```

Disponible en `http://localhost:3001`.

#### 4. Aplicación Móvil Android (`app_movil`)

```bash
cd app_movil
flutter pub get
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:5000/api/
```

*(Para pruebas en dispositivo Android físico sobre red Wi-Fi de campus o local, consulte [`docs/COMO_PROBAR_UAM_CONNECT_EN_CUALQUIER_WIFI.md`](docs/COMO_PROBAR_UAM_CONNECT_EN_CUALQUIER_WIFI.md)).*

---

## 🧪 Verificación y Documentación

### Ejecución de Suites Automatizadas por Módulo

| Módulo | Comando de Verificación | Cobertura Principal |
| :--- | :--- | :--- |
| **`backend_api`** (Unitarias) | `cd backend_api && npm test` | Contratos Zod, reglas RBAC, validadores de dominio `@uamv.edu.ni`, seguridad documental y servicios (`241` pruebas unitarias). |
| **`backend_api`** (Integración PG) | `cd backend_api && npm run test:integration:local` | Crea y destruye una base PostgreSQL aislada verificando las migraciones, transacciones ACID, pasantías, cifrado y auditoría. |
| **`app_web`** | `cd app_web && npm run typecheck && npm test` | Tipado estricto TypeScript, `150` pruebas de componentes/flujos en Vitest y suites E2E en `tests/e2e/`. |
| **`web_admin`** | `cd web_admin && npm run lint && npm test` | Validación estática ESLint y `68` pruebas de contratos, reportes y gobernanza administrativa. |
| **`app_movil`** | `cd app_movil && flutter analyze && flutter test` | Análisis estático sin advertencias y `+540` pruebas de autenticación, sesión, navegación por rol y pantallas responsivas. |

---

### Documentación Técnica Destacada

- 📘 **Cierre Técnico Integral y Trazabilidad (`T01`–`T20`):** [`docs/T20_CIERRE_INTEGRAL_UAM_CONNECT.md`](docs/T20_CIERRE_INTEGRAL_UAM_CONNECT.md)
- 🛡️ **Matriz de QA y Gestión de Riesgos:** [`docs/T20_MATRIZ_QA_Y_RIESGOS.md`](docs/T20_MATRIZ_QA_Y_RIESGOS.md)
- 🎓 **Contrato de Identidad Académica y Padrón Multicarrera:** [`docs/CONTRATO_T01_IDENTIDAD_ACADEMICA.md`](docs/CONTRATO_T01_IDENTIDAD_ACADEMICA.md) · [`docs/T03_PADRON_MULTICARRERA.md`](docs/T03_PADRON_MULTICARRERA.md)
- 📧 **Política Institucional de Correos `@uamv.edu.ni`:** [`docs/T19_ROLLBACK_DOMINIO_INSTITUCIONAL.md`](docs/T19_ROLLBACK_DOMINIO_INSTITUCIONAL.md)
- 🏢 **Exclusividad de Pasantías y Reportes Institucionales:** [`docs/T07_EXCLUSIVIDAD_PASANTIAS.md`](docs/T07_EXCLUSIVIDAD_PASANTIAS.md) · [`docs/T09_REPORTES_INSTITUCIONALES_GRADUADOS.md`](docs/T09_REPORTES_INSTITUCIONALES_GRADUADOS.md)
- ⚙️ **Runbook de Piloto Institucional y Despliegue:** [`docs/T20_RUNBOOK_PILOTO_CONTROLADO.md`](docs/T20_RUNBOOK_PILOTO_CONTROLADO.md) · [`docs/WEB_01B_VERCEL_SUPABASE_R2.md`](docs/WEB_01B_VERCEL_SUPABASE_R2.md)

---

<div align="center">

<br />

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/uam-fia-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/readme/uam-fia-light.png" />
  <img alt="Universidad Americana · Facultad de Ingeniería y Arquitectura" src="docs/assets/readme/uam-fia-light.png" height="40" />
</picture>
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/uam-connect-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/readme/uam-connect-light.png" />
  <img alt="UAM Connect" src="docs/assets/readme/uam-connect-light.png" height="38" />
</picture>

<br /><br />

**Universidad Americana (UAM) · Facultad de Ingeniería y Arquitectura**  
Ingeniería en Sistemas de Información · En vinculación con **DIEX**  
*Edmundo Gabriel Martínez De Valle · Hoowerts Jousepp Gross Castillo*  
Tutor: *MSc. Carlos Alexander Mendoza Jacomino* · Managua, Nicaragua · 2026

</div>
