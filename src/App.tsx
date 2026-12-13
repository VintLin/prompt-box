import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react'
import { ChevronLeft, ChevronRight, Github, Moon, PanelLeft, Sun } from 'lucide-react'
import { prompts } from './data/prompts'
import { PromptBox3D } from './components/PromptBox3D'
import { ExtractedPromptCard, type ExtractedCardPhase } from './components/ExtractedPromptCard'
import { PromptSidebar } from './components/PromptSidebar'
import { LanguageSelect } from './components/LanguageSelect'
import { getInitialLocale, UI_MESSAGES, type Locale } from './lib/i18n'
import {
  filterPrompts,
  findCollectionForPrompt,
  groupPromptsBySource,
  initialPromptBoxState,
  promptBoxReducer,
} from './lib/promptState'

type Theme = 'light' | 'dark'

function getInitialTheme(): Theme {
  if (typeof document === 'undefined') return 'light'
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

function App() {
  const [state, dispatch] = useReducer(promptBoxReducer, initialPromptBoxState)
  const [theme, setTheme] = useState<Theme>(getInitialTheme)
  const [locale, setLocale] = useState<Locale>(getInitialLocale)
  const [cardPhase, setCardPhase] = useState<ExtractedCardPhase>('open')
  const t = UI_MESSAGES[locale]
  const shelfRef = useRef<HTMLDivElement>(null)
  const boxItemRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const pendingBoxFlipRef = useRef<{ boxId: string; rect: DOMRect } | null>(null)
  const pullTimerRef = useRef<number>(0)
  const shelfScrollingRef = useRef(false)
  const shelfScrollTimerRef = useRef<number>(0)

  const collections = useMemo(() => groupPromptsBySource(prompts), [])
  const orderedPrompts = useMemo(() => collections.flatMap((col) => col.prompts), [collections])
  const sidebarPrompts = useMemo(
    () => filterPrompts(orderedPrompts, state.filters),
    [orderedPrompts, state.filters],
  )

  const selectedPrompt = useMemo(
    () => prompts.find((prompt) => prompt.id === state.selectedId) ?? null,
    [state.selectedId],
  )
  const selectedCollection = useMemo(
    () => findCollectionForPrompt(collections, state.selectedId),
    [collections, state.selectedId],
  )
  const selectedCardIndex = useMemo(() => {
    if (!selectedPrompt || !selectedCollection) return 0
    const idx = selectedCollection.prompts.findIndex((p) => p.id === selectedPrompt.id)
    return idx >= 0 ? idx : 0
  }, [selectedPrompt, selectedCollection])

  const isExpanded = Boolean(selectedPrompt && selectedCollection)
  const focusedBoxId = state.activeBoxId ?? state.hoveredBoxId

  useEffect(() => {
    return () => {
      if (pullTimerRef.current) window.clearTimeout(pullTimerRef.current)
      if (shelfScrollTimerRef.current) window.clearTimeout(shelfScrollTimerRef.current)
    }
  }, [])

  const captureBoxRect = useCallback((boxId: string | null) => {
    if (!boxId) return
    const el = boxItemRefs.current[boxId]
    if (!el) return
    const rect = el.getBoundingClientRect()
    if (rect.width > 0) {
      pendingBoxFlipRef.current = { boxId, rect }
    }
  }, [])

  // Smooth GPU FLIP glide for the 3D box between centered shelf <-> left expanded column
  useLayoutEffect(() => {
    const pending = pendingBoxFlipRef.current
    if (!pending) return
    pendingBoxFlipRef.current = null

    if (prefersReducedMotion()) return
    const el = boxItemRefs.current[pending.boxId]
    if (!el || typeof el.animate !== 'function') return

    const nextRect = el.getBoundingClientRect()
    if (nextRect.width <= 0) return

    const dx = pending.rect.left - nextRect.left
    const dy = pending.rect.top - nextRect.top
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return

    el.animate(
      [
        { transform: `translate(${dx}px, ${dy}px)` },
        { transform: 'translate(0px, 0px)' },
      ],
      {
        duration: 360,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    )
  }, [isExpanded])

  const getSlotRect = useCallback((): DOMRect | null => {
    if (!state.selectedId || !selectedCollection) return null
    const boxEl = boxItemRefs.current[selectedCollection.id]
    if (!boxEl) return null
    const cardEl = boxEl.querySelector(`[data-card-id="${state.selectedId}"]`)
    if (!cardEl) return null
    return cardEl.getBoundingClientRect()
  }, [state.selectedId, selectedCollection])

  const startPullOut = useCallback((boxId: string, cardId: string, viaSidebar: boolean) => {
    if (pullTimerRef.current) {
      window.clearTimeout(pullTimerRef.current)
      pullTimerRef.current = 0
    }

    // Capture current box rect before layout switches from centered -> left column
    if (!state.selectedId) {
      captureBoxRect(boxId)
    }

    const boxEl = boxItemRefs.current[boxId]
    const cardEl = boxEl?.querySelector(`[data-card-id="${cardId}"]`)
    const canAnimatePull =
      Boolean(cardEl && cardEl.getBoundingClientRect().width > 0) &&
      typeof Element !== 'undefined' &&
      typeof Element.prototype.animate === 'function' &&
      !prefersReducedMotion()

    if (viaSidebar) {
      dispatch({ type: 'locate', id: cardId, boxId })
    } else {
      dispatch({ type: 'select', id: cardId, boxId })
    }

    if (canAnimatePull) {
      setCardPhase('pulling')
      pullTimerRef.current = window.setTimeout(() => {
        setCardPhase('open')
        pullTimerRef.current = 0
      }, 135)
    } else {
      setCardPhase('open')
    }
  }, [state.selectedId, captureBoxRect])

  const requestClose = useCallback(() => {
    if (!state.selectedId || cardPhase === 'returning') return
    if (pullTimerRef.current) {
      window.clearTimeout(pullTimerRef.current)
      pullTimerRef.current = 0
    }
    setCardPhase('returning')
  }, [state.selectedId, cardPhase])

  const handleReturnComplete = useCallback(() => {
    if (selectedCollection) {
      captureBoxRect(selectedCollection.id)
    }
    dispatch({ type: 'close' })
    setCardPhase('open')
  }, [selectedCollection, captureBoxRect])

  function handleLocaleChange(next: Locale) {
    setLocale(next)
    if (typeof document !== 'undefined') {
      document.documentElement.lang = next
    }
    try {
      localStorage.setItem('promptbox:locale', next)
    } catch {}
  }

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale
    }
  }, [locale])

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
        if (state.sidebarOpen) {
          dispatch({ type: 'set-sidebar', open: false })
        } else if (state.selectedId !== null) {
          requestClose()
        } else if (state.activeBoxId !== null) {
          dispatch({ type: 'activate-box', boxId: null })
        }
      } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        dispatch({ type: 'set-sidebar', open: true })
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [state.sidebarOpen, state.selectedId, state.activeBoxId, requestClose])

  function handleBackdropClick(event: React.MouseEvent<HTMLElement>) {
    if (event.target !== event.currentTarget) return
    if (state.selectedId !== null) {
      requestClose()
    } else if (state.activeBoxId !== null) {
      dispatch({ type: 'activate-box', boxId: null })
    }
  }

  function handleLocatePrompt(promptId: string) {
    const col = findCollectionForPrompt(collections, promptId)
    if (!col) return
    startPullOut(col.id, promptId, true)
  }

  function scrollShelf(dir: -1 | 1) {
    const el = shelfRef.current
    if (!el) return
    el.scrollBy({ left: dir * 360, behavior: 'smooth' })
  }

  function handleShelfScroll() {
    shelfScrollingRef.current = true
    if (shelfScrollTimerRef.current) window.clearTimeout(shelfScrollTimerRef.current)
    shelfScrollTimerRef.current = window.setTimeout(() => {
      shelfScrollingRef.current = false
      shelfScrollTimerRef.current = 0
    }, 180)
  }

  function handleBoxHover(boxId: string | null) {
    if (boxId !== null && shelfScrollingRef.current) return
    dispatch({ type: 'hover-box', boxId })
  }

  function handleWorkspaceWheel(event: React.WheelEvent<HTMLElement>) {
    if (isExpanded || focusedBoxId) return
    const el = shelfRef.current
    if (!el || el.scrollWidth <= el.clientWidth) return

    const insideShelf = el.contains(event.target as Node)
    const isHorizontalGesture = Math.abs(event.deltaX) >= Math.abs(event.deltaY)

    // Let native browser momentum scroll handle horizontal gestures already inside the shelf
    if (insideShelf && isHorizontalGesture) return

    const delta = isHorizontalGesture ? event.deltaX : event.deltaY
    if (Math.abs(delta) < 1) return
    el.scrollLeft += delta
  }

  const pullingCardId = cardPhase === 'pulling' ? state.selectedId : null
  const extractedCardId = cardPhase === 'open' ? state.selectedId : null

  return (
    <div className="app-root" onClick={handleBackdropClick}>
      <header className="topbar">
        <div className="topbar__inner">
          <div className="topbar__left">
            <button
              type="button"
              onClick={() => dispatch({ type: 'toggle-sidebar' })}
              aria-label={state.sidebarOpen ? t.closeDirectory : t.openDirectory}
              aria-expanded={state.sidebarOpen}
              className={`topbar__icon-btn ${state.sidebarOpen ? 'topbar__icon-btn--active' : ''}`}
            >
              <PanelLeft size={14} strokeWidth={1.6} />
            </button>

            <nav aria-label="Breadcrumb" className="topbar__nav">
              <a href="https://vintlin.com/" className="topbar__parent">
                vintlin.com
              </a>
              <span aria-hidden="true" className="topbar__slash">
                /
              </span>
              <a href="./" className="topbar__app">
                PromptBox
              </a>
            </nav>
          </div>

          <div className="topbar__actions">
            <LanguageSelect locale={locale} onChange={handleLocaleChange} />
            <a
              href="https://github.com/VintLin/prompt-box"
              target="_blank"
              rel="noreferrer"
              aria-label={t.githubRepo}
              className="topbar__icon-btn"
            >
              <Github size={14} strokeWidth={1.5} />
            </a>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? t.switchToLight : t.switchToDark}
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

      {/* Floating left directory sidebar (overlay — never squeezes main stage) */}
      <PromptSidebar
        open={state.sidebarOpen}
        locale={locale}
        query={state.filters.query}
        prompts={sidebarPrompts}
        totalCount={prompts.length}
        selectedId={state.selectedId}
        onQueryChange={(query) => dispatch({ type: 'set-query', query })}
        onLocate={handleLocatePrompt}
        onClose={() => dispatch({ type: 'set-sidebar', open: false })}
      />

      <main
        className={`workspace ${isExpanded ? 'workspace--expanded' : 'workspace--centered'}`}
        onClick={handleBackdropClick}
        onWheel={handleWorkspaceWheel}
      >
        <section
          className={`collection-stage ${isExpanded ? 'collection-stage--expanded' : ''}`}
          aria-label={t.promptCollectionBox}
          onClick={handleBackdropClick}
        >
          {/* Single continuously mounted archive shelf so PromptBox3D never remounts */}
          <div
            className={`box-shelf-wrap ${isExpanded ? 'box-shelf-wrap--expanded' : ''}`}
            onClick={handleBackdropClick}
          >
            {collections.length > 1 && !focusedBoxId && !isExpanded && (
              <button
                type="button"
                className="topbar__icon-btn box-shelf__arrow box-shelf__arrow--left"
                onClick={() => scrollShelf(-1)}
                aria-label={t.scrollBoxesLeft}
              >
                <ChevronLeft size={14} strokeWidth={1.6} />
              </button>
            )}

            <div
              ref={shelfRef}
              className={`box-shelf ${isExpanded ? 'box-shelf--expanded' : ''}`}
              role="region"
              aria-label={t.archiveBoxShelf}
              onScroll={handleShelfScroll}
              onClick={handleBackdropClick}
            >
              {collections.map((collection) => {
                const isSelectedBox = selectedCollection?.id === collection.id
                const isFocused = isExpanded ? isSelectedBox : focusedBoxId === collection.id
                const isHidden = isExpanded ? !isSelectedBox : focusedBoxId !== null && !isFocused

                return (
                  <div
                    key={collection.id}
                    ref={(node) => {
                      boxItemRefs.current[collection.id] = node
                    }}
                    className={`box-shelf__item ${isFocused ? 'box-shelf__item--focused' : ''} ${isExpanded && !isSelectedBox ? 'box-shelf__item--collapsed' : ''}`}
                  >
                    <PromptBox3D
                      collectionId={collection.id}
                      boxTitle={collection.title}
                      boxSubtitle={collection.subtitle}
                      prompts={collection.prompts}
                      locale={locale}
                      isAngled={isFocused}
                      isHidden={isHidden}
                      hoveredId={isFocused ? state.hoveredId : null}
                      selectedId={isSelectedBox ? state.selectedId : null}
                      pullingCardId={isSelectedBox ? pullingCardId : null}
                      extractedCardId={isSelectedBox ? extractedCardId : null}
                      onBoxHover={handleBoxHover}
                      onBoxActivate={(boxId) => dispatch({ type: 'activate-box', boxId })}
                      onHover={(id) => dispatch({ type: 'hover', id })}
                      onSelect={(id) => startPullOut(collection.id, id, false)}
                    />
                  </div>
                )
              })}
            </div>

            {collections.length > 1 && !focusedBoxId && !isExpanded && (
              <button
                type="button"
                className="topbar__icon-btn box-shelf__arrow box-shelf__arrow--right"
                onClick={() => scrollShelf(1)}
                aria-label={t.scrollBoxesRight}
              >
                <ChevronRight size={14} strokeWidth={1.6} />
              </button>
            )}
          </div>

          {selectedPrompt && selectedCollection && (
            <div className="detail-column">
              <ExtractedPromptCard
                prompt={selectedPrompt}
                cardIndex={selectedCardIndex}
                locale={locale}
                phase={cardPhase}
                getSlotRect={getSlotRect}
                onClose={requestClose}
                onReturnComplete={handleReturnComplete}
              />
            </div>
          )}
        </section>
      </main>
    </div>
  )
}

export default App
