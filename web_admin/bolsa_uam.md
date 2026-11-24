# ARCHIVO MAESTRO DE CONTEXTO: BOLSA DE TRABAJO UAM

> Ultima actualizacion: 2026-05-08
> Alcance: monorepo con backend API, app movil Flutter y panel web administrativo.

## 1. STACK TECNOLOGICO Y ARQUITECTURA ACTUAL

- Backend API (`backend_api`): Node.js + Express 5 + Prisma ORM + PostgreSQL.
- API y servicios: JWT (autenticacion), bcrypt (hash), nodemailer (correo), Cloudinary (imagenes/CV), multer (multipart), ExcelJS (reportes XLSX), Zod (validaciones), Google GenAI/Ollama (asistencias de IA para vacantes y match).
- App movil (`app_movil`): Flutter 3 + Riverpod + GoRouter + Dio + ScreenUtil + flutter_animate + secure storage.
- Panel web (`web_admin`): Next.js 16 (App Router) + React 19 + Tailwind CSS 4 + shadcn/ui + framer-motion.
- Almacenamiento de archivos: Cloudinary para imagenes de perfil y documentos CV.

## 2. REGLAS DE NEGOCIO CLAVE (FUENTE DE VERDAD)

1. Roles unicos del sistema: `ADMIN`, `STUDENT`, `ALUMNI`, `COMPANY`.
2. Registro de estudiante/egresado: email institucional `@uamv.edu.ni` y CIF numerico de 8 digitos.
3. Registro de empresa: se crea en estado `PENDING` y sin acceso operativo completo hasta revision administrativa.
4. Aprobacion de empresa: al aprobar, puede requerirse cambio de contrasena inicial (`mustChangePassword`).
5. Rechazo de empresa: se registra estado `REJECTED` y puede incluir motivo de rechazo.
6. Ciclo de vacante: `DRAFT -> PENDING_APPROVAL -> OPEN o REJECTED -> CLOSED`.
7. Visibilidad para participantes: solo vacantes `OPEN` aparecen en el feed de participantes.
8. Postulaciones: estados `PENDING`, `REVIEWING`, `INTERVIEW`, `ACCEPTED`, `REJECTED`.
9. Guardados (favoritos): relacion unica por usuario y vacante; no se permiten duplicados.
10. El producto movil actual esta orientado a pasantias/practicas profesionales. En el flujo empresa de `app_movil`, el formulario ya no expone selector visible de tipo y publica `opportunityType = "Pasantia / Practicas Profesionales"` por defecto.
11. El salario es opcional. En las vistas compactas del estudiante y en la preview compacta de empresa, cuando no se prioriza mostrar salario se privilegia el sector como dato corto de contexto.
12. El onboarding separado del estudiante ya no forma parte del flujo activo; el login decide entre `student-skills`, `student-dashboard` o `student-profile-completion` segun el perfil real.
13. El match de recomendaciones usa carrera, skills del perfil, skills consultadas, modalidades preferidas, ciudad preferida y texto de la vacante. Si la IA no esta disponible, se usa el calculo deterministico del backend.

## 3. MODELO DE DATOS ACTUAL (PRISMA)

Enums vigentes:

- `Role`: `ADMIN`, `STUDENT`, `ALUMNI`, `COMPANY`
- `ApprovalStatus`: `PENDING`, `APPROVED`, `REJECTED`
- `JobStatus`: `DRAFT`, `PENDING_APPROVAL`, `OPEN`, `CLOSED`, `REJECTED`
- `JobModality`: `ON_SITE`, `HYBRID`, `REMOTE`
- `ApplicationStatus`: `PENDING`, `REVIEWING`, `INTERVIEW`, `ACCEPTED`, `REJECTED`

Entidades principales:

- `User`: cuenta base del sistema con rol y seguridad.
- `StudentProfile`: perfil academico/profesional del participante, incluyendo `skills`, `preferredTracks`, `preferredModalities`, `preferredCity`, `availability` y `cvUrl`.
- `CompanyProfile`: perfil empresarial con estado de aprobacion.
- `Job`: vacante con descripcion, requisitos, sector, modalidad, salario opcional y estado.
- `Application`: postulacion de participante a vacante.
- `Notification`: bandeja de alertas por usuario.
- `SavedJob`: favoritos de vacantes por participante.
- `PasswordResetToken`: recuperacion de contrasena por token/OTP.
- `AdminProfile`: datos del administrador.
- `ActivityLog`: auditoria de acciones del sistema.

