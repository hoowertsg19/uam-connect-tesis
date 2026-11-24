-- AlterTable
ALTER TABLE "User" ADD COLUMN     "authVersion" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "emailVerifiedAt" TIMESTAMP(3),
ADD COLUMN     "institutionalExceptionApproved" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "privacyConsentAt" TIMESTAMP(3),
ADD COLUMN     "privacyConsentVersion" TEXT;

-- AlterTable
ALTER TABLE "Notification" ADD COLUMN     "attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "lastError" TEXT,
ADD COLUMN     "lockedUntil" TIMESTAMP(3),
ADD COLUMN     "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "PasswordResetToken" ADD COLUMN     "consumedAt" TIMESTAMP(3),
ADD COLUMN     "sendCount" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "windowStartedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "Application" ADD COLUMN     "requestHash" TEXT;

-- CreateTable
CREATE TABLE "InstitutionalRosterVersion" (
    "id" TEXT NOT NULL,
    "sha256" VARCHAR(64) NOT NULL,
    "storageKey" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "recordCount" INTEGER NOT NULL,
    "activeStudents" INTEGER NOT NULL,
    "activeAlumni" INTEGER NOT NULL,
    "activatedByUserId" TEXT NOT NULL,
    "activatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InstitutionalRosterVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailVerificationChallenge" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "consumedAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sendCount" INTEGER NOT NULL DEFAULT 1,
    "windowStartedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sourceVersionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailVerificationChallenge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApplicationAttempt" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "jobVersionId" TEXT NOT NULL,
    "requestHash" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'PENDING',
    "applicationId" TEXT,
    "errorCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ApplicationAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FileUploadIntent" (
    "id" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "applicationAttemptId" TEXT,
    "state" TEXT NOT NULL DEFAULT 'PENDING',
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FileUploadIntent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "InstitutionalRosterVersion_sha256_key" ON "InstitutionalRosterVersion"("sha256");

-- CreateIndex
CREATE UNIQUE INDEX "InstitutionalRosterVersion_storageKey_key" ON "InstitutionalRosterVersion"("storageKey");

-- CreateIndex
CREATE UNIQUE INDEX "EmailVerificationChallenge_userId_key" ON "EmailVerificationChallenge"("userId");

-- CreateIndex
CREATE INDEX "ApplicationAttempt_userId_createdAt_idx" ON "ApplicationAttempt"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "FileUploadIntent_storageKey_key" ON "FileUploadIntent"("storageKey");

-- CreateIndex
CREATE INDEX "FileUploadIntent_state_createdAt_idx" ON "FileUploadIntent"("state", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ApprovalDecision_reviewRequestEventId_key" ON "ApprovalDecision"("reviewRequestEventId");

-- Las verificaciones previas sin prueba de titularidad requieren OTP. No se simula consentimiento legado.
UPDATE "User" SET "verifiedAt"=NULL, "authVersion"="authVersion"+1,
 "approvalStatus"=CASE WHEN role='STUDENT' THEN 'PENDING'::"ApprovalStatus" ELSE "approvalStatus" END
 WHERE role IN ('STUDENT','ALUMNI') AND "emailVerifiedAt" IS NULL;
ALTER TABLE "InstitutionalRosterVersion" ADD CONSTRAINT "roster_actor_fk" FOREIGN KEY ("activatedByUserId") REFERENCES "User"(id), ADD CONSTRAINT "roster_counts_valid" CHECK ("recordCount">0 AND "activeStudents">=0 AND "activeAlumni">=0 AND "recordCount">="activeStudents"+"activeAlumni");
ALTER TABLE "EmailVerificationChallenge" ADD CONSTRAINT "verification_user_fk" FOREIGN KEY ("userId") REFERENCES "User"(id) ON DELETE CASCADE, ADD CONSTRAINT "verification_source_fk" FOREIGN KEY ("sourceVersionId") REFERENCES "InstitutionalRosterVersion"(id), ADD CONSTRAINT "verification_attempts_valid" CHECK (attempts BETWEEN 0 AND 5);
ALTER TABLE "ApplicationAttempt" ADD CONSTRAINT "attempt_user_fk" FOREIGN KEY ("userId") REFERENCES "User"(id), ADD CONSTRAINT "attempt_job_fk" FOREIGN KEY ("jobId") REFERENCES "Job"(id), ADD CONSTRAINT "attempt_version_same_job_fk" FOREIGN KEY ("jobVersionId","jobId") REFERENCES "JobVersion"(id,"jobId"), ADD CONSTRAINT "attempt_application_fk" FOREIGN KEY ("applicationId") REFERENCES "Application"(id), ADD CONSTRAINT "attempt_state_valid" CHECK (state IN ('PENDING','SUCCEEDED','FAILED','UNKNOWN'));
ALTER TABLE "FileUploadIntent" ADD CONSTRAINT "upload_user_fk" FOREIGN KEY ("userId") REFERENCES "User"(id), ADD CONSTRAINT "upload_state_valid" CHECK (state IN ('PENDING','STORED','COMMITTED','CLEANUP_PENDING','CLEANED','UNKNOWN'));
ALTER TABLE "Notification" ADD CONSTRAINT "notification_attempts_valid" CHECK (attempts BETWEEN 0 AND 5);
