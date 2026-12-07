-- Space integrations (e.g. Pepper) and mirrored transactions.
CREATE TABLE "SpaceIntegration" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "baseUrl" TEXT NOT NULL,
    "tokenCipher" TEXT NOT NULL,
    "settings" JSONB NOT NULL DEFAULT '{}',
    "lastSyncAt" TIMESTAMP(3),
    "lastError" TEXT,
    "lastResult" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SpaceIntegration_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SpaceIntegration_groupId_provider_key" ON "SpaceIntegration"("groupId", "provider");

ALTER TABLE "SpaceIntegration" ADD CONSTRAINT "SpaceIntegration_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "TransactionGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SpaceIntegration" ADD CONSTRAINT "SpaceIntegration_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Transaction" ADD COLUMN "integrationId" TEXT;
ALTER TABLE "Transaction" ADD COLUMN "externalId" TEXT;
ALTER TABLE "Transaction" ADD COLUMN "externalDetached" BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX "Transaction_integrationId_externalId_key" ON "Transaction"("integrationId", "externalId");

ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_integrationId_fkey" FOREIGN KEY ("integrationId") REFERENCES "SpaceIntegration"("id") ON DELETE SET NULL ON UPDATE CASCADE;
