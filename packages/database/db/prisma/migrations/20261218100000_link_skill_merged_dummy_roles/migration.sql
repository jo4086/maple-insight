-- REQ004 링크 스킬 역할에 merged(변형별 링크 레벨 합산)와 dummy(쓰이지 않는 skillID)를 더한다.
-- 기존 owner·receiver 행은 그대로 유효하다.
BEGIN;

ALTER TABLE "game_rule"."link_skill_members" DROP CONSTRAINT "link_skill_members_role_check";
ALTER TABLE "game_rule"."link_skill_members" ADD CONSTRAINT "link_skill_members_role_check" CHECK ("role" IN ('owner', 'receiver', 'merged', 'dummy'));

COMMIT;
