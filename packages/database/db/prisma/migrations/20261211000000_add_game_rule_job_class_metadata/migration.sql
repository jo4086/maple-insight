BEGIN;

CREATE TABLE "game_rule"."job_affiliations" (
    "key" TEXT PRIMARY KEY,
    "label" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL,
    "source" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "job_affiliations_key_check" CHECK ("key" ~ '^[a-z]+(-[a-z]+)*$'),
    CONSTRAINT "job_affiliations_source_check" CHECK ("source" IN ('package', 'app')),
    CONSTRAINT "job_affiliations_sort_order_check" CHECK ("sort_order" >= 0)
);

CREATE UNIQUE INDEX "job_affiliations_label_key" ON "game_rule"."job_affiliations"("label");

CREATE TABLE "game_rule"."job_races" (
    "key" TEXT PRIMARY KEY,
    "label" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL,
    "source" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "job_races_key_check" CHECK ("key" ~ '^[a-z]+(-[a-z]+)*$'),
    CONSTRAINT "job_races_source_check" CHECK ("source" IN ('package', 'app')),
    CONSTRAINT "job_races_sort_order_check" CHECK ("sort_order" >= 0)
);

CREATE UNIQUE INDEX "job_races_label_key" ON "game_rule"."job_races"("label");

CREATE TABLE "game_rule"."job_classes" (
    "id" BIGSERIAL PRIMARY KEY,
    "key" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "english_name" TEXT,
    "class_group_keys" TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
    "affiliation_key" TEXT REFERENCES "game_rule"."job_affiliations"("key") ON DELETE RESTRICT ON UPDATE CASCADE,
    "race_key" TEXT REFERENCES "game_rule"."job_races"("key") ON DELETE RESTRICT ON UPDATE CASCADE,
    "main_stats" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "sub_stats" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "active" BOOLEAN NOT NULL DEFAULT true,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "job_classes_source_check" CHECK ("source" IN ('taxonomy', 'app')),
    CONSTRAINT "job_classes_key_check" CHECK (
        ("source" = 'taxonomy' AND "key" ~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*$' AND "key" NOT LIKE 'app-%')
        OR ("source" = 'app' AND "key" ~ '^app-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
    ),
    CONSTRAINT "job_classes_class_group_keys_check"
        CHECK (
            "class_group_keys" <@ ARRAY['warrior', 'archer', 'mage', 'thief', 'pirate']::TEXT[]
            AND array_position("class_group_keys", NULL) IS NULL
        ),
    CONSTRAINT "job_classes_stats_check" CHECK (
        "main_stats" <@ ARRAY['STR', 'DEX', 'INT', 'LUK', 'HP']
        AND "sub_stats" <@ ARRAY['STR', 'DEX', 'INT', 'LUK', 'HP']
    ),
    CONSTRAINT "job_classes_revision_check" CHECK ("revision" >= 1)
);

CREATE UNIQUE INDEX "job_classes_key_key" ON "game_rule"."job_classes"("key");

CREATE TABLE "game_rule"."job_class_advancements" (
    "class_id" BIGINT NOT NULL REFERENCES "game_rule"."job_classes"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "job_id" TEXT NOT NULL,
    "stage" DECIMAL(3,1) NOT NULL,
    CONSTRAINT "job_class_advancements_stage_check" CHECK ("stage" IN (0, 1, 1.5, 2, 2.5, 3, 4, 6)),
    CONSTRAINT "job_class_advancements_job_id_check" CHECK ("job_id" ~ '^[0-9]+$')
);

CREATE UNIQUE INDEX "job_class_advancements_class_id_stage_key" ON "game_rule"."job_class_advancements"("class_id", "stage");
CREATE UNIQUE INDEX "job_class_advancements_class_id_job_id_key" ON "game_rule"."job_class_advancements"("class_id", "job_id");

CREATE TABLE "game_rule"."job_class_weapons" (
    "class_id" BIGINT NOT NULL REFERENCES "game_rule"."job_classes"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "weapon_type_id" BIGINT NOT NULL REFERENCES "equipment"."weapon_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "slot" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL,
    CONSTRAINT "job_class_weapons_slot_check" CHECK ("slot" IN ('primary', 'secondary')),
    CONSTRAINT "job_class_weapons_sort_order_check" CHECK ("sort_order" >= 0)
);

CREATE UNIQUE INDEX "job_class_weapons_class_id_weapon_type_id_key" ON "game_rule"."job_class_weapons"("class_id", "weapon_type_id");

CREATE TABLE "game_rule"."job_class_revisions" (
    "id" BIGSERIAL PRIMARY KEY,
    "class_key" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "before" JSONB,
    "after" JSONB NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "job_class_revisions_revision_check" CHECK ("revision" >= 1),
    CONSTRAINT "job_class_revisions_action_check" CHECK ("action" IN ('create', 'update', 'deactivate')),
    CONSTRAINT "job_class_revisions_before_check" CHECK (("action" = 'create') = ("before" IS NULL))
);

CREATE UNIQUE INDEX "job_class_revisions_class_key_revision_key" ON "game_rule"."job_class_revisions"("class_key", "revision");

COMMIT;
