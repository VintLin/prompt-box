import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import App from './App'

describe('PromptBox archive shelf, 3D tilt, scrub bar, and floating sidebar', () => {
  it('starts in front-view shelf without search UI, tilts on hover, and extracts card on click', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })

    render(<App />)

    const stage = screen.getByLabelText('Prompt collection box')
    expect(stage).not.toHaveClass('collection-stage--expanded')

    // Search UI is hidden by default
    expect(screen.queryByLabelText('Search prompts')).not.toBeInTheDocument()

    // Box starts in front view on the shelf; hovering empty shell padding does NOT tilt it
    const shelf = screen.getByRole('region', { name: 'Archive box shelf' })
    const boxShell = shelf.querySelector('[data-box-id]') as HTMLElement
    expect(boxShell).toHaveAttribute('data-view', 'front')
    fireEvent.mouseEnter(boxShell)
    expect(boxShell).toHaveAttribute('data-view', 'front')

    // Hovering the physical box wall tilts it into angled isometric view
    const frontWall = boxShell.querySelector('.box3d-near-walls') as Element
    fireEvent.mouseEnter(frontWall)
    expect(boxShell).toHaveAttribute('data-view', 'angled')

    // 3D box renders up to 7 cards in tray window
    expect(within(boxShell).getAllByRole('button', { name: /^Open / })).toHaveLength(7)
    const firstCard = screen.getByRole('button', { name: 'Open Audit agent-facing text' })
    fireEvent.mouseEnter(firstCard)
    expect(firstCard).toHaveClass('box3d-card--hovered')

    // Clicking a card extracts it onto the right-hand full-height card panel
    fireEvent.click(firstCard)
    expect(stage).toHaveClass('collection-stage--expanded')
    expect(screen.getByRole('article', { name: 'Audit agent-facing text full prompt' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Lauren Tan/i })).toHaveAttribute('href', 'https://x.com/poteto')
    expect(screen.getByRole('link', { name: /View source/i })).toHaveAttribute(
      'href',
      'https://x.com/poteto/status/2128595523787431957',
    )

    fireEvent.click(screen.getByRole('button', { name: /Copy prompt/i }))
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1)
      expect(screen.getByRole('button', { name: /Copied/i })).toBeInTheDocument()
    })

    // Close via Escape returns to shelf view
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(stage).not.toHaveClass('collection-stage--expanded')
    expect(screen.queryByRole('article')).not.toBeInTheDocument()
  })

  it('supports side scrub slider in angled view and floating directory sidebar search + quick locate', () => {
    render(<App />)

    // Scrub slider is hidden in front view
    expect(screen.queryByRole('slider', { name: 'Scrub cards in Lauren Tan' })).not.toBeInTheDocument()

    // Hover physical box wall to enter angled side view -> isometric scrub slider appears
    const shelf = screen.getByRole('region', { name: 'Archive box shelf' })
    const boxShell = shelf.querySelector('[data-box-id]') as HTMLElement
    const frontWall = boxShell.querySelector('.box3d-near-walls') as Element
    fireEvent.mouseEnter(frontWall)

    const scrubSlider = screen.getByRole('slider', { name: 'Scrub cards in Lauren Tan' })
    expect(scrubSlider).toHaveAttribute('aria-valuemax', '14')
    fireEvent.keyDown(scrubSlider, { key: 'End' })
    expect(scrubSlider).toHaveAttribute('aria-valuenow', '14')
    expect(screen.getByText('08–14 / 14')).toBeInTheDocument()

    // Open floating sidebar from header button
    fireEvent.click(screen.getByRole('button', { name: 'Open prompt directory' }))
    const sidebar = screen.getByRole('complementary', { name: 'Prompt directory' })
    expect(sidebar).toBeInTheDocument()

    const searchInput = screen.getByLabelText('Search prompts')
    fireEvent.change(searchInput, { target: { value: '100x faster' } })
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(1)
    expect(items[0]).toHaveTextContent('Raise the target')
    expect(items[0]).toHaveTextContent('Lauren Tan')

    // Clicking a directory item locates & extracts that prompt and closes the sidebar
    fireEvent.click(items[0])
    expect(screen.queryByRole('complementary', { name: 'Prompt directory' })).not.toBeInTheDocument()
    expect(screen.getByRole('article', { name: 'Raise the target full prompt' })).toBeInTheDocument()
  })

  it('toggles light and dark themes on the root element', () => {
    document.documentElement.classList.remove('dark')
    document.documentElement.dataset.theme = 'light'

    render(<App />)

    const toggle = screen.getByRole('button', { name: 'Switch to dark theme' })
    fireEvent.click(toggle)
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(document.documentElement.dataset.theme).toBe('dark')

    fireEvent.click(screen.getByRole('button', { name: 'Switch to light theme' }))
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(document.documentElement.dataset.theme).toBe('light')
  })

  it('switches language via dropdown, localizes 3D cards, and shows original/selected toggle only when locale differs', () => {
    render(<App />)

    // In default English locale (same as originalLanguage: 'en'), no original/translated toggle appears
    const firstCardEn = screen.getByRole('button', { name: 'Open Audit agent-facing text' })
    fireEvent.click(firstCardEn)
    expect(screen.queryByRole('group', { name: 'Prompt language view' })).not.toBeInTheDocument()

    // Switch language to Chinese via LifeCount-style dropdown
    fireEvent.click(screen.getByRole('button', { name: 'Language' }))
    fireEvent.click(screen.getByRole('option', { name: '中文' }))

    // 3D cards in box now show localized Chinese title, category label, and summary
    const localizedCard = screen.getByRole('button', { name: '打开 审计面向 Agent 的文本' })
    expect(localizedCard).toHaveTextContent('仓库工程')
    expect(localizedCard).toHaveTextContent('审计面向 Agent 的文本')

    // Since locale ('zh-CN') !== originalLanguage ('en'), two toggle buttons appear left of Copy
    const langGroup = screen.getByRole('group', { name: '提示词语言切换' })
    const originalBtn = within(langGroup).getByRole('button', { name: '原文' })
    const zhBtn = within(langGroup).getByRole('button', { name: '中文' })
    expect(zhBtn).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('article')).toHaveTextContent('审计本仓库中所有面向 agent 的非结构化文本')

    // Click '原文' to view original English prompt
    fireEvent.click(originalBtn)
    expect(originalBtn).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('article')).toHaveTextContent('Audit all unstructured agent-facing text')

    // Switch back to English -> toggle disappears again
    fireEvent.click(screen.getByRole('button', { name: '语言' }))
    fireEvent.click(screen.getByRole('option', { name: 'English' }))
    expect(screen.queryByRole('group', { name: 'Prompt language view' })).not.toBeInTheDocument()
  })
})
