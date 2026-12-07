-- Spaces: groups gain a kind, shared accounts and per-member roles.

ALTER TABLE "TransactionGroup" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'other';

ALTER TABLE "TransactionGroupMember" ALTER COLUMN "role" SET DEFAULT 'editor';
-- Existing members could already tag their movements into the group: keep that as editor.
UPDATE "TransactionGroupMember" SET "role" = 'editor' WHERE "role" = 'member';
-- Every group creator is its owner, also for groups created before members were stored.
INSERT INTO "TransactionGroupMember" ("groupId", "userId", "role", "createdAt")
SELECT g."id", g."userId", 'owner', g."createdAt"
FROM "TransactionGroup" g
ON CONFLICT ("groupId", "userId") DO UPDATE SET "role" = 'owner';

ALTER TABLE "TransactionGroupInvite" ADD COLUMN "role" TEXT NOT NULL DEFAULT 'editor';

ALTER TABLE "Account" ADD COLUMN "groupId" TEXT;
CREATE INDEX "Account_groupId_idx" ON "Account"("groupId");
ALTER TABLE "Account" ADD CONSTRAINT "Account_groupId_fkey"
  FOREIGN KEY ("groupId") REFERENCES "TransactionGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;
