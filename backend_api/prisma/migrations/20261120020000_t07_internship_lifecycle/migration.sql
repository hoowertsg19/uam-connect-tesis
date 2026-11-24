BEGIN;

CREATE TYPE "InternshipKind" AS ENUM ('CURRICULAR', 'NON_CURRICULAR');
CREATE TYPE "InternshipStatus" AS ENUM ('ACCEPTED_PENDING_START', 'ACTIVE', 'COMPLETED', 'CANCELLED');

CREATE TABLE "InternshipClassification" (
  "jobVersionId" TEXT PRIMARY KEY REFERENCES "JobVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "kind" "InternshipKind" NOT NULL
);

CREATE UNIQUE INDEX "Application_id_userId_key" ON "Application" ("id", "userId");

CREATE TABLE "InternshipPlacement" (
  "applicationId" TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "institutionalRecordId" TEXT,
  "programCode" VARCHAR(80),
  "kind" "InternshipKind",
  "status" "InternshipStatus",
  "reservedAt" TIMESTAMP(3),
  "startedAt" TIMESTAMP(3),
  "endedAt" TIMESTAMP(3),
  "cancelRequestedAt" TIMESTAMP(3),
  "reconciledAt" TIMESTAMP(3),
  CONSTRAINT "InternshipPlacement_application_fkey" FOREIGN KEY ("applicationId", "userId")
    REFERENCES "Application"("id", "userId") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "InternshipPlacement_enrollment_fkey" FOREIGN KEY ("institutionalRecordId", "programCode")
    REFERENCES "AcademicEnrollment"("institutionalRecordId", "programCode") MATCH FULL ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "InternshipPlacement_state_check" CHECK (
    ("status" IS NULL AND "reservedAt" IS NULL AND "startedAt" IS NULL AND "endedAt" IS NULL AND "cancelRequestedAt" IS NULL
      AND (("reconciledAt" IS NULL AND "institutionalRecordId" IS NOT NULL AND "kind" IS NOT NULL)
        OR ("reconciledAt" IS NOT NULL AND "institutionalRecordId" IS NULL AND "kind" IS NULL)))
    OR
    ("status" IS NOT NULL AND "reconciledAt" IS NULL AND "institutionalRecordId" IS NOT NULL AND "kind" IS NOT NULL
      AND "reservedAt" IS NOT NULL
      AND (("status" = 'ACCEPTED_PENDING_START' AND "startedAt" IS NULL AND "endedAt" IS NULL)
        OR ("status" = 'ACTIVE' AND "startedAt" IS NOT NULL AND "endedAt" IS NULL)
        OR ("status" = 'COMPLETED' AND "startedAt" IS NOT NULL AND "endedAt" IS NOT NULL)
        OR ("status" = 'CANCELLED' AND "endedAt" IS NOT NULL)))
  )
);

CREATE UNIQUE INDEX "InternshipPlacement_one_open_per_user" ON "InternshipPlacement" ("userId")
  WHERE "status" IN ('ACCEPTED_PENDING_START', 'ACTIVE');
CREATE UNIQUE INDEX "InternshipPlacement_one_open_per_identity" ON "InternshipPlacement" ("institutionalRecordId")
  WHERE "status" IN ('ACCEPTED_PENDING_START', 'ACTIVE');
CREATE UNIQUE INDEX "InternshipPlacement_one_curricular_per_enrollment" ON "InternshipPlacement" ("institutionalRecordId", "programCode")
  WHERE "kind" = 'CURRICULAR' AND "status" IN ('ACCEPTED_PENDING_START', 'ACTIVE', 'COMPLETED');
CREATE INDEX "InternshipPlacement_userId_status_idx" ON "InternshipPlacement" ("userId", "status");
CREATE UNIQUE INDEX "InternshipPlacement_applicationId_userId_key" ON "InternshipPlacement" ("applicationId", "userId");
CREATE INDEX "InternshipPlacement_institutionalRecordId_programCode_idx" ON "InternshipPlacement" ("institutionalRecordId", "programCode");

COMMIT;
