-- CreateTable
CREATE TABLE "users" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "username" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "webhook_key" TEXT NOT NULL,
    "createdAt" BIGINT NOT NULL,
    "isAdmin" BOOLEAN NOT NULL DEFAULT false,
    "canManageTemplates" BOOLEAN NOT NULL DEFAULT false,
    "expiry_date" TEXT DEFAULT '20991231',
    "card_link_tags" TEXT DEFAULT '[]',
    "show_footer" BOOLEAN NOT NULL DEFAULT true,
    "show_ads" BOOLEAN NOT NULL DEFAULT true
);

-- CreateTable
CREATE TABLE "messages" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "username" TEXT NOT NULL,
    "smsContent" TEXT NOT NULL,
    "sms_received_at" BIGINT NOT NULL,
    "system_received_at" BIGINT NOT NULL,
    "source_type" TEXT NOT NULL,
    "sender_phone" TEXT,
    "receiver_card" TEXT,
    "source_app" TEXT,
    "raw_data" TEXT,
    "created_at" BIGINT NOT NULL,
    CONSTRAINT "messages_username_fkey" FOREIGN KEY ("username") REFERENCES "users" ("username") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Template" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TEXT NOT NULL,
    "updatedAt" TEXT NOT NULL,
    "isPublic" BOOLEAN NOT NULL DEFAULT false,
    "username" TEXT,
    CONSTRAINT "Template_username_fkey" FOREIGN KEY ("username") REFERENCES "users" ("username") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Rule" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "template_id" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "pattern" TEXT NOT NULL,
    "description" TEXT,
    "order_num" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "Rule_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "Template" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "cardLinks" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "card_key" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "app_name" TEXT NOT NULL,
    "phone" TEXT,
    "created_at" BIGINT NOT NULL,
    "first_used_at" BIGINT,
    "url" TEXT NOT NULL,
    "template_id" TEXT,
    "expiry_days" INTEGER,
    "tags" TEXT DEFAULT '[]',
    "message_id" INTEGER,
    CONSTRAINT "cardLinks_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "Template" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "cardLinks_username_fkey" FOREIGN KEY ("username") REFERENCES "users" ("username") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "cardLinks_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "messages" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- CreateIndex
CREATE UNIQUE INDEX "users_webhook_key_key" ON "users"("webhook_key");

-- CreateIndex
CREATE INDEX "Template_username_idx" ON "Template"("username");

-- CreateIndex
CREATE UNIQUE INDEX "cardLinks_card_key_key" ON "cardLinks"("card_key");
