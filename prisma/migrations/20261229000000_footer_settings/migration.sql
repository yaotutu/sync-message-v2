ALTER TABLE "users" ADD COLUMN "is_paid" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "users" ADD COLUMN "footer_enabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "users" ADD COLUMN "footer_content" TEXT NOT NULL DEFAULT '';

CREATE TABLE "platform_footer" (
    "id" INTEGER NOT NULL PRIMARY KEY CHECK ("id" = 1),
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "content" TEXT NOT NULL DEFAULT ''
);

INSERT INTO "platform_footer" ("id") VALUES (1);
