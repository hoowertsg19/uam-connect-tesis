ALTER TABLE "Job"
ADD COLUMN "slotsAvailable" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN "applicationLimit" INTEGER NOT NULL DEFAULT 25;

ALTER TABLE "Job"
ADD CONSTRAINT "Job_slotsAvailable_positive" CHECK ("slotsAvailable" >= 1),
ADD CONSTRAINT "Job_applicationLimit_positive" CHECK ("applicationLimit" >= 1),
ADD CONSTRAINT "Job_applicationLimit_covers_slots" CHECK ("applicationLimit" >= "slotsAvailable");
