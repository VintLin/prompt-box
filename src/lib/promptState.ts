import type { PromptCard } from '../data/prompts'

export type PromptFilters = {
  query: string
  category: string
  tag: string
}

export type PromptBoxState = {
  filters: PromptFilters
  hoveredId: string | null
  selectedId: string | null
}

export type PromptBoxAction =
  | { type: 'set-query'; query: string }
  | { type: 'set-category'; category: string }
  | { type: 'set-tag'; tag: string }
  | { type: 'hover'; id: string | null }
  | { type: 'select'; id: string }
  | { type: 'close' }

export const initialPromptBoxState: PromptBoxState = {
  filters: { query: '', category: 'All', tag: 'All' },
  hoveredId: null,
  selectedId: null,
}

export function promptBoxReducer(state: PromptBoxState, action: PromptBoxAction): PromptBoxState {
  switch (action.type) {
    case 'set-query':
      return { ...state, filters: { ...state.filters, query: action.query } }
    case 'set-category':
      return { ...state, filters: { ...state.filters, category: action.category } }
    case 'set-tag':
      return { ...state, filters: { ...state.filters, tag: action.tag } }
    case 'hover':
      return { ...state, hoveredId: action.id }
    case 'select':
      return { ...state, selectedId: action.id, hoveredId: action.id }
    case 'close':
      return { ...state, selectedId: null, hoveredId: null }
  }
}

export function filterPrompts(prompts: readonly PromptCard[], filters: PromptFilters): PromptCard[] {
  const query = filters.query.trim().toLowerCase()

  return prompts.filter((prompt) => {
    const matchesCategory = filters.category === 'All' || prompt.category === filters.category
    const matchesTag = filters.tag === 'All' || prompt.tags.includes(filters.tag)
    const searchable = [prompt.title, prompt.summary, prompt.prompt, prompt.category, ...prompt.tags]
      .join(' ')
      .toLowerCase()
    const matchesQuery = query.length === 0 || searchable.includes(query)

    return matchesCategory && matchesTag && matchesQuery
  })
}
