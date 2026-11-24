CREATE TYPE "CompanyIdentityChangeStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

CREATE TABLE "CompanyIdentityChange" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "companyProfileId" TEXT NOT NULL REFERENCES "CompanyProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "requestedById" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "resolvedById" TEXT REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "requestKey" VARCHAR(32) NOT NULL,
  "referenceRevision" INTEGER NOT NULL CHECK ("referenceRevision" >= 0),
  "previous" JSONB NOT NULL CHECK (jsonb_typeof("previous") = 'object'),
  "proposed" JSONB NOT NULL CHECK (jsonb_typeof("proposed") = 'object'),
  "reason" VARCHAR(1000) NOT NULL CHECK (char_length(btrim("reason")) >= 3),
  "resolutionReason" VARCHAR(1000),
  "status" "CompanyIdentityChangeStatus" NOT NULL DEFAULT 'PENDING',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resolvedAt" TIMESTAMP(3),
  CONSTRAINT "CompanyIdentityChange_resolution_check" CHECK (
    ("status" = 'PENDING' AND "resolvedAt" IS NULL AND "resolvedById" IS NULL AND "resolutionReason" IS NULL)
    OR ("status" = 'CANCELLED' AND "resolvedAt" IS NOT NULL AND "resolvedById" IS NOT NULL AND "resolvedById" = "requestedById" AND "resolutionReason" IS NULL)
    OR ("status" IN ('APPROVED', 'REJECTED') AND "resolvedAt" IS NOT NULL
        AND "resolvedById" IS NOT NULL AND "resolvedById" <> "requestedById"
        AND "resolutionReason" IS NOT NULL AND char_length(btrim("resolutionReason")) >= 3)
  )
);

CREATE UNIQUE INDEX "CompanyIdentityChange_companyProfileId_requestKey_key"
  ON "CompanyIdentityChange"("companyProfileId", "requestKey");
CREATE UNIQUE INDEX "CompanyIdentityChange_one_pending"
  ON "CompanyIdentityChange"("companyProfileId") WHERE "status" = 'PENDING';
CREATE INDEX "CompanyIdentityChange_companyProfileId_createdAt_id_idx"
  ON "CompanyIdentityChange"("companyProfileId", "createdAt", "id");
CREATE INDEX "CompanyIdentityChange_status_createdAt_id_idx"
  ON "CompanyIdentityChange"("status", "createdAt", "id");
