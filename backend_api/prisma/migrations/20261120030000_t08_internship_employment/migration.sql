BEGIN;

CREATE TYPE "InternshipEmploymentStatus" AS ENUM ('HIRED', 'NOT_HIRED');

CREATE UNIQUE INDEX "InternshipPlacement_applicationId_status_key"
  ON "InternshipPlacement" ("applicationId", "status");

CREATE TABLE "InternshipEmploymentRevision" (
  "applicationId" TEXT NOT NULL,
  "revision" INTEGER NOT NULL,
  "placementStatus" "InternshipStatus" NOT NULL DEFAULT 'COMPLETED',
  "companyProfileId" TEXT NOT NULL,
  "actorUserId" TEXT NOT NULL,
  "actorRole" "Role" NOT NULL,
  "status" "InternshipEmploymentStatus" NOT NULL,
  "hiredOn" DATE,
  "position" VARCHAR(160),
  "reason" VARCHAR(1000),
  "decidedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "InternshipEmploymentRevision_pkey" PRIMARY KEY ("applicationId", "revision"),
  CONSTRAINT "InternshipEmploymentRevision_placement_fkey" FOREIGN KEY ("applicationId", "placementStatus")
    REFERENCES "InternshipPlacement" ("applicationId", "status") ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "InternshipEmploymentRevision_companyProfileId_fkey" FOREIGN KEY ("companyProfileId")
    REFERENCES "CompanyProfile" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "InternshipEmploymentRevision_actorUserId_fkey" FOREIGN KEY ("actorUserId")
    REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "InternshipEmploymentRevision_shape_check" CHECK (
    "placementStatus" = 'COMPLETED'
    AND (("status" = 'HIRED' AND "hiredOn" IS NOT NULL AND ("position" IS NULL OR length(btrim("position")) > 0))
      OR ("status" = 'NOT_HIRED' AND "hiredOn" IS NULL AND "position" IS NULL))
    AND (("revision" = 1 AND "reason" IS NULL AND "actorRole" = 'COMPANY')
      OR ("revision" > 1 AND "reason" IS NOT NULL AND length(btrim("reason")) >= 3 AND "actorRole" = 'ADMIN'))
  )
);

CREATE INDEX "InternshipEmploymentRevision_companyProfileId_idx"
  ON "InternshipEmploymentRevision" ("companyProfileId");
CREATE INDEX "InternshipEmploymentRevision_actorUserId_idx"
  ON "InternshipEmploymentRevision" ("actorUserId");

COMMIT;
