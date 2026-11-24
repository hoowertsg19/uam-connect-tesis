-- CreateEnum
CREATE TYPE "AcademicStatus" AS ENUM ('STUDENT', 'ALUMNI');

-- CreateEnum
CREATE TYPE "OpportunityType" AS ENUM ('VACANCY', 'INTERNSHIP');

-- CreateEnum
CREATE TYPE "AuditEventType" AS ENUM ('EV_APP_01', 'EV_APP_02', 'EV_APP_03', 'EV_APP_04', 'EV_JOB_01', 'EV_JOB_02', 'EV_JOB_03', 'EV_JOB_04', 'EV_JOB_05', 'EV_JOB_06', 'EV_JOB_07', 'EV_JOB_08', 'EV_ID_01', 'EV_ID_02', 'EV_CO_01');

-- Legacy: INTERVIEW desaparece del catalogo (RN-05); se conserva como REVIEWING.
UPDATE "Application" SET "status" = 'REVIEWING' WHERE "status"::text = 'INTERVIEW';

-- AlterEnum
BEGIN;
CREATE TYPE "ApplicationStatus_new" AS ENUM ('PENDING', 'REVIEWING', 'ACCEPTED', 'REJECTED', 'WITHDRAWN');
ALTER TABLE "public"."Application" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "Application" ALTER COLUMN "status" TYPE "ApplicationStatus_new" USING ("status"::text::"ApplicationStatus_new");
ALTER TYPE "ApplicationStatus" RENAME TO "ApplicationStatus_old";
ALTER TYPE "ApplicationStatus_new" RENAME TO "ApplicationStatus";
DROP TYPE "public"."ApplicationStatus_old";
ALTER TABLE "Application" ALTER COLUMN "status" SET DEFAULT 'PENDING';
COMMIT;

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "JobStatus" ADD VALUE 'PAUSED';
ALTER TYPE "JobStatus" ADD VALUE 'ARCHIVED';

-- DropForeignKey
ALTER TABLE "Application" DROP CONSTRAINT "Application_jobId_fkey";

-- AlterTable
ALTER TABLE "ActivityLog" ADD COLUMN     "eventType" "AuditEventType",
ADD COLUMN     "institutionalRecordId" TEXT,
ADD COLUMN     "subjectUserId" TEXT,
ADD COLUMN     "verificationResult" TEXT;

-- AlterTable
ALTER TABLE "Application" ADD COLUMN     "cvDocumentId" TEXT,
ADD COLUMN     "idempotencyId" TEXT,
ADD COLUMN     "jobVersionId" TEXT,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "withdrawnAt" TIMESTAMP(3);

-- Legacy: el texto libre pasa a catalogo cerrado (se reconvierte mas abajo).
ALTER TABLE "Job" RENAME COLUMN "opportunityType" TO "opportunityType_legacy";

-- AlterTable
ALTER TABLE "Job" ADD COLUMN     "applicationDeadline" TIMESTAMP(3),
ADD COLUMN     "archivedAt" TIMESTAMP(3),
ADD COLUMN     "benefitsConditions" TEXT,
ADD COLUMN     "contactDetails" TEXT,
ADD COLUMN     "currentVersionId" TEXT,
ADD COLUMN     "publishedAt" TIMESTAMP(3),
ADD COLUMN     "schedule" TEXT,
ALTER COLUMN "requirements" SET DEFAULT '',
ADD COLUMN     "opportunityType" "OpportunityType" NOT NULL DEFAULT 'INTERNSHIP';

