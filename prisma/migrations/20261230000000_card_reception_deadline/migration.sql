BEGIN;

ALTER TABLE "users" ADD COLUMN "reception_minutes" INTEGER;

CREATE TABLE "card_reception_settings" (
    "id" INTEGER NOT NULL PRIMARY KEY CHECK ("id" = 1),
    "default_minutes" INTEGER NOT NULL
);
INSERT INTO "card_reception_settings" ("id", "default_minutes") VALUES (1, 30);

-- All old cards are discarded. Accounts, templates and messages remain in place.
DROP TABLE "cardLinks";
CREATE TABLE "cardLinks" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "card_key" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "app_name" TEXT NOT NULL,
    "phone" TEXT,
    "created_at" BIGINT NOT NULL,
    "receive_until" BIGINT NOT NULL,
    "first_used_at" BIGINT,
    "url" TEXT NOT NULL,
    "template_id" TEXT,
    "expiry_days" INTEGER,
    "tags" TEXT DEFAULT '[]',
    "type" TEXT NOT NULL DEFAULT 'sms',
    "message_id" INTEGER,
    CONSTRAINT "cardLinks_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "Template" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "cardLinks_username_fkey" FOREIGN KEY ("username") REFERENCES "users" ("username") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "cardLinks_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "messages" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "cardLinks_card_key_key" ON "cardLinks"("card_key");

COMMIT;
