# UAM Connect · Entrega de QA hasta T07

La rama prevista para esta entrega es `qa/uam-connect-t01-t07`. Usa el comando de clonación después de que se confirme su publicación.

```powershell
git clone --single-branch --branch qa/uam-connect-t01-t07 https://github.com/hoowertsg19/uam-connect.git
Set-Location uam-connect
```

Se requiere acceso al repositorio privado. Para el conjunto actual se usó Node.js 26.7.0, npm 11.19.0, Prisma 7.10.1, PostgreSQL 18 y Flutter 3.44.0 con Dart 3.12.0. Las dos webs fijan su versión de Next.js 16 en sus respectivos archivos `package-lock.json`. Flutter Web requiere Chrome. Para Android nativo instala el JDK 17, Android SDK y un emulador, y revisa `flutter doctor`.

## Qué probar

- Acceso, sesión, perfiles, catálogo, fichas, postulaciones con CV privado, historial, notificaciones y preferencias del participante. Next.js incluye comparación, wizard de vacantes, galería y actividad semanal de empresa.
- Panel administrativo, padrón versionado, revisión de expedientes y correcciones históricas DEF-01 a DEF-06.
- CIF con ceros iniciales, identidad con dos carreras, promedios institucionales por matrícula y período, consentimiento y revocación. El rango confirmado de T06 es 0 a 100.
- Pasantías curriculares y no curriculares, reserva desde la aceptación, exclusividad entre empresas, seguimiento, finalización, cancelación y conciliación histórica.

## PostgreSQL desechable y backend local

Desde la raíz del clon en PowerShell, inicia un contenedor nuevo con un puerto publicado solo en loopback. El comando falla si el nombre o puerto ya se usan. La base, los secretos y los archivos son exclusivos de esta prueba.

```powershell
$env:POSTGRES_PASSWORD = [guid]::NewGuid().ToString('N')
docker run --rm --detach --name uam-connect-qa-postgres --label uam.environment=t01-t07 --publish 127.0.0.1:55432:5432 --env POSTGRES_USER=uam_qa --env POSTGRES_DB=uam_connect_qa --env POSTGRES_PASSWORD postgres:18-alpine
if ($LASTEXITCODE) { throw 'No se pudo crear PostgreSQL desechable.' }
$env:DATABASE_URL = "postgresql://uam_qa:$($env:POSTGRES_PASSWORD)@127.0.0.1:55432/uam_connect_qa"
Remove-Item Env:POSTGRES_PASSWORD

$ready = $false
for ($i = 0; $i -lt 45 -and -not $ready; $i++) {
  docker exec uam-connect-qa-postgres pg_isready -h 127.0.0.1 -U uam_qa -d uam_connect_qa -q
  $ready = $LASTEXITCODE -eq 0
  if (-not $ready) { Start-Sleep -Seconds 1 }
}
if (-not $ready) { throw 'PostgreSQL de QA no está listo.' }
if ((docker port uam-connect-qa-postgres 5432/tcp) -ne '127.0.0.1:55432' -or
    (docker inspect --format '{{index .Config.Labels "uam.environment"}}' uam-connect-qa-postgres) -ne 't01-t07') {
  throw 'El contenedor no coincide con el destino de QA.'
}

$env:NODE_ENV = 'development'
$env:JWT_SECRET = [guid]::NewGuid().ToString('N')
$env:OTP_SECRET = [guid]::NewGuid().ToString('N')
$env:MAIL_MODE = 'disabled'
$env:AI_EXTERNAL_ENABLED = 'false'
$env:IMAGE_STORAGE_PROVIDER = 'disabled'
$env:CV_STORAGE_DRIVER = 'local'
$env:FRONTEND_URL = 'http://localhost:3000'
$env:CORS_ORIGIN = 'http://localhost:3000,http://localhost:3001,http://localhost:3002'
$qaFiles = Join-Path (Get-Location) 'output/t01-t07-local'
$env:INSTITUTIONAL_ROSTER_DIR = Join-Path $qaFiles 'roster'
$env:CV_LOCAL_DIR = Join-Path $qaFiles 'cv'
$env:PARTICIPANT_CIF_LOGIN = 'true'
$env:ACADEMIC_ENROLLMENTS_ENABLED = 'true'
$env:ACADEMIC_GRADES_ENABLED = 'true'
$env:ACADEMIC_GRADE_SCALES = '{"QA-100":{"min":"0","max":"100"}}'
$env:INTERNSHIP_LIFECYCLE_ENABLED = 'true'

Set-Location backend_api
npm ci
if ($LASTEXITCODE) { throw 'Falló npm ci.' }
npm run prisma:generate
if ($LASTEXITCODE) { throw 'Falló Prisma Generate.' }
npx --no-install prisma migrate deploy
if ($LASTEXITCODE) { throw 'Fallaron las migraciones de QA.' }
npx --no-install prisma migrate status
if ($LASTEXITCODE) { throw 'El estado del esquema no coincide.' }
```

