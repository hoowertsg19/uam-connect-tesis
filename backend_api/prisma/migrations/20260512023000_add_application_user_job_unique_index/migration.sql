-- Add unique constraint on Application(userId, jobId)
-- Uses IF NOT EXISTS so it is safe to apply on DBs that already have the index.
CREATE UNIQUE INDEX IF NOT EXISTS "Application_userId_jobId_key"
ON "Application"("userId", "jobId");
