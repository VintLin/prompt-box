import { useEffect, useRef } from 'react'
import { Search, X } from 'lucide-react'
import type { PromptCard, PromptCategory } from '../data/prompts'
import { getLocalizedPrompt, UI_MESSAGES, type Locale } from '../lib/i18n'

const CATEGORY_ACCENT: Record<PromptCategory, 'blue' | 'amber' | 'emerald' | 'rose' | 'violet'> = {
  Repository: 'blue',
  Evidence: 'emerald',
  Vocabulary: 'violet',
  'Personal agent': 'amber',
  Automation: 'rose',
}

type PromptSidebarProps = {
  open: boolean
  locale: Locale
  query: string
  prompts: PromptCard[]
  totalCount: number
  selectedId: string | null
  onQueryChange: (query: string) => void
  onLocate: (promptId: string) => void
  onClose: () => void
}

export function PromptSidebar({
  open,
  locale,
  query,
  prompts,
  totalCount,
  selectedId,
  onQueryChange,
  onLocate,
  onClose,
}: PromptSidebarProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const t = UI_MESSAGES[locale]

  useEffect(() => {
    if (!open) return
    const frame = window.requestAnimationFrame(() => inputRef.current?.focus())
    return () => window.cancelAnimationFrame(frame)
  }, [open])

  if (!open) return null

  return (
    <>
      <div
        className="sidebar-backdrop"
        aria-hidden="true"
        onClick={(e) => {
          e.stopPropagation()
          onClose()
        }}
      />
      <aside
        className="sidebar-drawer ds-frame"
        aria-label={t.promptDirectory}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sidebar-drawer__header">
          <span className="ds-section-label">
            {t.indexPrefix} · {String(prompts.length).padStart(2, '0')} /{' '}
            {String(totalCount).padStart(2, '0')}
          </span>
          <button
            type="button"
            className="topbar__icon-btn"
            onClick={onClose}
            aria-label={t.closeDirectory}
          >
            <X size={14} strokeWidth={1.6} />
          </button>
        </div>

        <div className="sidebar-drawer__search">
          <div className="search-wrap">
            <Search size={15} strokeWidth={1.6} className="search-wrap__icon" aria-hidden="true" />
            <input
              ref={inputRef}
              className="ds-input search-wrap__input"
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              placeholder={t.searchPlaceholder}
              aria-label={t.searchAriaLabel}
            />
            {query ? (
              <button
                type="button"
                className="sidebar-search__clear"
                onClick={() => onQueryChange('')}
                aria-label={t.clearSearch}
              >
                <X size={12} strokeWidth={1.6} />
              </button>
            ) : (
              <span className="search-wrap__kbd" aria-hidden="true">
                ⌘K
              </span>
            )}
          </div>
        </div>

        <div className="sidebar-drawer__list" role="list">
          {prompts.length > 0 ? (
            prompts.map((prompt, idx) => {
              const isSelected = prompt.id === selectedId
              const tone = CATEGORY_ACCENT[prompt.category]
              const localized = getLocalizedPrompt(prompt, locale)
              return (
                <button
                  key={prompt.id}
                  type="button"
                  role="listitem"
                  aria-current={isSelected ? 'true' : undefined}
                  className={`sidebar-item ${isSelected ? 'sidebar-item--active' : ''}`}
                  onClick={() => onLocate(prompt.id)}
                >
                  <div className="sidebar-item__top">
                    <span className="sidebar-item__title">
                      <span className="sidebar-item__idx">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      {localized.title}
                    </span>
                    <span className={`category-badge category-badge--${tone}`}>
                      {localized.categoryLabel}
                    </span>
                  </div>
                  <div className="sidebar-item__author">
                    <span>{prompt.author.name}</span>
                    <span className="sidebar-item__handle">{prompt.author.handle}</span>
                  </div>
                  <p className="sidebar-item__summary">{localized.summary}</p>
                </button>
              )
            })
          ) : (
            <div className="sidebar-drawer__empty">{t.emptySearch(query)}</div>
          )}
        </div>
      </aside>
    </>
  )
}