Prisma debe informar **29 migraciones**. La cadena contiene DEF-03 y DEF-01, T03 para matrículas, T06 para promedios y consentimiento, y T07 para exclusividad y ciclo de pasantías. El destino de este procedimiento es `127.0.0.1:55432/uam_connect_qa`. `QA-100` y los períodos de la muestra son etiquetas sintéticas de QA.

### Preparar los usuarios y las vacantes de muestra

En la misma terminal, desde `backend_api`, elige una contraseña temporal solo para estas cuentas ficticias. Usa al menos doce caracteres, con mayúscula, minúscula, número y símbolo. El bloque crea una persona, un administrador, dos empresas, tres pasantías de prueba y un empleo ordinario en una base nueva.

```powershell
$qaPassword = Read-Host 'Contraseña nueva para las cuentas sintéticas' -AsSecureString
$env:QA_LOGIN_PASSWORD = [System.Net.NetworkCredential]::new('', $qaPassword).Password
try {
@'
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const ExcelJS = require("exceljs");
const target = new URL(process.env.DATABASE_URL);
assert.equal(target.host, "127.0.0.1:55432");
assert.equal(target.pathname, "/uam_connect_qa");
assert.equal(target.username, "uam_qa");
const { validPassword } = require("./src/services/securityChallengeService");
assert.ok(process.env.QA_LOGIN_PASSWORD?.length >= 12 && validPassword(process.env.QA_LOGIN_PASSWORD));
const db = require("./src/config/prisma");

async function seed() {
  assert.equal(await db.user.count(), 0, "Usa una base desechable recién migrada.");
  const passwordHash = await bcrypt.hash(process.env.QA_LOGIN_PASSWORD, 12);
  const verified = new Date();
  const admin = await db.user.create({ data: {
    email: "qa-admin@example.invalid", passwordHash, role: "ADMIN",
    adminProfile: { create: { firstName: "QA", lastName: "Administración" } },
  } });
  const student = await db.user.create({ data: {
    email: "qa-student@example.invalid", passwordHash, role: "STUDENT",
    verifiedAt: verified, emailVerifiedAt: verified,
    privacyConsentAt: verified, privacyConsentVersion: require("./scripts/test-privacy-env.cjs").PRIVACY_POLICY_VERSION,
    studentProfile: { create: { cif: "00112233", firstName: "Alex", lastName: "QA",
      major: "Carrera QA A", registrationReviewedAt: verified } },
  } });
  const wb = new ExcelJS.Workbook();
  wb.addWorksheet("Padron").addRows([
    ["cif","academicStatus","fullName","email","major","active","graduationYear","gender","faculty"],
    ["00112233","STUDENT","Alex QA",student.email,"Carrera QA A",true],
  ]);
  wb.addWorksheet("Matriculas").addRows([
    ["cif","programCode","programName","academicStatus","gradeValue","gradeScaleCode","gradeAcademicPeriod"],
    ["00112233","QA-A","Carrera QA A","ACTIVE","91.25","QA-100","QA-PERIODO-01"],
    ["00112233","QA-B","Carrera QA B","ACTIVE","87","QA-100","QA-PERIODO-01"],
  ]);
  await require("./src/services/institutionalRosterSource").activateRoster({
    actorUserId: admin.id, filename: "padron-sintetico-qa.xlsx",
    buffer: Buffer.from(await wb.xlsx.writeBuffer()),
  });
  const makePdf = require("./tests/corePdfFixture");
  const { createImmutableCvDocument } = require("./src/utils/cvStorage");
  const { cvDocument } = await db.$transaction(tx => createImmutableCvDocument(tx, {
    userId: student.id, originalName: "cv-sintetico-qa.pdf", buffer: makePdf(), baseName: "qa-cv",
  }));
  await db.studentProfile.update({ where: { userId: student.id },
    data: { currentCvDocumentId: cvDocument.id, cvUrl: cvDocument.storageKey } });

  async function offer(company, title, opportunityType) {
    const terms = { title, description: "Oportunidad ficticia para pruebas del checkpoint QA.",
      requirements: "Datos sintéticos.", opportunityType, targetCareers: [], modality: "ON_SITE",
      location: "Managua", schedule: "Horario QA", contactDetails: "Contacto QA",
      benefitsConditions: "Condiciones QA", slotsAvailable: 1, applicationLimit: 25 };
    const job = await db.job.create({ data: { ...terms, companyProfileId: company.id, status: "OPEN", publishedAt: new Date() } });
    const version = await db.jobVersion.create({ data: { ...terms, jobId: job.id, versionNumber: 1, approvedByUserId: admin.id } });
    await db.job.update({ where: { id: job.id }, data: { currentVersionId: version.id } });
  }
  for (const letter of ["a","b"]) {
    const companyUser = await db.user.create({ data: {
      email: "qa-company-" + letter + "@example.invalid", passwordHash, role: "COMPANY",
      emailVerifiedAt: verified,
      companyProfile: { create: { companyName: "Empresa QA " + letter.toUpperCase(),
        contactName: "Contacto QA", nif: "QA-RUC-" + letter, sector: "Tecnología",
        phone: "00000000", location: "Managua", approvalStatus: "APPROVED" } },
    }, include: { companyProfile: true } });
    await offer(companyUser.companyProfile, "Pasantía QA " + letter.toUpperCase(), "INTERNSHIP");
    if (letter === "a") {
      await offer(companyUser.companyProfile, "Pasantía QA C", "INTERNSHIP");
      await offer(companyUser.companyProfile, "Empleo QA", "VACANCY");
    }
  }
  console.log("Creadas cuatro cuentas sintéticas y cuatro oportunidades de QA.");
}
seed().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => db.$disconnect());
'@ | node -
if ($LASTEXITCODE) { throw 'Falló la preparación de usuarios de QA.' }
} finally {
  Remove-Item Env:QA_LOGIN_PASSWORD -ErrorAction SilentlyContinue
}
```