-- AlterTable
ALTER TABLE "Notification" ADD COLUMN     "channel" TEXT NOT NULL DEFAULT 'IN_APP',
ADD COLUMN     "deliveryStatus" TEXT NOT NULL DEFAULT 'SENT',
ADD COLUMN     "eventKey" TEXT,
ADD COLUMN     "sentAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "PasswordResetToken" ADD COLUMN     "attempts" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "StudentProfile" ADD COLUMN     "currentCvDocumentId" TEXT,
ADD COLUMN     "institutionalRecordId" TEXT,
ALTER COLUMN "gender" DROP NOT NULL,
ALTER COLUMN "graduationYear" DROP NOT NULL;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "approvalStatus" "ApprovalStatus" NOT NULL DEFAULT 'APPROVED',
ADD COLUMN     "verifiedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "InstitutionalRecord" (
    "id" TEXT NOT NULL,
    "cif" VARCHAR(8) NOT NULL,
    "academicStatus" "AcademicStatus" NOT NULL,
    "institutionalEmail" TEXT,
    "fullName" TEXT,
    "major" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sourceBatch" TEXT NOT NULL,
    "importedByUserId" TEXT,
    "importedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InstitutionalRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CvDocument" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "sha256" VARCHAR(64) NOT NULL,
    "originalName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL DEFAULT 'application/pdf',
    "byteSize" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CvDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobVersion" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "requirements" TEXT NOT NULL DEFAULT '',
    "sector" TEXT,
    "opportunityType" "OpportunityType" NOT NULL,
    "targetCareers" TEXT[],
    "location" TEXT,
    "modality" "JobModality" NOT NULL,
    "offersSalary" BOOLEAN NOT NULL DEFAULT false,
    "salaryMin" INTEGER,
    "salaryMax" INTEGER,
    "salaryRange" TEXT,
    "slotsAvailable" INTEGER NOT NULL,
    "applicationLimit" INTEGER NOT NULL,
    "schedule" TEXT NOT NULL,
    "contactDetails" TEXT NOT NULL,
    "benefitsConditions" TEXT NOT NULL,
    "applicationDeadline" TIMESTAMP(3),
    "approvedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JobVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApplicationEvent" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "eventType" "AuditEventType" NOT NULL,
    "actorUserId" TEXT,
    "fromStatus" "ApplicationStatus",
    "toStatus" "ApplicationStatus",
    "previousCvDocumentId" TEXT,
    "newCvDocumentId" TEXT,
    "jobVersionId" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApplicationEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobEvent" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "eventType" "AuditEventType" NOT NULL,
    "actorUserId" TEXT,
    "fromStatus" "JobStatus",
    "toStatus" "JobStatus",
    "previousJobVersionId" TEXT,
    "newJobVersionId" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JobEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApprovalDecision" (
    "id" TEXT NOT NULL,
    "decision" "ApprovalStatus" NOT NULL,
    "reason" TEXT,
    "decidedByUserId" TEXT NOT NULL,
    "decidedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "companyProfileId" TEXT,
    "jobId" TEXT,
    "alumniUserId" TEXT,
    "reviewRequestEventId" TEXT,

    CONSTRAINT "ApprovalDecision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SystemSetting" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updatedByUserId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SystemSetting_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "InstitutionalRecord_cif_key" ON "InstitutionalRecord"("cif");

-- CreateIndex
CREATE UNIQUE INDEX "CvDocument_storageKey_key" ON "CvDocument"("storageKey");

-- CreateIndex
CREATE INDEX "CvDocument_userId_createdAt_idx" ON "CvDocument"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "JobVersion_jobId_versionNumber_key" ON "JobVersion"("jobId", "versionNumber");

-- CreateIndex
CREATE UNIQUE INDEX "JobVersion_id_jobId_key" ON "JobVersion"("id", "jobId");

-- CreateIndex
CREATE INDEX "ApplicationEvent_applicationId_createdAt_idx" ON "ApplicationEvent"("applicationId", "createdAt");

