BEGIN;

CREATE TYPE "EnrollmentAcademicStatus" AS ENUM ('ACTIVE', 'ALUMNI', 'GRADUATED', 'INACTIVE');

CREATE TABLE "AcademicProgram" (
    "code" VARCHAR(80) NOT NULL,
    CONSTRAINT "AcademicProgram_pkey" PRIMARY KEY ("code")
);

CREATE TABLE "AcademicEnrollment" (
    "institutionalRecordId" TEXT NOT NULL,
    "programCode" VARCHAR(80) NOT NULL,
    CONSTRAINT "AcademicEnrollment_pkey" PRIMARY KEY ("institutionalRecordId", "programCode")
);

CREATE TABLE "AcademicEnrollmentObservation" (
    "institutionalRecordId" TEXT NOT NULL,
    "programCode" VARCHAR(80) NOT NULL,
    "rosterVersionId" TEXT NOT NULL,
    "programName" VARCHAR(200) NOT NULL,
    "academicStatus" "EnrollmentAcademicStatus" NOT NULL,
    "sourceRow" INTEGER NOT NULL,
    CONSTRAINT "AcademicEnrollmentObservation_pkey" PRIMARY KEY ("institutionalRecordId", "programCode", "rosterVersionId")
);

CREATE INDEX "AcademicEnrollment_programCode_idx" ON "AcademicEnrollment"("programCode");
CREATE INDEX "AcademicEnrollmentObservation_rosterVersionId_idx" ON "AcademicEnrollmentObservation"("rosterVersionId");

ALTER TABLE "AcademicEnrollment" ADD CONSTRAINT "AcademicEnrollment_institutionalRecordId_fkey"
    FOREIGN KEY ("institutionalRecordId") REFERENCES "InstitutionalRecord"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AcademicEnrollment" ADD CONSTRAINT "AcademicEnrollment_programCode_fkey"
    FOREIGN KEY ("programCode") REFERENCES "AcademicProgram"("code") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AcademicEnrollmentObservation" ADD CONSTRAINT "AcademicEnrollmentObservation_enrollment_fkey"
    FOREIGN KEY ("institutionalRecordId", "programCode") REFERENCES "AcademicEnrollment"("institutionalRecordId", "programCode") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AcademicEnrollmentObservation" ADD CONSTRAINT "AcademicEnrollmentObservation_rosterVersionId_fkey"
    FOREIGN KEY ("rosterVersionId") REFERENCES "InstitutionalRosterVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
