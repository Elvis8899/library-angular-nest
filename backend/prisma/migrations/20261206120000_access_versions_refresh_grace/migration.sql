-- Expand only: kit-server 0.4.0's sessions. The TokenRevocation table is
-- no longer read or written; a later migration drops it.

-- AlterTable
ALTER TABLE "User" ADD COLUMN "accessVersion" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "RefreshSession" ADD COLUMN "previousJti" TEXT,
ADD COLUMN "rotatedAt" TIMESTAMP(3);

-- An access token a revocation still refuses carries no access version,
-- which counts as 0: moving its user's to 1 keeps it refused. Its user's
-- newer tokens then refresh once (auth.accessChanged), unless the
-- revocation ended their sessions too
UPDATE "User" SET "accessVersion" = 1
WHERE "id" IN (
  SELECT "userId" FROM "TokenRevocation" WHERE "expiresAt" > CURRENT_TIMESTAMP
);
