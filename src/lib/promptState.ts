import { featuredAuthorOrder, type PromptCard } from '../data/prompts'

export type PromptFilters = {
  query: string
  category: string
  tag: string
}

export type PromptCollection = {
  id: string
  title: string
  subtitle: string
  sourceType: 'author' | 'site'
  profileUrl: string
  prompts: PromptCard[]
}

export type PromptBoxState = {
  filters: PromptFilters
  hoveredBoxId: string | null
  activeBoxId: string | null
  hoveredId: string | null
  selectedId: string | null
  sidebarOpen: boolean
}

export type PromptBoxAction =
  | { type: 'set-query'; query: string }
  | { type: 'set-category'; category: string }
  | { type: 'set-tag'; tag: string }
  | { type: 'hover-box'; boxId: string | null }
  | { type: 'activate-box'; boxId: string | null }
  | { type: 'hover'; id: string | null }
  | { type: 'select'; id: string; boxId?: string }
  | { type: 'locate'; id: string; boxId: string }
  | { type: 'close' }
  | { type: 'toggle-sidebar' }
  | { type: 'set-sidebar'; open: boolean }

export const initialPromptBoxState: PromptBoxState = {
  filters: { query: '', category: 'All', tag: 'All' },
  hoveredBoxId: null,
  activeBoxId: null,
  hoveredId: null,
  selectedId: null,
  sidebarOpen: false,
}

export function promptBoxReducer(state: PromptBoxState, action: PromptBoxAction): PromptBoxState {
  switch (action.type) {
    case 'set-query':
      return { ...state, filters: { ...state.filters, query: action.query } }
    case 'set-category':
      return { ...state, filters: { ...state.filters, category: action.category } }
    case 'set-tag':
      return { ...state, filters: { ...state.filters, tag: action.tag } }
    case 'hover-box':
      return {
        ...state,
        hoveredBoxId: action.boxId,
        hoveredId: action.boxId === null && state.activeBoxId === null ? null : state.hoveredId,
      }
    case 'activate-box':
      return {
        ...state,
        activeBoxId: action.boxId,
        hoveredBoxId: action.boxId,
        selectedId: action.boxId === state.activeBoxId ? state.selectedId : null,
        hoveredId: action.boxId === state.activeBoxId ? state.hoveredId : null,
      }
    case 'hover':
      return { ...state, hoveredId: action.id }
    case 'select':
      return {
        ...state,
        activeBoxId: action.boxId ?? state.activeBoxId ?? state.hoveredBoxId,
        selectedId: action.id,
        hoveredId: action.id,
      }
    case 'locate':
      return {
        ...state,
        activeBoxId: action.boxId,
        hoveredBoxId: action.boxId,
        selectedId: action.id,
        hoveredId: action.id,
        sidebarOpen: false,
      }
    case 'close':
      return {
        ...state,
        selectedId: null,
        hoveredId: null,
      }
    case 'toggle-sidebar':
      return { ...state, sidebarOpen: !state.sidebarOpen }
    case 'set-sidebar':
      return { ...state, sidebarOpen: action.open }
  }
}

export function filterPrompts(prompts: readonly PromptCard[], filters: PromptFilters): PromptCard[] {
  const query = filters.query.trim().toLowerCase()

  return prompts.filter((prompt) => {
    const matchesCategory = filters.category === 'All' || prompt.category === filters.category
    const matchesTag = filters.tag === 'All' || prompt.tags.includes(filters.tag)
    const translatedText = prompt.translations
      ? Object.values(prompt.translations).flatMap((tr) =>
          tr ? [tr.title, tr.summary, tr.prompt, ...tr.tags] : [],
        )
      : []
    const searchable = [
      prompt.title,
      prompt.summary,
      prompt.prompt,
      prompt.category,
      prompt.author.name,
      prompt.author.handle,
      ...prompt.tags,
      ...translatedText,
    ]
      .join(' ')
      .toLowerCase()
    const matchesQuery = query.length === 0 || searchable.includes(query)

    return matchesCategory && matchesTag && matchesQuery
  })
}

function getSourceGroupMeta(prompt: PromptCard): {
  id: string
  title: string
  subtitle: string
  sourceType: 'author' | 'site'
  profileUrl: string
} {
  const handle = prompt.author.handle.trim()
  const name = prompt.author.name.trim()

  if (name || handle) {
    const key = (prompt.author.profileUrl || handle || name).toLowerCase()
    return {
      id: `author:${key}`,
      title: name || handle,
      subtitle: handle || name,
      sourceType: 'author',
      profileUrl: prompt.author.profileUrl || prompt.sourceUrl,
    }
  }

  try {
    const url = new URL(prompt.sourceUrl)
    const host = url.hostname.replace(/^www\./, '')
    return {
      id: `site:${host.toLowerCase()}`,
      title: host,
      subtitle: url.origin,
      sourceType: 'site',
      profileUrl: url.origin,
    }
  } catch {
    return {
      id: 'site:archive',
      title: 'Archive',
      subtitle: 'Prompts',
      sourceType: 'site',
      profileUrl: prompt.sourceUrl,
    }
  }
}

export function groupPromptsBySource(
  prompts: readonly PromptCard[],
  priorityHandles: readonly string[] = featuredAuthorOrder,
): PromptCollection[] {
  const map = new Map<string, PromptCollection>()

  for (const prompt of prompts) {
    const meta = getSourceGroupMeta(prompt)
    const existing = map.get(meta.id)
    if (existing) {
      existing.prompts.push(prompt)
    } else {
      map.set(meta.id, {
        ...meta,
        prompts: [prompt],
      })
    }
  }

  const priorityRank = new Map<string, number>()
  priorityHandles.forEach((handle, index) => {
    priorityRank.set(handle.trim().toLowerCase(), index)
  })

  const getRank = (col: PromptCollection): number => {
    const subKey = col.subtitle.trim().toLowerCase()
    const titleKey = col.title.trim().toLowerCase()
    return priorityRank.get(subKey) ?? priorityRank.get(titleKey) ?? Number.POSITIVE_INFINITY
  }

  const getLatestDate = (col: PromptCollection): string => {
    let latest = ''
    for (const p of col.prompts) {
      if (p.date > latest) latest = p.date
    }
    return latest
  }

  return Array.from(map.values()).sort((a, b) => {
    const rankDiff = getRank(a) - getRank(b)
    if (rankDiff !== 0) return rankDiff

    const countDiff = b.prompts.length - a.prompts.length
    if (countDiff !== 0) return countDiff

    const dateDiff = getLatestDate(b).localeCompare(getLatestDate(a))
    if (dateDiff !== 0) return dateDiff

    return a.title.localeCompare(b.title)
  })
}

export function findCollectionForPrompt(
  collections: readonly PromptCollection[],
  promptId: string | null,
): PromptCollection | null {
  if (!promptId) return null
  return collections.find((col) => col.prompts.some((p) => p.id === promptId)) ?? null
}
