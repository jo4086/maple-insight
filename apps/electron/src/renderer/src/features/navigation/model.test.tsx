import { Children, isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AppShell } from '../../components/layout/AppShell'

import type { View } from './model'

const hookState = vi.hoisted(() => ({ states: [] as boolean[], cursor: 0 }))

vi.mock('react', async (importOriginal) => {
  const react = await importOriginal<typeof import('react')>()

  return {
    ...react,
    useState: (initial: boolean | (() => boolean)) => {
      const index = hookState.cursor++
      if (hookState.states[index] === undefined)
        hookState.states[index] = typeof initial === 'function' ? initial() : initial

      return [
        hookState.states[index],
        (next: boolean | ((expanded: boolean) => boolean)) => {
          hookState.states[index] =
            typeof next === 'function' ? next(hookState.states[index]) : next
        }
      ]
    }
  }
})

type ButtonElement = ReactElement<{
  'aria-current'?: string
  'aria-expanded'?: boolean
  children?: ReactNode
  disabled?: boolean
  onClick?: () => void
}>

describe('version navigation', () => {
  beforeEach(() => {
    hookState.states = []
    hookState.cursor = 0
  })

  function render(
    view: View,
    onNavigate = vi.fn(),
    layout: 'default' | 'workspace' = 'default'
  ): ReactElement {
    hookState.cursor = 0
    return AppShell({
      layout,
      view,
      currentVersion: '1.2.3',
      versions: [],
      onNavigate,
      onCurrentVersionChange: () => {},
      onCaptureScreenshot: () => {},
      isCapturingScreenshot: false,
      theme: 'dark',
      onToggleTheme: () => {},
      children: 'Content'
    })
  }

  function text(node: ReactNode): string {
    if (typeof node === 'string' || typeof node === 'number') return String(node)
    if (!isValidElement<{ children?: ReactNode }>(node)) return ''
    return Children.toArray(node.props.children).map(text).join('')
  }

  function buttons(node: ReactNode): ButtonElement[] {
    if (!isValidElement<{ children?: ReactNode }>(node)) return []

    const descendants = Children.toArray(node.props.children).flatMap(buttons)
    return node.type === 'button' ? [node as ButtonElement, ...descendants] : descendants
  }

  function button(root: ReactElement, label: string): ButtonElement {
    const match = buttons(root).find((candidate) => text(candidate.props.children) === label)
    expect(match).toBeDefined()
    return match as ButtonElement
  }

  function versionGroup(root: ReactElement): ButtonElement {
    const match = buttons(root).find((candidate) => candidate.props['aria-expanded'] !== undefined)
    expect(match).toBeDefined()
    return match as ButtonElement
  }

  it('shows one comparison destination', () => {
    const root = render('overview')

    expect(
      buttons(root).filter((candidate) => text(candidate.props.children) === '비교')
    ).toHaveLength(1)
    expect(buttons(root).some((candidate) => text(candidate.props.children) === '상세 결과')).toBe(
      false
    )
  })

  it('navigates to comparison', () => {
    const onNavigate = vi.fn()

    button(render('overview', onNavigate), '비교').props.onClick?.()

    expect(onNavigate).toHaveBeenCalledOnce()
    expect(onNavigate).toHaveBeenCalledWith('compare')
  })

  it('marks comparison active', () => {
    const root = render('compare')
    const activeChildren = buttons(root).filter(
      (candidate) => candidate.props['aria-current'] === 'page'
    )

    expect(button(root, '비교').props['aria-current']).toBe('page')
    expect(activeChildren).toHaveLength(1)
  })

  it('collapses and expands version navigation', () => {
    let root = render('overview')
    const group = versionGroup(root)

    expect(group.props['aria-expanded']).toBe(false)
    group.props.onClick?.()
    root = render('overview')
    expect(versionGroup(root).props['aria-expanded']).toBe(true)
    versionGroup(root).props.onClick?.()
    root = render('overview')
    expect(versionGroup(root).props['aria-expanded']).toBe(false)
    expect(button(root, '비교')).toBeDefined()
  })

  it('keeps child destinations reachable from the collapsed sidebar', () => {
    const onNavigate = vi.fn()
    let root = render('overview', onNavigate)
    const collapse = buttons(root).find(
      (candidate) =>
        (candidate.props as { 'aria-label'?: string })['aria-label'] === '사이드바 접기'
    )
    collapse?.props.onClick?.()
    root = render('overview', onNavigate)

    expect(renderToStaticMarkup(root)).toContain('group-hover/flyout:block')
    expect(button(root, '캐릭터 검색')).toBeDefined()
    expect(button(root, 'API 문서')).toBeDefined()
    const compare = button(root, '비교') as ReactElement<{
      role?: string
      onClick?: (event: { currentTarget: { blur: () => void } }) => void
    }>
    expect(compare.props.role).toBe('menuitem')
    compare.props.onClick?.({ currentTarget: { blur: () => {} } })
    expect(onNavigate).toHaveBeenCalledWith('compare')
  })

  it('starts expanded on comparison and derives its label from navigation', () => {
    const root = render('compare')
    const markup = renderToStaticMarkup(root)

    expect(versionGroup(root).props['aria-expanded']).toBe(true)
    expect(markup).toContain('<span>비교</span>')
  })

  it('uses the requested page layout', () => {
    const root = render('compare')
    const workspace = render('compare', vi.fn(), 'workspace')

    expect(renderToStaticMarkup(root)).toContain('max-w-[1240px]')
    expect(renderToStaticMarkup(workspace)).toContain('h-[calc(100vh-65px)]')
    expect(renderToStaticMarkup(workspace)).toContain('max-[767px]:h-auto')
    expect(renderToStaticMarkup(workspace)).not.toContain('max-w-[1240px]')
  })
})
