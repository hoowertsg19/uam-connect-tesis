-- Persist sector per job/draft vacancy
ALTER TABLE "Job"
ADD COLUMN IF NOT EXISTS "sector" TEXT;