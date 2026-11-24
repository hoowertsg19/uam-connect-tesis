CREATE TYPE "ParticipantScheduleBlockKind" AS ENUM ('CLASS', 'WORK');

CREATE TABLE "ParticipantWeeklySchedule" (
    "userId" TEXT NOT NULL PRIMARY KEY,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "availabilityDeclared" BOOLEAN NOT NULL DEFAULT false,
    "shareAvailability" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "ParticipantWeeklySchedule_userId_fkey" FOREIGN KEY ("userId") REFERENCES "StudentProfile"("userId") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ParticipantWeeklySchedule_declaration_check" CHECK ("revision" >= 0 AND (NOT "shareAvailability" OR "availabilityDeclared"))
);

CREATE TABLE "ParticipantScheduleBlock" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "kind" "ParticipantScheduleBlockKind" NOT NULL,
    "day" INTEGER NOT NULL,
    "startMinute" INTEGER NOT NULL,
    "endMinute" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "title" VARCHAR(120),
    "period" VARCHAR(80),
    "institutionalRecordId" TEXT,
    "programCode" VARCHAR(80),
    CONSTRAINT "ParticipantScheduleBlock_userId_fkey" FOREIGN KEY ("userId") REFERENCES "ParticipantWeeklySchedule"("userId") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ParticipantScheduleBlock_enrollment_fkey" FOREIGN KEY ("institutionalRecordId","programCode") REFERENCES "AcademicEnrollment"("institutionalRecordId","programCode") MATCH FULL ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ParticipantScheduleBlock_time_check" CHECK ("day" BETWEEN 1 AND 7 AND "startMinute" >= 0 AND "endMinute" <= 1439 AND "startMinute" < "endMinute"),
    CONSTRAINT "ParticipantScheduleBlock_kind_check" CHECK (
      ("kind" = 'CLASS' AND ("period" IS NULL OR "programCode" IS NOT NULL))
      OR ("kind" = 'WORK' AND "active" AND "title" IS NULL AND "period" IS NULL AND "programCode" IS NULL AND "institutionalRecordId" IS NULL)
    )
);
CREATE INDEX "ParticipantScheduleBlock_week_idx" ON "ParticipantScheduleBlock"("userId", "kind", "day", "startMinute");

CREATE TABLE "AcademicScheduleDocument" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL DEFAULT 'application/pdf',
    "byteSize" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AcademicScheduleDocument_userId_fkey" FOREIGN KEY ("userId") REFERENCES "ParticipantWeeklySchedule"("userId") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AcademicScheduleDocument_file_check" CHECK ("mimeType" = 'application/pdf' AND "byteSize" BETWEEN 1 AND 5242880)
);
CREATE UNIQUE INDEX "AcademicScheduleDocument_userId_key" ON "AcademicScheduleDocument"("userId");
CREATE UNIQUE INDEX "AcademicScheduleDocument_storageKey_key" ON "AcademicScheduleDocument"("storageKey");
