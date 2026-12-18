import { useState } from 'react'

/**
 * skillID 메모 한 줄. 포커스를 잃거나 Enter를 누르면 저장하고 Esc는 되돌린다. 비우면 메모를 지운다.
 * 저장은 DB `game_rule.skill_memos`(skillID 단위, 게임 버전과 무관).
 */
export function SkillMemoInput({
  skillId,
  memo,
  save,
  disabled
}: {
  skillId: string
  memo: string
  save: (skillId: string, memo: string) => Promise<void>
  disabled?: boolean
}): React.JSX.Element {
  const [value, setValue] = useState(memo)
  const [state, setState] = useState<'idle' | 'saving' | 'error'>('idle')
  const [error, setError] = useState('')
  async function commit() {
    if (value.trim() === memo) {
      if (value !== memo) setValue(memo)
      return
    }
    setState('saving')
    try {
      await save(skillId, value)
      setValue(value.trim())
      setState('idle')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setState('error')
    }
  }
  return (
    <input
      data-memo
      aria-label={skillId + ' 메모'}
      placeholder="메모"
      maxLength={200}
      disabled={disabled || state === 'saving'}
      title={state === 'error' ? error : value || undefined}
      aria-invalid={state === 'error'}
      className="h-7 w-full min-w-0 truncate border border-transparent bg-transparent px-2 text-app-text placeholder:text-app-muted/60 hover:border-app-border focus:border-app-accent focus:outline-none disabled:opacity-60 aria-invalid:border-app-danger"
      value={value}
      onChange={(e) => {
        setValue(e.target.value)
        if (state === 'error') setState('idle')
      }}
      onBlur={() => void commit()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') {
          setValue(memo)
          setState('idle')
          // blur 전에 값이 되돌아가도록 다음 틱에 뺀다.
          const input = e.currentTarget
          setTimeout(() => input.blur())
        }
      }}
    />
  )
}
