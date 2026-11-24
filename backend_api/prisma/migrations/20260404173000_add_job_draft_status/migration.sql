-- Add DRAFT status for company vacancy drafts
ALTER TYPE "JobStatus" ADD VALUE IF NOT EXISTS 'DRAFT';
