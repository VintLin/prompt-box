import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import {
  Check,
  ChevronDown,
  Clipboard,
  Github,
  Moon,
  Search,
  Sun,
  X,
} from 'lucide-react'
import {
  promptCategories,
  promptTags,
  prompts,
  type PromptCard,
  type PromptCategory,
} from './data/prompts'
import { PromptBox3D } from './components/PromptBox3D'
import { filterPrompts, initialPromptBoxState, promptBoxReducer } from './lib/promptState'

type Theme = 'light' | 'dark'

const CATEGORY_ACCENT: Record<PromptCategory, 'blue' | 'amber' | 'emerald' | 'rose' | 'violet'> = {
  Repository: 'blue',
  Evidence: 'emerald',
  Vocabulary: 'violet',
  'Personal agent': 'amber',
  Automation: 'rose',
}

function getInitialTheme(): Theme {
  if (typeof document === 'undefined') return 'light'
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}

function CategoryBadge({ category }: { category: PromptCategory }) {
  const tone = CATEGORY_ACCENT[category]
  return <span className={`category-badge category-badge--${tone}`}>{category}</span>
}

function Avatar({ author }: { author: PromptCard['author'] }) {
  const [imageFailed, setImageFailed] = useState(false)

  return (
    <span className="avatar" aria-hidden="true">
      {author.avatarUrl && !imageFailed ? (
        <img src={author.avatarUrl} alt="" onError={() => setImageFailed(true)} />
      ) : (
        author.initials
      )}
    </span>
  )
}

function CopyButton({ prompt }: { prompt: PromptCard }) {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    setCopied(false)
  }, [prompt.id])

  async function copyPrompt() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(prompt.prompt)
      }
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  return (
    <button className="ds-btn-primary" style={{ width: '100%' }} type="button" onClick={copyPrompt}>
      {copied ? <Check size={15} strokeWidth={1.6} /> : <Clipboard size={15} strokeWidth={1.6} />}
      <span>{copied ? 'Copied' : 'Copy prompt'}</span>
    </button>
  )
}

function DetailPanel({ prompt, onClose }: { prompt: PromptCard; onClose: () => void }) {
  return (
    <article className="ds-frame detail-card" aria-label={`${prompt.title} full prompt`}>
      <div className="detail-card__topline">
        <span className="ds-section-label">FILE / {prompt.id}</span>
        <button
          className="topbar__icon-btn"
          type="button"
          onClick={onClose}
          aria-label="Close prompt details"
        >
          <X size={14} strokeWidth={1.6} />
        </button>
      </div>

      <div className="detail-card__row detail-card__header">
        <div className="detail-card__meta-line">
          <span className="ds-section-label">{prompt.date}</span>
          <CategoryBadge category={prompt.category} />
        </div>
        <h2 className="detail-card__title">{prompt.title}</h2>
        <p className="detail-card__summary">{prompt.summary}</p>
      </div>

      <div className="detail-card__row detail-card__author-row">
        <a
          className="author-link"
          href={prompt.author.profileUrl}
          target="_blank"
          rel="noreferrer"
        >
          <Avatar author={prompt.author} />
          <span className="author-link__meta">
            <span className="author-link__name ds-link ds-link-external">{prompt.author.name}</span>
            <span className="author-link__handle">{prompt.author.handle}</span>
          </span>
        </a>
        <a
          className="ds-link ds-link-external"
          style={{ fontSize: '0.8125rem' }}
          href={prompt.sourceUrl}
          target="_blank"
          rel="noreferrer"
        >
          View source
        </a>
      </div>

      <div className="detail-card__row">
        <div className="prompt-content__header">
          <span className="ds-section-label">Full prompt</span>
          <span className="ds-section-label">{prompt.prompt.length} chars</span>
        </div>
        <pre className="prompt-content__pre">{prompt.prompt}</pre>
      </div>

      {prompt.translatedPrompt && (
        <div className="detail-card__row">
          <details className="translation">
            <summary>
              <span>中文说明</span>
              <ChevronDown size={14} strokeWidth={1.6} />
            </summary>
            <p className="translation__body">{prompt.translatedPrompt}</p>
          </details>
        </div>
      )}

      <div className="detail-card__row action-bar">
        <CopyButton prompt={prompt} />
        <div className="action-bar__meta">
          <span className="action-bar__tags">{prompt.tags.map((tag) => `#${tag}`).join('  ')}</span>
          <button
            className="ds-btn-ghost action-bar__esc"
            data-variant="bordered"
            type="button"
            onClick={onClose}
          >
            Esc
          </button>
        </div>
      </div>
    </article>
  )
}

