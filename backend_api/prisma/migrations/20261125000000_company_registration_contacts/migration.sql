BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE "CompanyProfile"
  ADD COLUMN "recruiterAcademicLevel" TEXT,
  ADD COLUMN "corporatePhone" VARCHAR(20),
  ADD COLUMN "phoneExtension" VARCHAR(10),
  ADD CONSTRAINT "CompanyProfile_recruiterAcademicLevel_check" CHECK (
    "recruiterAcademicLevel" IS NULL OR "recruiterAcademicLevel" IN (
      'SECONDARY', 'HIGHER_TECHNICAL', 'UNIVERSITY_IN_PROGRESS', 'BACHELOR_ENGINEERING',
      'SPECIALIZATION', 'MASTERS', 'DOCTORATE', 'OTHER'
    )
  ),
  ADD CONSTRAINT "CompanyProfile_phoneExtension_check" CHECK (
    "phoneExtension" IS NULL OR ("corporatePhone" IS NOT NULL AND "phoneExtension" ~ '^[0-9]{1,10}$')
  );

COMMIT;
