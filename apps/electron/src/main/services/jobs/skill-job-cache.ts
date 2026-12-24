import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

import type { JobDataSnapshot, SkillJobList } from '../../../shared/job-data'

/**
 * 스킬 페이지용 직업 목록 캐시(버전별 고정 데이터).
 * 직업 정보는 한 버전 안에서 한 번 확정하면 바뀌지 않으므로, DB에서 읽은 결과의 가벼운 부분(직업 그룹 · 소속)만
 * `<데이터 폴더>/cache/skill-jobs/<버전>.json`에 저장하고 스킬 페이지는 이 파일을 먼저 읽는다.
 * 직업 데이터 페이지가 DB에서 다시 읽을 때마다(수정 · 확정 뒤 포함) 같은 버전 파일을 새로 쓴다.
 */
export function skillJobCachePath(dataRoot: string, version: string): string {
  return join(dataRoot, 'cache', 'skill-jobs', `${version}.json`)
}

/** DB가 아닌 대체 목록(패키지 직업 · DB 연결 실패)이나 원본이 없는 버전은 저장하지 않는다. */
export function cacheableSnapshot(snapshot: JobDataSnapshot): boolean {
  return !snapshot.databaseFallback && !snapshot.missingGameData && snapshot.jobGroups.length > 0
}

export function toSkillJobList(snapshot: JobDataSnapshot): SkillJobList {
  return {
    jobGroups: snapshot.jobGroups,
    ...(snapshot.taxonomy ? { taxonomy: snapshot.taxonomy } : {})
  }
}

export async function readSkillJobCache(
  dataRoot: string,
  version: string
): Promise<SkillJobList | null> {
  try {
    const data = JSON.parse(await readFile(skillJobCachePath(dataRoot, version), 'utf8')) as {
      version?: string
      list?: SkillJobList
    }
    return data.version === version && Array.isArray(data.list?.jobGroups) ? data.list : null
  } catch {
    return null
  }
}

export async function writeSkillJobCache(
  dataRoot: string,
  version: string,
  snapshot: JobDataSnapshot
): Promise<boolean> {
  if (!cacheableSnapshot(snapshot)) return false
  const path = skillJobCachePath(dataRoot, version)
  await mkdir(dirname(path), { recursive: true })
  // 다 쓴 뒤 이름을 바꿔 반쯤 쓴 파일을 읽지 않게 한다.
  const temp = `${path}.${process.pid}.tmp`
  await writeFile(
    temp,
    JSON.stringify({ version, savedAt: new Date().toISOString(), list: toSkillJobList(snapshot) })
  )
  await rename(temp, path)
  return true
}