```mermaid
erDiagram
    USER {
        String id PK
        String email UK
        String passwordHash
        Enum role
        Boolean mustChangePassword
        String profilePictureUrl
        DateTime createdAt
        DateTime updatedAt
    }

    STUDENT_PROFILE {
        String id PK
        String userId FK UK
        String cif UK
        String firstName
        String lastName
        String gender
        String major
        Int graduationYear
        String experience
        String cvUrl
        String[] skills
        String[] preferredTracks
        String[] preferredModalities
        String preferredCity
        String availability
    }

    COMPANY_PROFILE {
        String id PK
        String userId FK UK
        String companyName
        String contactName
        String nif
        String sector
        String phone
        String location
        String officeAddress
        String description
        Enum approvalStatus
        String rejectionReason
    }

    JOB {
        String id PK
        String companyProfileId FK
        String title
        String description
        String requirements
        String sector
        String opportunityType
        String[] targetCareers
        String location
        Enum modality
        Boolean offersSalary
        Int salaryMin
        Int salaryMax
        String salaryRange
        Enum status
        DateTime createdAt
        DateTime updatedAt
    }

    APPLICATION {
        String id PK
        String userId FK
        String jobId FK
        Enum status
        String appliedCvUrl
        DateTime appliedAt
    }

    NOTIFICATION {
        String id PK
        String userId FK
        String message
        Boolean isRead
        DateTime createdAt
    }

    SAVED_JOB {
        String id PK
        String userId FK
        String jobId FK
        DateTime createdAt
    }

    PASSWORD_RESET_TOKEN {
        String id PK
        String token UK
        String userId FK
        DateTime expiresAt
    }

    ADMIN_PROFILE {
        String id PK
        String userId FK UK
        String firstName
        String lastName
        Boolean isActive
    }

    ACTIVITY_LOG {
        String id PK
        String userId FK
        String actionType
        String entityName
        DateTime createdAt
    }

    USER ||--o| STUDENT_PROFILE : tiene
    USER ||--o| COMPANY_PROFILE : tiene
    USER ||--o| ADMIN_PROFILE : tiene
    USER ||--o{ PASSWORD_RESET_TOKEN : genera
    USER ||--o{ NOTIFICATION : recibe
    USER ||--o{ APPLICATION : realiza
    USER ||--o{ SAVED_JOB : guarda
    USER ||--o{ ACTIVITY_LOG : registra
    COMPANY_PROFILE ||--o{ JOB : publica
    JOB ||--o{ APPLICATION : recibe
    JOB ||--o{ SAVED_JOB : es_guardada
```

## 4. MAPA DE API ACTUAL

Base de rutas montadas:

- `/api/auth`
- `/api/jobs` y alias `/api/vacancies`
- `/api/applications`
- `/api/admin`
- `/api/profile`
- `/api/notifications`
- `/api/participants`
- `/api/company`

### 4.1 Autenticacion (`/api/auth`)

- Publicas: `register/student`, `register/company`, `login`, `forgot-password`, `verify-otp`, `reset-password`.
- Protegidas: `change-password`, `verify-current-password`, `update-password`.
- Seguridad activa: rate limit dedicado para auth.

### 4.2 Administracion (`/api/admin`)

- Dashboard de metricas y actividad.
- Gestion de empresas pendientes/activas.
- Aprobar o rechazar empresas.
- Revision de vacantes pendientes y cambio de estado (`OPEN`/`REJECTED`).
- Reporte de vacantes en formato XLSX.

### 4.3 Participantes (`/api/participants`)

- Feed de vacantes `OPEN` con filtros y paginacion.
- Feed de vacantes recomendadas (`/jobs/recommended`) ordenado por `matchPercentage`.
- Detalle de vacante.
- Aplicar con CV en PDF (multipart).
- Guardar/quitar vacante.
- Mis vacantes guardadas.
- Historial de postulaciones.
- El calculo de recomendaciones usa:
  - `studentProfile.major`
  - `studentProfile.skills`
  - `studentProfile.preferredTracks`
  - `studentProfile.preferredModalities`
  - `studentProfile.preferredCity`
  - skills/modalidades enviados por query
  - texto completo de la vacante y carreras objetivo

### 4.4 Perfil de participante (`/api/profile`)

- `GET /student` devuelve el perfil completo del estudiante.
- `PUT /student` actualiza perfil academico y preferencias.
- `POST /student/picture` sube la foto de perfil a Cloudinary.
- `POST /student/cv` sube o reemplaza el CV en PDF.
- El perfil persiste `skills`, `preferredTracks`, `preferredModalities`, `preferredCity`, `availability` y `cvUrl`.

### 4.5 Empresas (`/api/company`)