Inicia la API en esa terminal con el aviso de privacidad ficticio de las pruebas, y escucha solo en loopback.

```powershell
node -e "Object.assign(process.env, require('./scripts/test-privacy-env.cjs'), {FRONTEND_URL:'http://localhost:3000'}); require('./src/index').listen(5500,'127.0.0.1')"
```

Desde otra terminal verifica `Invoke-RestMethod http://localhost:5500/api/health` y `Invoke-RestMethod http://localhost:5500/api/ready`. Los conectores de correo, IA externa e imágenes deben permanecer fuera de esta ejecución. Las pruebas de galería pueden usar el adaptador aislado del E2E de M06. Para comprobar R2 real hace falta un recurso de QA separado y autorizado.

## Clientes en terminales separadas

Ejecuta cada bloque desde la raíz del clon. Ambas aplicaciones Next.js usan `NEXT_PUBLIC_API_URL`. Flutter recibe el destino mediante `--dart-define`.

```powershell
Set-Location app_web
npm ci
$env:NEXT_PUBLIC_API_URL = 'http://localhost:5500/api'
$env:NEXT_PUBLIC_PARTICIPANT_CIF_LOGIN = 'true'
npx --no-install next dev --hostname localhost --port 3000
```

```powershell
Set-Location web_admin
npm ci
$env:NEXT_PUBLIC_API_URL = 'http://localhost:5500/api'
npx --no-install next dev --hostname localhost --port 3001
```

