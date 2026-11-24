CREATE TABLE "PushInstallation" (
 "id" TEXT PRIMARY KEY, "userId" TEXT NOT NULL, "platform" TEXT NOT NULL, "authVersion" INTEGER NOT NULL DEFAULT 0,
 "token" TEXT NOT NULL, "enabled" BOOLEAN NOT NULL DEFAULT true, "revision" INTEGER NOT NULL DEFAULT 1,
 "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "PushInstallation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PushInstallation_token_key" ON "PushInstallation"("token");
CREATE INDEX "PushInstallation_userId_enabled_idx" ON "PushInstallation"("userId","enabled");
CREATE TABLE "PushDelivery" (
 "id" TEXT PRIMARY KEY, "notificationId" TEXT NOT NULL, "installationId" TEXT NOT NULL, "installationRevision" INTEGER NOT NULL,
 "status" TEXT NOT NULL DEFAULT 'PENDING', "attempts" INTEGER NOT NULL DEFAULT 0, "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "lockedUntil" TIMESTAMP(3), "acceptedAt" TIMESTAMP(3), "lastError" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "PushDelivery_notificationId_fkey" FOREIGN KEY ("notificationId") REFERENCES "Notification"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "PushDelivery_installationId_fkey" FOREIGN KEY ("installationId") REFERENCES "PushInstallation"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PushDelivery_notificationId_installationId_key" ON "PushDelivery"("notificationId","installationId");
CREATE INDEX "PushDelivery_status_nextAttemptAt_idx" ON "PushDelivery"("status","nextAttemptAt");
