import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Check, Clipboard, X } from 'lucide-react'
import type { PromptCard, PromptCategory } from '../data/prompts'
import { clamp } from '../lib/hairlineKernel'
import { getLocaleLabel, getLocalizedPrompt, UI_MESSAGES, type Locale } from '../lib/i18n'

const CATEGORY_ACCENT: Record<PromptCategory, 'blue' | 'amber' | 'emerald' | 'rose' | 'violet'> = {
  Repository: 'blue',
  Evidence: 'emerald',
  Vocabulary: 'violet',
  'Personal agent': 'amber',
  Automation: 'rose',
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

function CopyIconButton({
  promptId,
  textToCopy,
  locale,
}: {
  promptId: string
  textToCopy: string
  locale: Locale
}) {
  const [copied, setCopied] = useState(false)
  const t = UI_MESSAGES[locale]

  useEffect(() => {
    setCopied(false)
  }, [promptId, textToCopy])

  async function copyPrompt() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(textToCopy)
      }
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  return (
    <button
      className={`topbar__icon-btn ${copied ? 'topbar__icon-btn--active' : ''}`}
      type="button"
      onClick={copyPrompt}
      aria-label={copied ? t.copied : t.copyPrompt}
      title={copied ? t.copied : t.copyPrompt}
    >
      {copied ? <Check size={14} strokeWidth={1.6} /> : <Clipboard size={14} strokeWidth={1.6} />}
    </button>
  )
}

export type ExtractedCardPhase = 'pulling' | 'open' | 'returning'