```powershell
Set-Location app_movil
flutter pub get
flutter run -d chrome --web-hostname localhost --web-port 3002 --dart-define=API_BASE_URL=http://localhost:5500/api/ --dart-define=PARTICIPANT_CIF_LOGIN=true --dart-define=PUSH_ENABLED=false
```

Para Android usa el identificador del emulador de `flutter devices` y `API_BASE_URL=http://10.0.2.2:5500/api/`. La dirección del emulador corresponde al loopback del host.

## Casos prioritarios

1. Entra en el panel con `qa-admin@example.invalid`. En **Vacantes → Gestionar pasantías → Clasificar versiones**, marca Pasantía QA A, B y C como curriculares con un motivo de prueba. Después inicia sesión como participante por CIF `00112233` y revisa ambas matrículas y sus promedios. Prueba también el acceso por correo.
2. En Next.js y Flutter, postula a A desde la carrera QA A y a B desde QA B. Elige el CV de perfil. Autoriza solo el promedio de QA A para la postulación A. Comprueba que solo Empresa QA A puede consultarlo. Revoca el permiso y vuelve a consultar.
3. Abre dos sesiones empresariales independientes, `qa-company-a@example.invalid` y `qa-company-b@example.invalid`. Pasa ambas candidaturas a revisión y prueba la aceptación. Debe quedar un solo compromiso, la segunda candidatura en revisión y su cupo disponible. La regresión HTTP reproduce la carrera de manera determinista.
4. Comprueba el seguimiento antes del inicio, el bloqueo en **Pasantía QA C** y la disponibilidad de **Empleo QA**. Como administrador, inicia y finaliza la pasantía aceptada. Comprueba que la candidatura restante puede ser aceptada y que la carrera completada queda excluida de nuevas pasantías curriculares.
5. Solicita la cancelación desde la empresa con el segundo compromiso. Verifica que siga reservada. Aprueba o rechaza en el panel y verifica el resultado con el participante. En una sesión aparte, comprueba que una empresa no puede operar sobre expedientes ajenos.

Para la regresión automatizada mira [T07](T07_EXCLUSIVIDAD_PASANTIAS.md) y la [prueba de concurrencia](../backend_api/tests/internship_http_postgres.test.js). Ese caso debe correr sobre **otro** contenedor vacío con nombre de base `uam_t07_<ocho hexadecimales>`, usuario de prueba no superusuario `t07_owner`, las 29 migraciones y un directorio de padrón separado. La prueba rechaza la base local habitual. Desde cada aplicación puedes ejecutar las pruebas focalizadas de T07 junto con las regresiones de aplicación, elegibilidad y sesión.

## Activación y límites

Los flags funcionales quedan desactivados por defecto. Para comprobar compatibilidad heredada reinicia la API con los cuatro flags nuevos en `false`, desactiva los flags CIF de los clientes y vuelve a ejecutar los flujos de empleo y perfil previo. Las pasantías sin clasificación explícita y las aceptaciones históricas ambiguas requieren la cola de administración; el sistema conserva sus estados anteriores. Las escalas oficiales y los recursos externos deben configurarse por separado. T08 queda fuera de este checkpoint.

Cierra las terminales de las aplicaciones y ejecuta `docker stop uam-connect-qa-postgres` para retirar la instancia desechable. Los PDF y padrones sintéticos de esta sesión quedan en el directorio ignorado `output/t01-t07-local`.
