CREATE TABLE "AuthSession" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "role" "Role" NOT NULL,
  "authVersion" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "absoluteExpiresAt" TIMESTAMP(3) NOT NULL,
  "idleExpiresAt" TIMESTAMP(3) NOT NULL,
  "revokedAt" TIMESTAMP(3),
  CONSTRAINT "AuthSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CHECK ("createdAt" <= "idleExpiresAt" AND "idleExpiresAt" <= "absoluteExpiresAt")
);

CREATE INDEX "AuthSession_userId_idx" ON "AuthSession"("userId");
CREATE INDEX "AuthSession_absoluteExpiresAt_idx" ON "AuthSession"("absoluteExpiresAt");

CREATE TABLE "AuthRefreshToken" (
  "tokenHash" VARCHAR(64) NOT NULL PRIMARY KEY CHECK ("tokenHash" ~ '^[0-9a-f]{64}$'),
  "sessionId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "consumedAt" TIMESTAMP(3),
  CONSTRAINT "AuthRefreshToken_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "AuthSession"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "AuthRefreshToken_sessionId_idx" ON "AuthRefreshToken"("sessionId");
CREATE UNIQUE INDEX "AuthRefreshToken_active_session_key" ON "AuthRefreshToken"("sessionId")
  WHERE "consumedAt" IS NULL;

REVOKE ALL ON "AuthSession", "AuthRefreshToken" FROM PUBLIC;
DO $$
DECLARE
  db_role TEXT;
BEGIN
  FOREACH db_role IN ARRAY ARRAY['anon', 'authenticated', 'web01_worker'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = db_role) THEN
      EXECUTE format('REVOKE ALL ON "AuthSession", "AuthRefreshToken" FROM %I', db_role);
    END IF;
  END LOOP;
  FOREACH db_role IN ARRAY ARRAY['uam_runtime', 'web01_runtime'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = db_role) THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON "AuthSession", "AuthRefreshToken" TO %I', db_role);
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'web01_backup') THEN
    GRANT SELECT ON "AuthSession", "AuthRefreshToken" TO web01_backup;
  END IF;
END $$;
