-- REQ004 스킬 묶음 화면에서 사용자가 skillID마다 적는 메모. 빈 메모는 행을 지운다.
BEGIN;

CREATE TABLE "game_rule"."skill_memos" (
    "skill_id" TEXT PRIMARY KEY CHECK ("skill_id" ~ '^[0-9]+$'),
    "memo" TEXT NOT NULL CHECK (btrim("memo") <> ''),
    "updated_at" TIMESTAMPTZ(3) NOT NULL
);

COMMIT;
