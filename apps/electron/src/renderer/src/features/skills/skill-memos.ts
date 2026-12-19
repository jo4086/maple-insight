import { useCallback, useEffect, useState } from 'react'

export type Memos = ReturnType<typeof useSkillMemos>

/** skillID 메모를 한 번 불러오고, 저장 결과로 갱신한다(빈 메모는 지운다). */
export function useSkillMemos() {
  const [values, setValues] = useState<Record<string, string>>({})
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    void window.api.listSkillMemos().then(
      (rows) => {
        if (!active) return
        setValues(Object.fromEntries(rows.map((r) => [r.skillId, r.memo])))
        setLoaded(true)
      },
      (e: unknown) => active && setError(e instanceof Error ? e.message : String(e))
    )
    return () => {
      active = false
    }
  }, [])
  const save = useCallback(async (skillId: string, memo: string) => {
    const saved = await window.api.saveSkillMemo(skillId, memo)
    setValues((current) => {
      const next = { ...current }
      if (saved) next[skillId] = saved.memo
      else delete next[skillId]
      return next
    })
  }, [])
  return { values, loaded, error, save }
}
