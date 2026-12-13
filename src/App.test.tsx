import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import App from './App'

describe('PromptBox converged 3D interactive flow', () => {
  it('hides search/filters in default 3D-only view, renders info inside 3D cards, and reveals search above when expanded', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })

    render(<App />)

    const stage = screen.getByLabelText('Prompt collection box')
    expect(stage).not.toHaveClass('collection-stage--expanded')

    // Default state: no search input or filter panel visible
    expect(screen.queryByLabelText('Search prompts')).not.toBeInTheDocument()

    // 3D isometric box renders up to 7 cards with titles projected directly on card faces
    expect(screen.getAllByRole('button', { name: /^Open / })).toHaveLength(7)
    const firstCard = screen.getByRole('button', { name: 'Open Audit agent-facing text' })
    expect(firstCard).toHaveTextContent('Audit agent-facing text')

    fireEvent.mouseEnter(firstCard)
    expect(firstCard).toHaveClass('box3d-card--hovered')

    // Click to expand: 3D box shifts left, detail card opens on right, and search bar appears above
    fireEvent.click(firstCard)
    expect(stage).toHaveClass('collection-stage--expanded')
    expect(screen.getByLabelText('Search prompts')).toBeInTheDocument()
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

    const secondCard = screen.getByRole('button', { name: 'Open Prune useless comments' })
    fireEvent.click(secondCard)
    expect(screen.getByRole('article', { name: 'Prune useless comments full prompt' })).toBeInTheDocument()

    // Close via Escape returns to clean 3D-only centered view without search panel
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(stage).not.toHaveClass('collection-stage--expanded')
    expect(screen.queryByRole('article')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Search prompts')).not.toBeInTheDocument()

    // Re-open and close via close button
    fireEvent.click(secondCard)
    expect(stage).toHaveClass('collection-stage--expanded')
    fireEvent.click(screen.getByRole('button', { name: 'Close prompt details' }))
    expect(stage).not.toHaveClass('collection-stage--expanded')
  })

  it('supports tray paging and filtering via search toggle', () => {
    render(<App />)

    expect(screen.getByText('01–07 / 22')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Next cards in tray' }))
    expect(screen.getByText('02–08 / 22')).toBeInTheDocument()

    // Open search panel from TopBar button
    fireEvent.click(screen.getByRole('button', { name: 'Show search and filters' }))
    const searchInput = screen.getByLabelText('Search prompts')
    fireEvent.change(searchInput, { target: { value: 'empirical' } })
    expect(screen.getAllByRole('button', { name: /^Open / })).toHaveLength(2)

    fireEvent.click(screen.getByRole('button', { name: 'Tags' }))
    fireEvent.click(screen.getByRole('radio', { name: '#empirical' }))
    expect(screen.getAllByRole('button', { name: /^Open / })).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(screen.getByText('01–07 / 22')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('radio', { name: 'Automation' }))
    expect(screen.getAllByRole('button', { name: /^Open / })).toHaveLength(4)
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
})
