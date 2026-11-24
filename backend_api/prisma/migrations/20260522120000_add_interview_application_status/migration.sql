-- Add INTERVIEW value to ApplicationStatus enum
-- IF NOT EXISTS guard prevents failure if already applied
ALTER TYPE "ApplicationStatus" ADD VALUE IF NOT EXISTS 'INTERVIEW';
