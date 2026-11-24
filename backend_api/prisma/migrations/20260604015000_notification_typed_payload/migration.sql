-- AddColumn: notification typed payload support
-- Additive-only migration; existing rows default to GENERIC with no metadata.

ALTER TABLE "Notification"
ADD COLUMN IF NOT EXISTS "type" TEXT NOT NULL DEFAULT 'GENERIC';

ALTER TABLE "Notification"
ADD COLUMN IF NOT EXISTS "metadata" JSONB;
