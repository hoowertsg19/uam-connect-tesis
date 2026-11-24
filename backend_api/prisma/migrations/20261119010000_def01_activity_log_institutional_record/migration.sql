-- Se protege la referencia nueva sin reescribir la bitácora histórica.
ALTER TABLE "ActivityLog"
  ADD CONSTRAINT "ActivityLog_institutionalRecordId_fkey"
  FOREIGN KEY ("institutionalRecordId") REFERENCES "InstitutionalRecord"("id")
  ON DELETE SET NULL ON UPDATE CASCADE NOT VALID;
