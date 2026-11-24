CREATE TABLE "StudentExperienceProject" (
    "id" TEXT NOT NULL,
    "studentProfileId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "organization" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3),
    "isCurrent" BOOLEAN NOT NULL DEFAULT false,
    "description" TEXT NOT NULL,
    "skills" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "projectUrl" TEXT,
    "location" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudentExperienceProject_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "StudentExperienceProject_studentProfileId_idx" ON "StudentExperienceProject"("studentProfileId");
CREATE INDEX "StudentExperienceProject_studentProfileId_sortOrder_idx" ON "StudentExperienceProject"("studentProfileId", "sortOrder");
CREATE INDEX "StudentExperienceProject_studentProfileId_startDate_idx" ON "StudentExperienceProject"("studentProfileId", "startDate");

ALTER TABLE "StudentExperienceProject" ADD CONSTRAINT "StudentExperienceProject_studentProfileId_fkey" FOREIGN KEY ("studentProfileId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
