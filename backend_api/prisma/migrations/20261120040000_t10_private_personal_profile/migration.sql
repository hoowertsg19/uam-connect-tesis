CREATE TABLE "StudentPersonalInformation" (
    "userId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "payload" BYTEA NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudentPersonalInformation_pkey" PRIMARY KEY ("userId"),
    CONSTRAINT "StudentPersonalInformation_revision_check" CHECK ("revision" > 0),
    CONSTRAINT "StudentPersonalInformation_payload_check" CHECK (octet_length("payload") > 29)
);

ALTER TABLE "StudentPersonalInformation" ADD CONSTRAINT "StudentPersonalInformation_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "StudentProfile"("userId") ON DELETE CASCADE ON UPDATE CASCADE;