- Dashboard de empresa.
- Perfil de empresa (lectura/actualizacion + foto de perfil).
- Vacantes propias: crear, guardar borrador, publicar borrador, listar, cambiar estado, eliminar.
- Gestion de candidatos por vacante.
- Cambio de estado de postulaciones (con notificacion al participante).

### 4.6 Notificaciones (`/api/notifications`)

- Listar notificaciones + `unreadCount`.
- Marcar una o todas como leidas.
- Eliminar una o limpiar todas.

### 4.7 Endpoints heredados/compatibilidad

- `/api/jobs` incluye operaciones para empresa y participante autenticado.
- Endpoints de IA en jobs: `enhance-description`, `extract-requirements`, `format-description`.
- `/api/applications` mantiene flujo de aplicar y consultar aplicaciones.

## 5. PANEL WEB ADMIN (`web_admin`)

- Stack: Next.js App Router, TypeScript, Tailwind 4, shadcn/ui.
- Modulos visibles: login, dashboard, gestion de solicitudes de empresa, vacantes pendientes, empresas activas, descarga de reportes.
- Dashboard conectado a `/api/admin/dashboard-stats` con:
  - metricas principales,
  - `weeklyChartData` (publicadas vs aplicaciones, ultimos 7 dias),
  - `recentActivity` (bitacora operativa).
- Configuracion de API por variable de entorno `NEXT_PUBLIC_API_URL`.
- La vista de vacantes pendientes ya consume y presenta `sector`, `opportunityType`, `offersSalary`, `salaryMin`, `salaryMax` y `salaryRange`.
- Vistas institucionales adicionales: privacidad y terminos.

## 6. APP MOVIL FLUTTER (`app_movil`)

- Arranque con `ProviderScope` + `routerProvider` (`GoRouter`) + `sessionProvider` persistente.
- El login de estudiante ya no depende del onboarding separado: redirige a `student-skills` o `student-dashboard` segun el perfil.
- Existe una pantalla opcional de completado de perfil con foto, CV, ciudad y disponibilidad.

### 6.1 Flujo empresa

- Registro por pasos.
- Login.
- Cambio de contrasena forzado.
- Dashboard/perfil/vacantes/notificaciones.
- Flujo de seguridad (verificar contrasena actual, cambiar contrasena, exito).
- Recuperacion por OTP (`forgot -> verify -> reset`).
- Publicacion de vacantes en 3 pasos con borradores.
- La creacion de vacante ya no expone selector visible de tipo en movil; envia `Pasantia / Practicas Profesionales` como valor por defecto.
- La preview compacta de empresa muestra sector cuando no se enfatiza salario.

### 6.2 Flujo estudiante

- Bienvenida.
- Registro por pasos.
- Login real (`Dio`).
- El onboarding separado fue retirado del flujo activo.
- Pantalla de skills/preferencias que ahora guarda en backend:
  - `skills`
  - `preferredTracks`
  - `preferredModalities`
- Dashboard premium con bento-grid.
- Filtros dinamicos de vacantes: `Todas`, `Para mi`, `Pasantias`, `Remotas`, `Cerca de mi`.
- Feed compacto de recomendaciones redisenado con:
  - favoritos inline sin refresco completo del scroll,
  - barra de afinidad,
  - sector de empresa como pill inferior,
  - CTA `Ver mas`.
- Vista extendida de detalle previa a la postulacion (`student-job-detail`).
- La postulacion real desde la vista detalle del estudiante sigue pendiente de integracion en movil; el backend ya dispone del endpoint `POST /api/participants/jobs/:jobId/apply`.
- Herramienta visual de Match IA con detalle de razones, skills conectadas y skills faltantes.

### 6.3 Integraciones clave

- `Dio`, `flutter_secure_storage`, `image_picker`, `image_cropper`, `video_player`, `lottie`, `skeletonizer`.

## 7. OPERACION Y CONSISTENCIA ENTRE MODULOS

1. Este archivo debe mantenerse identico en todas las copias del monorepo.
2. Si cambia `schema.prisma`, actualizar primero secciones 2, 3 y 4.
3. Si cambia una ruta backend, actualizar mapa API y consumidores (`web_admin`/`app_movil`).
4. La fuente de verdad para estados y contratos es `backend_api/prisma/schema.prisma` y `backend_api/src/routes`.
5. Evitar documentar rutas o estados no existentes en codigo productivo.
6. Si cambia el flujo visible del estudiante o empresa en Flutter, reflejarlo en la seccion 6 del archivo maestro el mismo dia.
7. El contrato del estudiante ya no usa onboarding separado: las preferencias y medios de contacto del perfil se persisten en `/api/profile/student` y alimentan recomendaciones y completado de perfil.
