import { describe, expect, it } from 'vitest'
import { isPromptCard, prompts } from '../data/prompts'
import {
  filterPrompts,
  findCollectionForPrompt,
  groupPromptsBySource,
  initialPromptBoxState,
  promptBoxReducer,
} from './promptState'

describe('prompt data and box state', () => {
  it('contains complete source and author fields for every seed card', () => {
    expect(prompts).toHaveLength(34)
    expect(prompts.every((prompt) => isPromptCard(prompt))).toBe(true)
    expect(prompts.every((prompt) => prompt.sourceUrl.startsWith('https://'))).toBe(true)
    expect(prompts.every((prompt) => prompt.author.profileUrl.startsWith('https://'))).toBe(true)
    expect(prompts.every((prompt) => prompt.author.initials.length >= 2)).toBe(true)
    expect(prompts.every((prompt) => prompt.tags.length > 0)).toBe(true)
    expect(prompts.some((prompt) => prompt.originalLanguage === 'en')).toBe(true)
    expect(prompts.some((prompt) => prompt.originalLanguage === 'zh-CN')).toBe(true)
  })

  it('groups prompts into archive boxes by source author or website and sorts featured authors first', () => {
    const collections = groupPromptsBySource(prompts)
    expect(collections).toHaveLength(15)
    expect(collections.slice(0, 7).map((col) => col.subtitle)).toEqual([
      '@poteto',
      '@yetone',
      '@gabriel1',
      '@gregisenberg',
      '@chunxiangai',
      '@miantiao_me',
      '@Voxyz_ai',
    ])
    expect(collections[0].title).toBe('Lauren Tan')
    expect(collections[0].prompts).toHaveLength(14)

    const found = findCollectionForPrompt(collections, 'delusional-goals')
    expect(found?.id).toBe(collections[0].id)

    const gebBox = findCollectionForPrompt(collections, 'geb-3-system-prompt')
    expect(gebBox?.title).toBe('赵纯想')
    expect(gebBox?.prompts).toHaveLength(2)

    const yetoneBox = findCollectionForPrompt(collections, 'yetone-loop-github-discord')
    expect(yetoneBox?.title).toBe('yetone')
    expect(yetoneBox?.prompts).toHaveLength(3)
  })

  it('filters by query, category, and tag', () => {
    expect(
      filterPrompts(prompts, { query: '100x faster', category: 'All', tag: 'All' }).map((prompt) => prompt.id),
    ).toEqual(['delusional-goals'])
    expect(filterPrompts(prompts, { query: '', category: 'Automation', tag: 'All' })).toHaveLength(6)
    expect(filterPrompts(prompts, { query: '', category: 'Personal agent', tag: 'All' })).toHaveLength(11)
    expect(filterPrompts(prompts, { query: '', category: 'All', tag: 'empirical' }).map((prompt) => prompt.id)).toEqual([
      'be-empirical',
    ])
  })

  it('moves through shelf, box-hovered, expanded, sidebar-located, and closed states', () => {
    const boxHovered = promptBoxReducer(initialPromptBoxState, {
      type: 'hover-box',
      boxId: 'author:https://x.com/poteto',
    })
    expect(boxHovered.hoveredBoxId).toBe('author:https://x.com/poteto')

    const hovered = promptBoxReducer(boxHovered, { type: 'hover', id: 'audit-agent-text' })
    expect(hovered.hoveredId).toBe('audit-agent-text')
    expect(hovered.selectedId).toBeNull()

    const expanded = promptBoxReducer(hovered, {
      type: 'select',
      id: 'audit-agent-text',
      boxId: 'author:https://x.com/poteto',
    })
    expect(expanded.selectedId).toBe('audit-agent-text')
    expect(expanded.activeBoxId).toBe('author:https://x.com/poteto')

    const sidebarOpened = promptBoxReducer(expanded, { type: 'toggle-sidebar' })
    expect(sidebarOpened.sidebarOpen).toBe(true)

    const located = promptBoxReducer(sidebarOpened, {
      type: 'locate',
      id: 'formal-verification',
      boxId: 'author:https://x.com/poteto',
    })
    expect(located.selectedId).toBe('formal-verification')
    expect(located.sidebarOpen).toBe(false)

    const closed = promptBoxReducer(located, { type: 'close' })
    expect(closed.selectedId).toBeNull()
    expect(closed.hoveredId).toBeNull()
  })
})
