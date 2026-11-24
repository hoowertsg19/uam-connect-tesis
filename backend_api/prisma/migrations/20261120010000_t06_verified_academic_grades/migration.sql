BEGIN;

ALTER TABLE "AcademicEnrollmentObservation"
    ADD COLUMN "gradeValue" DECIMAL(12,4),
    ADD COLUMN "gradeScaleCode" VARCHAR(80),
    ADD COLUMN "gradeAcademicPeriod" VARCHAR(80),
    ADD CONSTRAINT "AcademicEnrollmentObservation_grade_complete"
    CHECK (
      ("gradeValue" IS NULL AND "gradeScaleCode" IS NULL AND "gradeAcademicPeriod" IS NULL)
      OR
      ("gradeValue" IS NOT NULL AND "gradeScaleCode" IS NOT NULL AND "gradeAcademicPeriod" IS NOT NULL
       AND length(btrim("gradeScaleCode")) > 0 AND length(btrim("gradeAcademicPeriod")) > 0)
    );

CREATE TABLE "AcademicGradeConsent" (
    "applicationId" TEXT NOT NULL,
    "companyProfileId" TEXT NOT NULL,
    "institutionalRecordId" TEXT NOT NULL,
    "programCode" VARCHAR(80) NOT NULL,
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    CONSTRAINT "AcademicGradeConsent_pkey" PRIMARY KEY ("applicationId", "institutionalRecordId", "programCode"),
    CONSTRAINT "AcademicGradeConsent_applicationId_fkey"
        FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AcademicGradeConsent_companyProfileId_fkey"
        FOREIGN KEY ("companyProfileId") REFERENCES "CompanyProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AcademicGradeConsent_enrollment_fkey"
        FOREIGN KEY ("institutionalRecordId", "programCode") REFERENCES "AcademicEnrollment"("institutionalRecordId", "programCode")
        ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "AcademicGradeConsent_institutionalRecordId_programCode_idx"
    ON "AcademicGradeConsent"("institutionalRecordId", "programCode");
CREATE INDEX "AcademicGradeConsent_companyProfileId_idx" ON "AcademicGradeConsent"("companyProfileId");

COMMIT;
