-- Ejecutar por el propietario de las tablas tras autorizar la base exclusiva de tesis.
-- Presupone Data API desactivada, roles creados y permisos de esquema revisados.
BEGIN;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO web01_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO web01_runtime;
REVOKE ALL ON public."_prisma_migrations" FROM web01_runtime, web01_worker;

GRANT SELECT (id, email, role, "approvalStatus") ON public."User" TO web01_worker;
GRANT SELECT ON public."Notification", public."SystemSetting", public."CompanyProfile",
  public."Job", public."JobEvent", public."Application", public."StudentProfile",
  public."CvDocument", public."AcademicScheduleDocument", public."FileUploadIntent",
  public."ApplicationAttempt" TO web01_worker;
GRANT INSERT, UPDATE ON public."Notification" TO web01_worker;
GRANT UPDATE ON public."FileUploadIntent", public."ApplicationAttempt" TO web01_worker;

GRANT SELECT ON ALL TABLES IN SCHEMA public TO web01_backup;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO web01_backup;

COMMIT;
