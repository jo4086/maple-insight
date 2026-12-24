import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import type { NewWeaponType, WeaponTypeOption } from '../../../../../shared/job-data'
import { validatePendingWeaponType } from '../../../../../shared/job-weapons'
import { getErrorMessage } from '../../../shared/lib/error-message'
import { Select } from '../../../shared/ui/select'
import { weaponClassGroups } from '../job-model'

type Props = {
  category: NewWeaponType['category']
  options: WeaponTypeOption[]
  onAdd: (weapon: NewWeaponType) => Promise<void>
  onClose: () => void
}

function weaponValidationError(weapon: NewWeaponType, options: WeaponTypeOption[]): string {
  try {
    validatePendingWeaponType(
      weapon,
      options.map((option) => ({ ...option, key: option.key.replace(/^pending:/, '') }))
    )
    return ''
  } catch (caught) {
    return getErrorMessage(caught)
  }
}

const fieldClass = 'w-full rounded-app border border-app-border bg-app-input px-2 py-1.5'

export function AddWeaponTypeDialog({
  category,
  options,
  onAdd,
  onClose
}: Props): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null)
  const nameInput = useRef<HTMLInputElement>(null)
  const titleId = useId()
  const errorId = useId()
  const [weapon, setWeapon] = useState<NewWeaponType>(() => ({
    category,
    key: crypto.randomUUID(),
    part: '',
    englishName: '',
    classGroupKeys: [],
    handType: null,
    weaponConstant: null
  }))
  const [jobIds, setJobIds] = useState('')
  const [byJob, setByJob] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const input = {
    ...weapon,
    part: weapon.part.trim(),
    englishName: weapon.englishName.trim(),
    key: weapon.key.trim(),
    ...(byJob
      ? {
          classGroupKeys: [],
          allowedJobIds: jobIds
            .split(',')
            .map((key) => key.trim())
            .filter(Boolean)
        }
      : {})
  }
  const validationError = weaponValidationError(input, options)

  function update(patch: Partial<NewWeaponType>): void {
    setWeapon((current) => ({ ...current, ...patch }))
    setError('')
  }

  useEffect(() => {
    const element = dialog.current
    const trigger = document.activeElement
    element?.showModal()
    nameInput.current?.focus()
    return () => {
      element?.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus()
    }
  }, [])

  return createPortal(
    <dialog
      ref={dialog}
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={errorId}
      className="m-auto max-h-[85vh] w-96 overflow-y-auto rounded-app border border-app-border bg-app-surface p-5 text-app-text shadow-lg backdrop:bg-black/50"
      onCancel={(event) => {
        event.preventDefault()
        event.stopPropagation()
        if (!saving) onClose()
      }}
    >
      <h2 id={titleId} className="section-title mb-4">
        새 {category === 'weapon' ? '무기' : '보조무기'} 추가
      </h2>
      <form
        className="grid gap-3 text-small"
        onSubmit={async (event) => {
          event.preventDefault()
          event.stopPropagation()
          if (saving || validationError) return
          setSaving(true)
          setError('')
          try {
            await onAdd(input)
            onClose()
          } catch (caught) {
            setError(getErrorMessage(caught))
            setSaving(false)
          }
        }}
      >
        <fieldset disabled={saving} className="grid gap-3">
          <label>
            이름 (part)
            <input
              ref={nameInput}
              className={fieldClass}
              value={weapon.part}
              onChange={(event) => update({ part: event.target.value })}
            />
          </label>
          <label>
            영문명
            <input
              className={fieldClass}
              value={weapon.englishName}
              onChange={(event) => update({ englishName: event.target.value })}
            />
          </label>
          <label>
            key
            <input
              className={fieldClass}
              value={weapon.key}
              onChange={(event) => update({ key: event.target.value })}
            />
          </label>
          <label>
            이용 범위
            <Select
              className="w-full"
              value={byJob ? 'job' : 'group'}
              onChange={(value) => setByJob(value === 'job')}
              options={[
                { value: 'group', label: '직업군' },
                { value: 'job', label: '직업 key' }
              ]}
            />
          </label>
          {byJob ? (
            <label>
              직업 key (쉼표로 구분)
              <input
                className={fieldClass}
                value={jobIds}
                onChange={(event) => setJobIds(event.target.value)}
              />
            </label>
          ) : (
            <fieldset className="flex flex-wrap gap-2">
              <legend className="mb-1">직업군</legend>
              {weaponClassGroups.map(({ key, label }) => (
                <label className="flex items-center gap-1" key={key}>
                  <input
                    type="checkbox"
                    checked={weapon.classGroupKeys.includes(key)}
                    onChange={(event) =>
                      update({
                        classGroupKeys: event.target.checked
                          ? [...weapon.classGroupKeys, key]
                          : weapon.classGroupKeys.filter((group) => group !== key)
                      })
                    }
                  />
                  {label}
                </label>
              ))}
            </fieldset>
          )}
          {category === 'weapon' && (
            <>
              <label>
                한손/두손
                <Select
                  className="w-full"
                  value={weapon.handType ?? ''}
                  onChange={(value) => update({ handType: value || null })}
                  options={[
                    { value: '', label: '선택' },
                    { value: 'oneHanded', label: '한손' },
                    { value: 'twoHanded', label: '두손' }
                  ]}
                />
              </label>
              <label>
                공격속도
                <input
                  className={fieldClass}
                  type="number"
                  min={1}
                  max={8}
                  value={weapon.attackSpeed ?? ''}
                  onChange={(event) =>
                    update({ attackSpeed: event.target.value ? Number(event.target.value) : null })
                  }
                />
              </label>
              <label>
                무기 상수
                <input
                  className={fieldClass}
                  inputMode="decimal"
                  value={weapon.weaponConstant ?? ''}
                  onChange={(event) => update({ weaponConstant: event.target.value || null })}
                />
              </label>
            </>
          )}
        </fieldset>
        <p id={errorId} aria-live="polite" className="text-app-danger">
          {error || validationError}
        </p>
        <div className="flex justify-end gap-2">
          <button className="action-secondary" type="button" disabled={saving} onClick={onClose}>
            취소
          </button>
          <button
            className="action-primary"
            type="submit"
            disabled={saving || Boolean(validationError)}
          >
            추가
          </button>
        </div>
      </form>
    </dialog>,
    document.body
  )
}
