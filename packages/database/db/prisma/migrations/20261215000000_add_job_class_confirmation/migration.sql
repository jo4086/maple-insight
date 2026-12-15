BEGIN;

ALTER TABLE "game_rule"."job_classes"
    ADD COLUMN "confirmed_at" TIMESTAMPTZ(3);

UPDATE "game_rule"."job_classes"
SET "confirmed_at" = "created_at"
WHERE "source" = 'taxonomy';

ALTER TABLE "game_rule"."job_classes"
    DROP CONSTRAINT "job_classes_key_check",
    ADD CONSTRAINT "job_classes_key_check"
        CHECK ("key" ~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*$'),
    ADD CONSTRAINT "job_classes_taxonomy_confirmed_check"
        CHECK ("source" <> 'taxonomy' OR "confirmed_at" IS NOT NULL),
    ADD CONSTRAINT "job_classes_confirmed_key_check"
        CHECK ("confirmed_at" IS NULL OR "key" !~ '^app-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');

ALTER TABLE "game_rule"."job_class_revisions"
    DROP CONSTRAINT "job_class_revisions_action_check",
    ADD CONSTRAINT "job_class_revisions_action_check"
        CHECK ("action" IN ('create', 'update', 'deactivate', 'rename', 'confirm', 'unconfirm'));

UPDATE "game_rule"."job_class_revisions"
SET "before" = "before" || jsonb_build_object('confirmed', COALESCE("before"->>'source' = 'taxonomy', false)),
    "after" = "after" || jsonb_build_object('confirmed', COALESCE("after"->>'source' = 'taxonomy', false));

COMMIT;
