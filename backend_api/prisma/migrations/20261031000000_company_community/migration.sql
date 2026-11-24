CREATE TABLE "CompanyFollow" (
  "userId" TEXT NOT NULL,
  "companyProfileId" TEXT NOT NULL,
  "notificationsEnabled" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CompanyFollow_pkey" PRIMARY KEY ("userId", "companyProfileId"),
  CONSTRAINT "CompanyFollow_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CompanyFollow_companyProfileId_fkey" FOREIGN KEY ("companyProfileId") REFERENCES "CompanyProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "CompanyFollow_companyProfileId_notificationsEnabled_idx" ON "CompanyFollow"("companyProfileId", "notificationsEnabled");
CREATE TABLE "CompanyPhoto" (
  "id" TEXT NOT NULL,
  "companyProfileId" TEXT NOT NULL,
  "url" TEXT NOT NULL,
  "publicId" TEXT NOT NULL,
  "caption" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CompanyPhoto_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CompanyPhoto_companyProfileId_fkey" FOREIGN KEY ("companyProfileId") REFERENCES "CompanyProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "CompanyPhoto_publicId_key" ON "CompanyPhoto"("publicId");
CREATE INDEX "CompanyPhoto_companyProfileId_createdAt_idx" ON "CompanyPhoto"("companyProfileId", "createdAt");
