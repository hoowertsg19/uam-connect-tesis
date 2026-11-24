CREATE TYPE "CompanyOperationStatus" AS ENUM ('ENABLED', 'SUSPENDED');

ALTER TABLE "CompanyProfile"
  ADD COLUMN "operationStatus" "CompanyOperationStatus" NOT NULL DEFAULT 'ENABLED',
  ADD COLUMN "operationRevision" INTEGER NOT NULL DEFAULT 0 CHECK ("operationRevision" >= 0),
  ADD COLUMN "lastSuspendedAt" TIMESTAMP(3);
ALTER TABLE "Job" ADD COLUMN "reactivationReviewRequired" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "CompanyOperationEvent" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "companyProfileId" TEXT NOT NULL REFERENCES "CompanyProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "adminUserId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "requestKey" VARCHAR(32) NOT NULL,
  "revision" INTEGER NOT NULL CHECK ("revision" > 0),
  "fromStatus" "CompanyOperationStatus" NOT NULL,
  "toStatus" "CompanyOperationStatus" NOT NULL,
  "reason" VARCHAR(1000) NOT NULL CHECK (char_length(btrim("reason")) >= 5),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ("fromStatus" <> "toStatus")
);
CREATE UNIQUE INDEX "CompanyOperationEvent_companyProfileId_requestKey_key"
  ON "CompanyOperationEvent"("companyProfileId", "requestKey");
CREATE UNIQUE INDEX "CompanyOperationEvent_companyProfileId_revision_key"
  ON "CompanyOperationEvent"("companyProfileId", "revision");
