BEGIN;

CREATE SCHEMA IF NOT EXISTS "game_rule";

CREATE TABLE "game_rule"."skill_injection_rules" (
    "id" BIGSERIAL NOT NULL,
    "key" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "classes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "lineages" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "condition" TEXT,
    "note" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "skill_injection_rules_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "skill_injection_rules_key_check" CHECK ("key" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    CONSTRAINT "skill_injection_rules_revision_check" CHECK ("revision" >= 1),
    CONSTRAINT "skill_injection_rules_kind_check"
        CHECK (
            (
                "kind" = 'commonZero'
                AND cardinality("classes") = 0
                AND cardinality("lineages") = 0
                AND "condition" IS NULL
            )
            OR (
                "kind" IN ('classZero', 'lineageZero')
                AND cardinality("classes") + cardinality("lineages") > 0
                AND "condition" IS NULL
            )
            OR (
                "kind" = 'conditionalZero'
                AND "condition" IS NOT NULL
                AND "condition" <> ''
            )
        )
);

CREATE UNIQUE INDEX "skill_injection_rules_key_key" ON "game_rule"."skill_injection_rules"("key");

CREATE TABLE "game_rule"."skill_injection_rule_skills" (
    "id" BIGSERIAL NOT NULL,
    "rule_id" BIGINT NOT NULL,
    "match_by" TEXT NOT NULL,
    "skill_id" TEXT,
    "skill_name" TEXT NOT NULL,
    "job_id" TEXT,
    "note" TEXT,
    "sort_order" INTEGER NOT NULL,

    CONSTRAINT "skill_injection_rule_skills_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "skill_injection_rule_skills_rule_id_fkey"
        FOREIGN KEY ("rule_id") REFERENCES "game_rule"."skill_injection_rules"("id")
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "skill_injection_rule_skills_match_check"
        CHECK (
            (
                "match_by" = 'skillId'
                AND "skill_id" IS NOT NULL
                AND "skill_id" ~ '^[0-9]{1,10}$'
            )
            OR (
                "match_by" = 'skillName'
                AND "skill_id" IS NULL
                AND "job_id" IS NULL
            )
        ),
    CONSTRAINT "skill_injection_rule_skills_name_check" CHECK ("skill_name" <> ''),
    CONSTRAINT "skill_injection_rule_skills_job_id_check"
        CHECK ("job_id" IS NULL OR "job_id" ~ '^[0-9]{1,10}$')
);

CREATE INDEX "skill_injection_rule_skills_rule_id_idx" ON "game_rule"."skill_injection_rule_skills"("rule_id");
CREATE INDEX "skill_injection_rule_skills_skill_id_idx" ON "game_rule"."skill_injection_rule_skills"("skill_id");
CREATE UNIQUE INDEX "skill_injection_rule_skills_rule_skill_id_key"
    ON "game_rule"."skill_injection_rule_skills"("rule_id", "skill_id")
    WHERE "match_by" = 'skillId';
CREATE UNIQUE INDEX "skill_injection_rule_skills_rule_skill_name_key"
    ON "game_rule"."skill_injection_rule_skills"("rule_id", "skill_name")
    WHERE "match_by" = 'skillName';

CREATE TABLE "game_rule"."skill_injection_rule_revisions" (
    "id" BIGSERIAL NOT NULL,
    "rule_key" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "before" JSONB,
    "after" JSONB NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "skill_injection_rule_revisions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "skill_injection_rule_revisions_action_check"
        CHECK ("action" IN ('create', 'update', 'deactivate', 'activate', 'seed')),
    CONSTRAINT "skill_injection_rule_revisions_before_check"
        CHECK (("action" IN ('create', 'seed')) = ("before" IS NULL))
);

CREATE UNIQUE INDEX "skill_injection_rule_revisions_rule_key_revision_key"
    ON "game_rule"."skill_injection_rule_revisions"("rule_key", "revision");

COMMIT;
