import { Plus, Search, X } from 'lucide-react'
import { useId, useRef, useState } from 'react'

import type { NewWeaponType, WeaponTypeOption } from '../../../../../shared/job-data'
import { pendingWeaponId } from '../../../../../shared/job-weapons'
import { weaponCandidates, weaponOptionLabel } from '../job-model'

import { AddWeaponTypeDialog } from './AddWeaponTypeDialog'

function PendingTag(): React.JSX.Element {
  return (
    <span className="ml-1 rounded-app bg-app-input px-1 text-xs text-app-muted">DB 반영 대기</span>
  )
}

export function WeaponPicker({
  label,
  category,
  selected,
  options,
  classGroup,
  classKey,
  disabled,
  onChange,
  onAddPending
}: {
  label: string
  category: 'weapon' | 'subWeapon'
  selected: string[]
  options: WeaponTypeOption[]
  classGroup: string[]
  classKey?: string
  disabled: boolean
  onChange: (keys: string[]) => void
  onAddPending?: (weapon: NewWeaponType) => Promise<void>
}): React.JSX.Element {
  const listboxId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const addButtonRef = useRef<HTMLButtonElement>(null)
  const [adding, setAdding] = useState(false)
  const [query, setQuery] = useState('')
  const [chooserOpen, setChooserOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [showAllGroups, setShowAllGroups] = useState(false)
  const available = weaponCandidates(options, category, classGroup, showAllGroups, classKey).filter(
    (option) =>
      !selected.includes(option.key) &&
      `${option.key} ${option.part}`.toLocaleLowerCase().includes(query.toLocaleLowerCase())
  )
  const activeOption = available[activeIndex]

  const closeChooser = (): void => {
    setChooserOpen(false)
    setShowAllGroups(false)
    setQuery('')
    setActiveIndex(0)
    requestAnimationFrame(() => addButtonRef.current?.focus())
  }

  const choose = (option: WeaponTypeOption): void => {
    onChange([...selected, option.key])
    closeChooser()
  }

  return (
    <section className="border-t border-app-border pt-5">
      <h3 className="mb-3 text-body font-bold">{label}</h3>
      <div className="mb-3 flex flex-wrap items-start gap-2">
        {selected.map((key) => (
          <span
            className="flex h-9 items-center gap-1 rounded-app bg-app-accent-bg px-3 text-small text-app-accent"
            key={key}
          >
            {weaponOptionLabel(
              options.find((option) => option.key === key) ?? {
                key,
                part: key,
                category,
                classGroupKeys: [],
                handType: null,
                weaponConstant: null
              }
            )}
            {key.startsWith('pending:') && <PendingTag />}
            <button
              aria-label={`${key} 제거`}
              className="border-0 bg-transparent text-inherit disabled:opacity-50"
              disabled={disabled}
              type="button"
              onClick={() => onChange(selected.filter((value) => value !== key))}
            >
              <X size={12} />
            </button>
          </span>
        ))}
        {chooserOpen ? (
          <div className="relative w-80 max-w-full">
            <label className="sr-only" htmlFor={`${listboxId}-input`}>
              {label} 추가
            </label>
            <input
              ref={inputRef}
              aria-activedescendant={activeOption ? `${listboxId}-${activeIndex}` : undefined}
              aria-autocomplete="list"
              aria-controls={listboxId}
              aria-expanded="true"
              className="h-9 w-full rounded-app border border-app-accent bg-app-input pr-9 pl-3 text-body outline-none"
              id={`${listboxId}-input`}
              placeholder="무기 검색"
              role="combobox"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setActiveIndex(0)
              }}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.preventDefault()
                  closeChooser()
                } else if (event.key === 'ArrowDown' && available.length) {
                  event.preventDefault()
                  setActiveIndex((index) => Math.min(index + 1, available.length - 1))
                } else if (event.key === 'ArrowUp' && available.length) {
                  event.preventDefault()
                  setActiveIndex((index) => Math.max(index - 1, 0))
                } else if (event.key === 'Enter' && activeOption) {
                  event.preventDefault()
                  choose(activeOption)
                }
              }}
            />
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-2.5 right-3 text-app-muted"
              size={15}
            />
            <div className="absolute z-20 mt-1 w-full rounded-app border border-app-border bg-app-input p-1 shadow-lg">
              <div className="max-h-44 overflow-y-auto" id={listboxId} role="listbox">
                {available.length ? (
                  available.map((option, index) => (
                    <button
                      aria-selected={index === activeIndex}
                      className={`block w-full rounded-app px-3 py-2 text-left text-small ${index === activeIndex ? 'bg-app-accent-bg text-app-accent' : 'hover:bg-app-surface-hover'}`}
                      id={`${listboxId}-${index}`}
                      key={option.key}
                      role="option"
                      type="button"
                      onClick={() => choose(option)}
                      onMouseEnter={() => setActiveIndex(index)}
                    >
                      {weaponOptionLabel(option)}
                      {option.key.startsWith('pending:') && <PendingTag />}
                    </button>
                  ))
                ) : (
                  <div className="m-2 grid gap-2 text-small text-app-muted">
                    <p className="m-0">
                      {query ? '검색 결과가 없습니다.' : '추가할 무기가 없습니다.'}
                    </p>
                    {!showAllGroups && classGroup.length > 0 && (
                      <button
                        className="justify-self-start text-app-accent hover:underline"
                        type="button"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => {
                          setShowAllGroups(true)
                          setActiveIndex(0)
                          inputRef.current?.focus()
                        }}
                      >
                        다른 직업군 무기도 보기
                      </button>
                    )}
                  </div>
                )}
              </div>
              <button
                className="w-full rounded-app border-t border-app-border px-3 py-2 text-left text-small text-app-accent hover:bg-app-surface-hover disabled:opacity-50"
                type="button"
                disabled={disabled || !onAddPending}
                onClick={() => setAdding(true)}
              >
                + 새 {category === 'weapon' ? '무기' : '보조무기'} 추가…
              </button>
            </div>
          </div>
        ) : (
          <button
            ref={addButtonRef}
            className="flex h-9 items-center gap-1.5 rounded-app border border-app-border bg-app-input px-3 text-small font-semibold disabled:cursor-not-allowed disabled:opacity-50"
            disabled={disabled}
            type="button"
            onClick={() => {
              setChooserOpen(true)
              setActiveIndex(0)
              requestAnimationFrame(() => inputRef.current?.focus())
            }}
          >
            <Plus aria-hidden="true" size={15} /> 추가하기
          </button>
        )}
      </div>
      {adding && onAddPending && (
        <AddWeaponTypeDialog
          category={category}
          options={options}
          onClose={() => setAdding(false)}
          onAdd={async (weapon) => {
            await onAddPending(weapon)
            onChange([...selected, pendingWeaponId(weapon.key)])
            closeChooser()
          }}
        />
      )}
    </section>
  )
}
