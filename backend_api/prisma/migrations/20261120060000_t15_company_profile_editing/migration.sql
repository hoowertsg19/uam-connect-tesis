ALTER TABLE "CompanyProfile"
    ADD COLUMN "website" VARCHAR(2048),
    ADD COLUMN "profileRevision" INTEGER NOT NULL DEFAULT 0;
