import type { SkillBondData } from '../../../shared/skill-bonds'

import inferred from './inferred-bonds.json'

/**
 * 임시: DB 테이블(packages/database/db/docs/REQUESTS/REQ004/skill-bonds.md) 승인 전까지
 * 추론 스크립트(data-admin/src/infer-skill-bonds.ts: 사용자 문서 fifth/md/enhancement-core.md + 1.2.422) 결과 JSON을 돌려준다.
 * 테이블이 생기면 DB를 읽게 바꾸고 JSON은 지운다.
 */
export function listSkillBonds(): SkillBondData {
  return {
    bonds: inferred.bonds,
    fifthCores: inferred.fifthCores,
    jobCores: inferred.jobCores,
    sixthParts: inferred.sixthParts
  } as SkillBondData
}
