ALTER TABLE "StudentProfile" ADD COLUMN "registrationReviewedAt" TIMESTAMP(3);

UPDATE "StudentProfile" AS p
SET "registrationReviewedAt" = reviewed."reviewedAt"
FROM (
  SELECT "subjectUserId", MAX("createdAt") AS "reviewedAt"
  FROM "ActivityLog"
  WHERE "actionType" = 'Datos de registro revisados por su titular'
    AND "entityName" = 'StudentProfile'
    AND "subjectUserId" = "userId"
  GROUP BY "subjectUserId"
) AS reviewed
WHERE p."userId" = reviewed."subjectUserId";
