import { describe, expect, it } from 'vitest'
import { isPromptCard, prompts } from '../data/prompts'
import { filterPrompts, initialPromptBoxState, promptBoxReducer } from './promptState'

describe('prompt data and box state', () => {
  it('contains complete source and author fields for every seed card', () => {
    expect(prompts).toHaveLength(22)
    expect(prompts.every((prompt) => isPromptCard(prompt))).toBe(true)
    expect(prompts.every((prompt) => prompt.sourceUrl.startsWith('https://x.com/poteto/status/'))).toBe(true)
    expect(prompts.every((prompt) => prompt.author.profileUrl === 'https://x.com/poteto')).toBe(true)
    expect(prompts.every((prompt) => prompt.author.initials === 'LT')).toBe(true)
    expect(prompts.every((prompt) => prompt.tags.length > 0)).toBe(true)
  })

  it('filters by query, category, and tag', () => {
    expect(
      filterPrompts(prompts, { query: 'state machine', category: 'All', tag: 'All' }).map((prompt) => prompt.id),
    ).toEqual(['formal-verification'])
    expect(filterPrompts(prompts, { query: '', category: 'Automation', tag: 'All' })).toHaveLength(4)
    expect(filterPrompts(prompts, { query: '', category: 'Personal agent', tag: 'All' })).toHaveLength(5)
    expect(filterPrompts(prompts, { query: '', category: 'All', tag: 'empirical' }).map((prompt) => prompt.id)).toEqual([
      'be-empirical',
    ])
  })

  it('moves through centered, hovered, expanded, switched, and closed states', () => {
    const hovered = promptBoxReducer(initialPromptBoxState, { type: 'hover', id: 'audit-agent-text' })
    expect(hovered.hoveredId).toBe('audit-agent-text')
    expect(hovered.selectedId).toBeNull()

    const expanded = promptBoxReducer(hovered, { type: 'select', id: 'audit-agent-text' })
    expect(expanded.selectedId).toBe('audit-agent-text')
    expect(expanded.hoveredId).toBe('audit-agent-text')

    const switched = promptBoxReducer(expanded, { type: 'select', id: 'formal-verification' })
    expect(switched.selectedId).toBe('formal-verification')

    const closed = promptBoxReducer(switched, { type: 'close' })
    expect(closed.selectedId).toBeNull()
    expect(closed.hoveredId).toBeNull()
  })
})