function App() {
  const [state, dispatch] = useReducer(promptBoxReducer, initialPromptBoxState)
  const [theme, setTheme] = useState<Theme>(getInitialTheme)
  const [searchOpen, setSearchOpen] = useState(false)
  const [showTags, setShowTags] = useState(false)
  const searchInputRef = useRef<HTMLInputElement>(null)

  const visiblePrompts = useMemo(() => filterPrompts(prompts, state.filters), [state.filters])
  const selectedPrompt = prompts.find((prompt) => prompt.id === state.selectedId) ?? null

  const hasActiveFilter =
    state.filters.query.trim().length > 0 ||
    state.filters.category !== 'All' ||
    state.filters.tag !== 'All'

  // When a card is expanded, search & filter panel lives directly above the detail panel (right column).
  // In default 3D-only view, it only appears when explicitly toggled or actively filtering.
  const showStandaloneFilter = !selectedPrompt && (searchOpen || hasActiveFilter)

  const filterPanelNode = (
    <section className="ds-frame filter-panel" aria-label="Prompt filters">
      <div className="filter-panel__row">
        <div className="search-wrap">
          <Search size={15} strokeWidth={1.6} className="search-wrap__icon" aria-hidden="true" />
          <input
            ref={searchInputRef}
            className="ds-input search-wrap__input"
            value={state.filters.query}
            onChange={(event) => dispatch({ type: 'set-query', query: event.target.value })}
            placeholder="Search title, prompt text, or tag..."
            aria-label="Search prompts"
          />
          <span className="search-wrap__kbd" aria-hidden="true">⌘K</span>
        </div>
        <button
          type="button"
          className="ds-btn-ghost"
          data-variant="bordered"
          onClick={() => setShowTags((open) => !open)}
          aria-expanded={showTags}
        >
          Tags
        </button>
        {hasActiveFilter && (
          <button
            type="button"
            className="ds-btn-ghost"
            onClick={() => {
              dispatch({ type: 'set-query', query: '' })
              dispatch({ type: 'set-category', category: 'All' })
              dispatch({ type: 'set-tag', tag: 'All' })
            }}
          >
            Clear
          </button>
        )}
      </div>

      <div className="filter-panel__row">
        <span className="ds-section-label filter-row-label">Group</span>
        <div className="filter-choices" role="radiogroup" aria-label="Category filter">
          {promptCategories.map((category) => {
            const selected = state.filters.category === category
            return (
              <label key={category} className="ds-choice" data-selected={selected}>
                <input
                  type="radio"
                  name="category"
                  value={category}
                  checked={selected}
                  onChange={() => dispatch({ type: 'set-category', category })}
                  className="sr-only"
                />
                <span>{category}</span>
              </label>
            )
          })}
        </div>
      </div>

      {showTags && (
        <div className="filter-panel__row">
          <span className="ds-section-label filter-row-label">Tag</span>
          <div className="filter-choices" role="radiogroup" aria-label="Tag filter">
            {promptTags.map((tag) => {
              const selected = state.filters.tag === tag
              return (
                <label key={tag} className="ds-choice" data-selected={selected}>
                  <input
                    type="radio"
                    name="tag"
                    value={tag}
                    checked={selected}
                    onChange={() => dispatch({ type: 'set-tag', tag })}
                    className="sr-only"
                  />
                  <span>{tag === 'All' ? 'All' : `#${tag}`}</span>
                </label>
              )
            })}
          </div>
        </div>
      )}
    </section>
  )

  function toggleTheme() {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    document.documentElement.dataset.theme = next
    document.documentElement.classList.toggle('dark', next === 'dark')
    try {
      localStorage.setItem('promptbox:theme', next)
    } catch {}
  }

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        if (state.selectedId !== null) {
          dispatch({ type: 'close' })
        } else if (searchOpen) {
          setSearchOpen(false)
        }
      } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen(true)
        window.requestAnimationFrame(() => searchInputRef.current?.focus())
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [state.selectedId, searchOpen])

  function handleBackdropClick(event: React.MouseEvent<HTMLElement>) {
    if (event.target === event.currentTarget && state.selectedId !== null) {
      dispatch({ type: 'close' })
    }
  }

  return (
    <div className="app-root" onClick={handleBackdropClick}>
      <header className="topbar">
        <div className="topbar__inner">
          <nav aria-label="Breadcrumb" className="topbar__nav">
            <a href="https://vintlin.com/" className="topbar__parent">
              vintlin.com
            </a>
            <span aria-hidden="true" className="topbar__slash">/</span>
            <a href="./" className="topbar__app">
              PromptBox
            </a>
          </nav>

          <div className="topbar__actions">
            {!selectedPrompt && (
              <button
                type="button"
                onClick={() => {
                  setSearchOpen((open) => {
                    const next = !open
                    if (next) window.requestAnimationFrame(() => searchInputRef.current?.focus())
                    return next
                  })
                }}
                aria-label={searchOpen ? 'Hide search and filters' : 'Show search and filters'}
                aria-expanded={showStandaloneFilter}
                className={`topbar__icon-btn ${searchOpen || hasActiveFilter ? 'topbar__icon-btn--active' : ''}`}
              >
                <Search size={14} strokeWidth={1.5} />
              </button>
            )}
            <a
              href="https://github.com/VintLin/prompt-box"
              target="_blank"
              rel="noreferrer"
              aria-label="GitHub repository"
              className="topbar__icon-btn"
            >
              <Github size={14} strokeWidth={1.5} />
            </a>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="topbar__icon-btn"
            >
              {theme === 'dark' ? (
                <Sun size={14} strokeWidth={1.5} />
              ) : (
                <Moon size={14} strokeWidth={1.5} />
              )}
            </button>
          </div>
        </div>
      </header>

      <main
        className={`workspace ${!selectedPrompt && !showStandaloneFilter ? 'workspace--centered' : ''}`}
        onClick={handleBackdropClick}
      >
        {showStandaloneFilter && <div className="standalone-filter">{filterPanelNode}</div>}

        <section
          className={`collection-stage ${selectedPrompt ? 'collection-stage--expanded' : ''}`}
          aria-label="Prompt collection box"
          onClick={handleBackdropClick}
        >
          <div className="collection-box-wrap">
            <PromptBox3D
              prompts={visiblePrompts}
              totalCount={prompts.length}
              hoveredId={state.hoveredId}
              selectedId={state.selectedId}
              onHover={(id) => dispatch({ type: 'hover', id })}
              onSelect={(id) => dispatch({ type: 'select', id })}
            />
          </div>

          {selectedPrompt && (
            <div className="detail-column">
              {filterPanelNode}
              <DetailPanel prompt={selectedPrompt} onClose={() => dispatch({ type: 'close' })} />
            </div>
          )}
        </section>
      </main>
    </div>
  )
}

export default App
