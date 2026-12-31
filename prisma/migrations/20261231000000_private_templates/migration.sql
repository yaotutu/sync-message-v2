PRAGMA foreign_keys = OFF;
BEGIN;

DELETE FROM "Rule" WHERE "template_id" IN (SELECT "id" FROM "Template" WHERE "isPublic" OR "username" IS NULL);
UPDATE "cardLinks" SET "template_id" = NULL WHERE "template_id" IN (SELECT "id" FROM "Template" WHERE "isPublic" OR "username" IS NULL);

CREATE TABLE "new_Template" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TEXT NOT NULL,
    "updatedAt" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    CONSTRAINT "Template_username_fkey" FOREIGN KEY ("username") REFERENCES "users" ("username") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Template" ("id", "name", "description", "createdAt", "updatedAt", "username")
SELECT "id", "name", "description", "createdAt", "updatedAt", "username" FROM "Template"
WHERE NOT "isPublic" AND "username" IS NOT NULL;
DROP TABLE "Template";
ALTER TABLE "new_Template" RENAME TO "Template";
CREATE INDEX "Template_username_idx" ON "Template"("username");

ALTER TABLE "users" DROP COLUMN "canManageTemplates";

COMMIT;
PRAGMA foreign_keys = ON;
