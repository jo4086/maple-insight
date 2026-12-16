BEGIN;

CREATE TABLE "game_rule"."link_skills" (
    "id" BIGSERIAL PRIMARY KEY,
    "name" TEXT NOT NULL CHECK (btrim("name") <> ''),
    "job_group" TEXT NOT NULL,
    "job" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL
);

CREATE UNIQUE INDEX "link_skills_name_key" ON "game_rule"."link_skills"("name");

CREATE TABLE "game_rule"."link_skill_members" (
    "link_id" BIGINT NOT NULL REFERENCES "game_rule"."link_skills"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "skill_id" TEXT NOT NULL CHECK ("skill_id" ~ '^[0-9]+$'),
    "skill_name" TEXT NOT NULL,
    "job_id" TEXT NOT NULL,
    "role" TEXT NOT NULL CHECK ("role" IN ('owner', 'receiver')),
    "variant" TEXT
);

CREATE UNIQUE INDEX "link_skill_members_skill_id_key" ON "game_rule"."link_skill_members"("skill_id");
CREATE INDEX "link_skill_members_link_id_idx" ON "game_rule"."link_skill_members"("link_id");

COMMIT;
