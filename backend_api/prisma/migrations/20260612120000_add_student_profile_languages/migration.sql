ALTER TABLE "StudentProfile"
ADD COLUMN IF NOT EXISTS "languages" JSONB NOT NULL DEFAULT '[]'::jsonb;