type ExtractedPromptCardProps = {
  prompt: PromptCard
  cardIndex: number
  locale: Locale
  phase: ExtractedCardPhase
  getSlotRect: () => DOMRect | null
  onClose: () => void
  onReturnComplete: () => void
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

export function ExtractedPromptCard({
  prompt,
  cardIndex,
  locale,
  phase,
  getSlotRect,
  onClose,
  onReturnComplete,
}: ExtractedPromptCardProps) {
  const tone = CATEGORY_ACCENT[prompt.category]
  const indexLabel = String(cardIndex + 1).padStart(2, '0')
  const t = UI_MESSAGES[locale]
  const localized = getLocalizedPrompt(prompt, locale)
  const showLangToggle = locale !== prompt.originalLanguage
  const [contentMode, setContentMode] = useState<'original' | 'translated'>('translated')
  const cardRef = useRef<HTMLElement>(null)
  const animRef = useRef<Animation | null>(null)

  useEffect(() => {
    setContentMode('translated')
  }, [prompt.id, locale])

  const activePromptText =
    showLangToggle && contentMode === 'translated' ? localized.prompt : localized.originalPrompt

  useLayoutEffect(() => {
    const el = cardRef.current
    if (!el) return

    if (animRef.current) {
      animRef.current.cancel()
      animRef.current = null
    }

    if (phase === 'pulling') {
      return
    }

    const canAnimate = typeof el.animate === 'function' && !prefersReducedMotion()

    if (phase === 'open') {
      if (!canAnimate) return
      const fromRect = getSlotRect()
      const toRect = el.getBoundingClientRect()
      if (!fromRect || fromRect.width <= 0 || toRect.width <= 0) return

      const dx = fromRect.left + fromRect.width / 2 - (toRect.left + toRect.width / 2)
      const dy = fromRect.top + fromRect.height / 2 - (toRect.top + toRect.height / 2)
      const sx = clamp(fromRect.width / toRect.width, 0.28, 1)
      const sy = clamp(fromRect.height / toRect.height, 0.22, 1)

      animRef.current = el.animate(
        [
          {
            transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`,
            opacity: 0.78,
          },
          {
            transform: 'translate(0px, 0px) scale(1, 1)',
            opacity: 1,
          },
        ],
        {
          duration: 280,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        },
      )
      return
    }

    if (phase === 'returning') {
      if (!canAnimate) {
        onReturnComplete()
        return
      }

      const toRect = getSlotRect()
      const fromRect = el.getBoundingClientRect()
      if (!toRect || toRect.width <= 0 || fromRect.width <= 0) {
        onReturnComplete()
        return
      }

      const dx = toRect.left + toRect.width / 2 - (fromRect.left + fromRect.width / 2)
      const dy = toRect.top + toRect.height / 2 - (fromRect.top + fromRect.height / 2)
      const sx = clamp(toRect.width / fromRect.width, 0.28, 1)
      const sy = clamp(toRect.height / fromRect.height, 0.22, 1)

      let finished = false
      const done = () => {
        if (finished) return
        finished = true
        onReturnComplete()
      }

      const anim = el.animate(
        [
          {
            transform: 'translate(0px, 0px) scale(1, 1)',
            opacity: 1,
          },
          {
            transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`,
            opacity: 0.82,
          },
        ],
        {
          duration: 240,
          easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
          fill: 'forwards',
        },
      )
      animRef.current = anim
      anim.onfinish = done
      const fallbackTimer = window.setTimeout(done, 270)

      return () => {
        window.clearTimeout(fallbackTimer)
        if (animRef.current) {
          animRef.current.cancel()
          animRef.current = null
        }
      }
    }
  }, [phase, prompt.id, getSlotRect, onReturnComplete])

  return (
    <article
      ref={cardRef}
      className={`extracted-card ${phase === 'pulling' ? 'extracted-card--pulling' : ''} ${phase === 'returning' ? 'extracted-card--returning' : ''}`}
      aria-label={t.fullPromptAria(localized.title)}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Physical beveled index tab matching the 3D card silhouette */}
      <div className="extracted-card__tab-row">
        <div className={`extracted-card__tab extracted-card__tab--${tone}`}>
          <span>
            {indexLabel} · {localized.categoryLabel}
          </span>
        </div>
        <div className="extracted-card__actions">
          {showLangToggle && (
            <div
              className="extracted-card__lang-switch"
              role="group"
              aria-label={t.promptContentLanguageGroup}
            >
              <button
                type="button"
                className={`extracted-card__lang-btn ${contentMode === 'original' ? 'extracted-card__lang-btn--active' : ''}`}
                aria-pressed={contentMode === 'original'}
                title={t.originalButtonTitle}
                onClick={() => setContentMode('original')}
              >
                {t.originalButton}
              </button>
              <button
                type="button"
                className={`extracted-card__lang-btn ${contentMode === 'translated' ? 'extracted-card__lang-btn--active' : ''}`}
                aria-pressed={contentMode === 'translated'}
                title={t.translatedButtonTitle(getLocaleLabel(locale))}
                onClick={() => setContentMode('translated')}
              >
                {getLocaleLabel(locale)}
              </button>
            </div>
          )}
          <CopyIconButton promptId={prompt.id} textToCopy={activePromptText} locale={locale} />
          <button
            className="topbar__icon-btn"
            type="button"
            onClick={onClose}
            aria-label={t.closeDetails}
            title={t.closeEscTitle}
          >
            <X size={14} strokeWidth={1.6} />
          </button>
        </div>
      </div>

      {/* Card body extending to fill screen height with internal vertical scroll */}
      <div className="extracted-card__body">
        <div className="extracted-card__header">
          <div className="extracted-card__meta-line">
            <h2 className="detail-card__title">{localized.title}</h2>
            <span className="ds-section-label">{prompt.date}</span>
          </div>
        </div>

        <div className="extracted-card__author-row">
          <a
            className="author-link"
            href={prompt.author.profileUrl}
            target="_blank"
            rel="noreferrer"
          >
            <Avatar author={prompt.author} />
            <span className="author-link__meta">
              <span className="author-link__name ds-link ds-link-external">
                {prompt.author.name}
              </span>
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
            {t.viewSource}
          </a>
        </div>

        {/* Scrollable prompt content area */}
        <div className="extracted-card__scroll">
          <pre className="prompt-content__pre extracted-card__pre">{activePromptText}</pre>
        </div>

        {/* Minimal bottom tags & char count bar */}
        <div className="extracted-card__footer">
          <span className="action-bar__tags">
            {localized.tags.map((tag) => `#${tag}`).join('  ')}
          </span>
          <span className="ds-section-label">{t.charsCount(activePromptText.length)}</span>
        </div>
      </div>
    </article>
  )
}
