/**
 * 공격 속도를 적용한 스킬 딜레이를 메이플스토리의 30ms 단위로 올림합니다.
 * attackSpeed는 내부 공속 값(10 − 공속 단계)이며, 풀공속(8단계)은 2입니다.
 * 올림은 나무위키 「메이플스토리/스탯」 공격 속도 항목(660 → 495 → 510)을 따릅니다.
 * 반올림으로 보는 자료(너공마: 450 → 337.5 → 330)도 있어 인게임 확인 전까지 미확정입니다.
 * 실제 계산 흐름에 연결하기 전까지 임시 함수로 보관합니다.
 */
export function calcSkillDelay(delay: number, attackSpeed: number = 2): number {
  return Math.ceil((delay * (attackSpeed + 10)) / 16 / 30) * 30;
}
