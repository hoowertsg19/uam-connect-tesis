-- CreateEnum
CREATE TYPE "JobModality" AS ENUM ('ON_SITE', 'HYBRID', 'REMOTE');

-- CreateTable
CREATE TABLE "ActivityLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "actionType" TEXT NOT NULL,
    "entityName" TEXT NOT NULL,
    "details" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ActivityLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "department" TEXT,
    "phone" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "AdminProfile_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "CompanyProfile" ADD COLUMN     "contactName" TEXT NOT NULL DEFAULT '';
ALTER TABLE "CompanyProfile" ADD COLUMN     "nif" TEXT NOT NULL DEFAULT '';
ALTER TABLE "CompanyProfile" ADD COLUMN     "rejectionReason" TEXT;
ALTER TABLE "CompanyProfile" ADD COLUMN     "sector" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "Job" ADD COLUMN     "location" TEXT;
ALTER TABLE "Job" ADD COLUMN     "modality" "JobModality" NOT NULL DEFAULT 'ON_SITE';
ALTER TABLE "Job" ADD COLUMN     "offersSalary" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Job" ADD COLUMN     "opportunityType" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Job" ADD COLUMN     "salaryMax" INTEGER;
ALTER TABLE "Job" ADD COLUMN     "salaryMin" INTEGER;
ALTER TABLE "Job" ADD COLUMN     "salaryRange" TEXT;
ALTER TABLE "Job" ADD COLUMN     "targetCareers" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "StudentProfile" ADD COLUMN     "cif" TEXT NOT NULL DEFAULT '';

-- CreateIndex
CREATE UNIQUE INDEX "AdminProfile_userId_key" ON "AdminProfile"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "StudentProfile_cif_key" ON "StudentProfile"("cif");

-- AddForeignKey
ALTER TABLE "ActivityLog" ADD CONSTRAINT "ActivityLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminProfile" ADD CONSTRAINT "AdminProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