-- CreateIndex
CREATE INDEX "JobEvent_jobId_createdAt_idx" ON "JobEvent"("jobId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "JobEvent_id_jobId_key" ON "JobEvent"("id", "jobId");

-- CreateIndex
CREATE INDEX "ApprovalDecision_jobId_idx" ON "ApprovalDecision"("jobId");

-- CreateIndex
CREATE INDEX "ApprovalDecision_companyProfileId_idx" ON "ApprovalDecision"("companyProfileId");

-- CreateIndex
CREATE INDEX "ApprovalDecision_alumniUserId_idx" ON "ApprovalDecision"("alumniUserId");

-- CreateIndex
CREATE INDEX "ActivityLog_createdAt_idx" ON "ActivityLog"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Application_idempotencyId_key" ON "Application"("idempotencyId");

-- CreateIndex
CREATE INDEX "Application_jobId_status_idx" ON "Application"("jobId", "status");

-- CreateIndex
CREATE INDEX "Job_status_createdAt_idx" ON "Job"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Job_companyProfileId_status_idx" ON "Job"("companyProfileId", "status");

-- CreateIndex
CREATE INDEX "Notification_userId_createdAt_idx" ON "Notification"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Notification_eventKey_userId_channel_key" ON "Notification"("eventKey", "userId", "channel");

-- AddForeignKey
ALTER TABLE "StudentProfile" ADD CONSTRAINT "StudentProfile_institutionalRecordId_fkey" FOREIGN KEY ("institutionalRecordId") REFERENCES "InstitutionalRecord"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentProfile" ADD CONSTRAINT "StudentProfile_currentCvDocumentId_fkey" FOREIGN KEY ("currentCvDocumentId") REFERENCES "CvDocument"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CvDocument" ADD CONSTRAINT "CvDocument_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Job" ADD CONSTRAINT "Job_currentVersionId_fkey" FOREIGN KEY ("currentVersionId") REFERENCES "JobVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobVersion" ADD CONSTRAINT "JobVersion_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_cvDocumentId_fkey" FOREIGN KEY ("cvDocumentId") REFERENCES "CvDocument"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_jobVersionId_fkey" FOREIGN KEY ("jobVersionId") REFERENCES "JobVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApplicationEvent" ADD CONSTRAINT "ApplicationEvent_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobEvent" ADD CONSTRAINT "JobEvent_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovalDecision" ADD CONSTRAINT "ApprovalDecision_companyProfileId_fkey" FOREIGN KEY ("companyProfileId") REFERENCES "CompanyProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovalDecision" ADD CONSTRAINT "ApprovalDecision_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovalDecision" ADD CONSTRAINT "ApprovalDecision_alumniUserId_fkey" FOREIGN KEY ("alumniUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovalDecision" ADD CONSTRAINT "ApprovalDecision_reviewRequestEventId_fkey" FOREIGN KEY ("reviewRequestEventId") REFERENCES "JobEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;




-- Ã¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢Â
-- PARTE 2 (manual) Ã¢â‚¬â€ ConversiÃƒÂ³n de datos legacy, restricciones CHECK y FKs
-- compuestas del Anexo D. Prisma no modela CHECK ni FKs compuestas con
-- columnas parcialmente nulas, por eso viven aquÃƒÂ­.
-- Ã¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢ÂÃ¢â€¢Â

-- Ã¢â€â‚¬Ã¢â€â‚¬ 1. CatÃƒÂ¡logo de tipo de oportunidad Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬
UPDATE "Job" SET "opportunityType" = CASE
  WHEN "opportunityType_legacy" ILIKE '%vacante%'
    OR "opportunityType_legacy" ILIKE '%laboral%'
    OR "opportunityType_legacy" ILIKE '%empleo%' THEN 'VACANCY'::"OpportunityType"
  ELSE 'INTERNSHIP'::"OpportunityType"
END;
ALTER TABLE "Job" DROP COLUMN "opportunityType_legacy";

-- Ã¢â€â‚¬Ã¢â€â‚¬ 2. Identidad: los participantes existentes quedan verificados Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬
-- (cuentas previas al padrÃƒÂ³n institucional; se conservan sin bloquear la demo)
UPDATE "User" SET "verifiedAt" = "createdAt"
 WHERE "role" IN ('STUDENT', 'ALUMNI') AND "verifiedAt" IS NULL;

-- Ã¢â€â‚¬Ã¢â€â‚¬ 3. Oportunidades: campos P2 y versiÃƒÂ³n 1 inmutable Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬
UPDATE "Job" SET
  "schedule"           = COALESCE(NULLIF(btrim("schedule"), ''), 'No especificado'),
  "contactDetails"     = COALESCE(NULLIF(btrim("contactDetails"), ''), 'No especificado'),
  "benefitsConditions" = COALESCE(NULLIF(btrim("benefitsConditions"), ''), 'No especificado')
 WHERE "status" IN ('OPEN', 'CLOSED');

INSERT INTO "JobVersion" (
  "id", "jobId", "versionNumber", "title", "description", "requirements", "sector",
  "opportunityType", "targetCareers", "location", "modality", "offersSalary",
  "salaryMin", "salaryMax", "salaryRange", "slotsAvailable", "applicationLimit",
  "schedule", "contactDetails", "benefitsConditions", "applicationDeadline", "createdAt"
)
SELECT
  gen_random_uuid()::text, j."id", 1, j."title", j."description", j."requirements", j."sector",
  j."opportunityType", j."targetCareers",
  CASE WHEN j."modality" = 'REMOTE' THEN j."location"
       ELSE COALESCE(NULLIF(btrim(j."location"), ''), NULLIF(btrim(cp."location"), ''), 'No especificada') END,
  j."modality", j."offersSalary", j."salaryMin", j."salaryMax", j."salaryRange",
  j."slotsAvailable", GREATEST(j."applicationLimit", j."slotsAvailable"),
  j."schedule", j."contactDetails", j."benefitsConditions", j."applicationDeadline", j."createdAt"
FROM "Job" j
JOIN "CompanyProfile" cp ON cp."id" = j."companyProfileId"
WHERE j."status" IN ('OPEN', 'CLOSED');

UPDATE "Job" j SET "currentVersionId" = v."id", "publishedAt" = j."createdAt"
  FROM "JobVersion" v WHERE v."jobId" = j."id" AND v."versionNumber" = 1;

INSERT INTO "JobEvent" ("id", "jobId", "eventType", "toStatus", "newJobVersionId", "metadata")
SELECT gen_random_uuid()::text, v."jobId", 'EV_JOB_04', j."status", v."id",
       jsonb_build_object('legacyBackfill', true)
FROM "JobVersion" v JOIN "Job" j ON j."id" = v."jobId";

UPDATE "Application" a SET "jobVersionId" = j."currentVersionId"
  FROM "Job" j WHERE j."id" = a."jobId" AND a."jobVersionId" IS NULL;

-- Ã¢â€â‚¬Ã¢â€â‚¬ 4. CV inmutable: se inventarÃƒÂ­an las referencias existentes Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬
-- sha256 / byteSize reales los completa `scripts/backfill-cv-hashes.js`
-- leyendo cada archivo; hasta entonces quedan marcados con ceros.
INSERT INTO "CvDocument" ("id", "userId", "storageKey", "sha256", "originalName", "byteSize")
SELECT gen_random_uuid()::text, src."userId", src."ref", repeat('0', 64),
       regexp_replace(src."ref", '^local_cv:', ''), 0
FROM (
  SELECT sp."userId", sp."cvUrl" AS "ref" FROM "StudentProfile" sp WHERE sp."cvUrl" IS NOT NULL
  UNION
  SELECT a."userId", a."appliedCvUrl" FROM "Application" a WHERE a."appliedCvUrl" IS NOT NULL
) src
ON CONFLICT ("storageKey") DO NOTHING;

UPDATE "StudentProfile" sp SET "currentCvDocumentId" = d."id"
  FROM "CvDocument" d WHERE d."storageKey" = sp."cvUrl";
UPDATE "Application" a SET "cvDocumentId" = d."id"
  FROM "CvDocument" d WHERE d."storageKey" = a."appliedCvUrl";

-- Ã¢â€â‚¬Ã¢â€â‚¬ 5. Historial de postulaciones existentes Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬
INSERT INTO "ApplicationEvent" ("id", "applicationId", "eventType", "toStatus", "jobVersionId", "metadata", "createdAt")
SELECT gen_random_uuid()::text, a."id", 'EV_APP_01', 'PENDING', a."jobVersionId",
       jsonb_build_object('legacyBackfill', true), a."appliedAt"
FROM "Application" a;

-- Ã¢â€â‚¬Ã¢â€â‚¬ 6. Restricciones CHECK (Anexo D) Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬
ALTER TABLE "InstitutionalRecord"
  ADD CONSTRAINT "chk_institutional_cif_8_digits" CHECK ("cif" ~ '^[0-9]{8}$');

ALTER TABLE "Job"
  ADD CONSTRAINT "chk_job_capacity"
  CHECK ("slotsAvailable" > 0 AND "applicationLimit" >= "slotsAvailable");

ALTER TABLE "JobVersion"
  ADD CONSTRAINT "chk_jobversion_capacity"
  CHECK ("slotsAvailable" > 0 AND "applicationLimit" >= "slotsAvailable"),
  ADD CONSTRAINT "chk_jobversion_location"
  CHECK ("modality" = 'REMOTE' OR ("location" IS NOT NULL AND btrim("location") <> '')),
  ADD CONSTRAINT "chk_jobversion_number" CHECK ("versionNumber" >= 1);

ALTER TABLE "ApprovalDecision"
  ADD CONSTRAINT "chk_decision_single_target"
  CHECK (num_nonnulls("companyProfileId", "jobId", "alumniUserId") = 1),
  ADD CONSTRAINT "chk_decision_final"
  CHECK ("decision" IN ('APPROVED', 'REJECTED'));

ALTER TABLE "CvDocument"
  ADD CONSTRAINT "chk_cv_size" CHECK ("byteSize" >= 0 AND "byteSize" <= 5242880),
  ADD CONSTRAINT "chk_cv_sha256_hex" CHECK ("sha256" ~ '^[0-9a-f]{64}$');

-- Un participante no puede quedar retirado sin fecha de retiro (y viceversa).
ALTER TABLE "Application"
  ADD CONSTRAINT "chk_application_withdrawn"
  CHECK (("status" = 'WITHDRAWN') = ("withdrawnAt" IS NOT NULL));

-- Ã¢â€â‚¬Ã¢â€â‚¬ 7. FKs compuestas: una versiÃƒÂ³n referenciada debe pertenecer a SU oferta Ã¢â€â‚¬Ã¢â€â‚¬
ALTER TABLE "Job"
  ADD CONSTRAINT "fk_job_current_version_same_job"
  FOREIGN KEY ("currentVersionId", "id") REFERENCES "JobVersion" ("id", "jobId");

ALTER TABLE "Application"
  ADD CONSTRAINT "fk_application_version_same_job"
  FOREIGN KEY ("jobVersionId", "jobId") REFERENCES "JobVersion" ("id", "jobId");

ALTER TABLE "JobEvent"
  ADD CONSTRAINT "fk_jobevent_prev_version_same_job"
  FOREIGN KEY ("previousJobVersionId", "jobId") REFERENCES "JobVersion" ("id", "jobId"),
  ADD CONSTRAINT "fk_jobevent_new_version_same_job"
  FOREIGN KEY ("newJobVersionId", "jobId") REFERENCES "JobVersion" ("id", "jobId");

ALTER TABLE "ApprovalDecision"
  ADD CONSTRAINT "fk_decision_review_request_same_job"
  FOREIGN KEY ("reviewRequestEventId", "jobId") REFERENCES "JobEvent" ("id", "jobId");
