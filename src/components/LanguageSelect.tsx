import { useEffect, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { getLocaleLabel, LOCALE_OPTIONS, UI_MESSAGES, type Locale } from '../lib/i18n'

type LanguageSelectProps = {
  locale: Locale
  onChange: (locale: Locale) => void
}

export function LanguageSelect({ locale, onChange }: LanguageSelectProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const t = UI_MESSAGES[locale]

  useEffect(() => {
    if (!open) return

    function handlePointerDown(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.stopPropagation()
        setOpen(false)
      }
    }

    window.addEventListener('mousedown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown, true)
    return () => {
      window.removeEventListener('mousedown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown, true)
    }
  }, [open])

  return (
    <div ref={rootRef} className={`lang-select ${open ? 'lang-select--open' : ''}`}>
      <button
        type="button"
        className="lang-select__trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t.languageLabel}
        onClick={(e) => {
          e.stopPropagation()
          setOpen((prev) => !prev)
        }}
      >
        <span className="lang-select__label">{getLocaleLabel(locale)}</span>
        <ChevronDown size={13} strokeWidth={1.7} className="lang-select__chevron" aria-hidden="true" />
      </button>

      {open && (
        <div
          className="lang-select__menu ds-frame"
          role="listbox"
          aria-label={t.languageLabel}
          onClick={(e) => e.stopPropagation()}
        >
          {LOCALE_OPTIONS.map((option) => {
            const selected = option.value === locale
            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={selected}
                className={`lang-select__option ${selected ? 'lang-select__option--selected' : ''}`}
                onClick={() => {
                  onChange(option.value)
                  setOpen(false)
                }}
              >
                <span>{option.label}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
