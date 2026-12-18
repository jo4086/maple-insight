BEGIN;

CREATE TABLE "game_rule"."skill_groups" (
    "id" BIGSERIAL PRIMARY KEY,
    "key" TEXT NOT NULL CHECK ("key" ~ '^g[0-9]+$'),
    "name" TEXT NOT NULL,
    "hidden" BOOLEAN NOT NULL DEFAULT false,
    "hidden_reason" TEXT,
    "note" TEXT,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL
);

CREATE UNIQUE INDEX "skill_groups_key_key" ON "game_rule"."skill_groups"("key");

CREATE TABLE "game_rule"."skill_group_members" (
    "group_id" BIGINT NOT NULL REFERENCES "game_rule"."skill_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "skill_id" TEXT NOT NULL CHECK ("skill_id" ~ '^[0-9]+$'),
    "skill_name" TEXT NOT NULL,
    "job_id" TEXT NOT NULL
);

CREATE UNIQUE INDEX "skill_group_members_skill_id_key" ON "game_rule"."skill_group_members"("skill_id");
CREATE INDEX "skill_group_members_group_id_idx" ON "game_rule"."skill_group_members"("group_id");

CREATE TABLE "game_rule"."hidden_skills" (
    "skill_id" TEXT PRIMARY KEY CHECK ("skill_id" ~ '^[0-9]+$'),
    "skill_name" TEXT NOT NULL,
    "job_id" TEXT NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL
);

CREATE TABLE "game_rule"."skill_group_revisions" (
    "id" BIGSERIAL PRIMARY KEY,
    "group_key" TEXT NOT NULL CHECK ("group_key" ~ '^g[0-9]+$'),
    "action" TEXT NOT NULL CHECK ("action" IN ('create', 'update', 'delete', 'hide', 'show', 'members')),
    "before" JSONB,
    "after" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "skill_group_revisions_group_key_idx" ON "game_rule"."skill_group_revisions"("group_key");

CREATE TABLE "game_rule"."hidden_skill_revisions" (
    "id" BIGSERIAL PRIMARY KEY,
    "skill_id" TEXT NOT NULL CHECK ("skill_id" ~ '^[0-9]+$'),
    "action" TEXT NOT NULL CHECK ("action" IN ('hide', 'show')),
    "before" JSONB,
    "after" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "hidden_skill_revisions_skill_id_idx" ON "game_rule"."hidden_skill_revisions"("skill_id");

COMMIT;
