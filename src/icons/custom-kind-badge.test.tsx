import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CustomKindGlyph } from './category-icons'

describe('custom kind text badges', () => {
  it.each([
    ['  🛹滑 板车', '滑板车'],
    ['🎮 GPU', 'GPU'],
    ['e\u0301tui', 'étu'],
    ['𠮷野家', '𠮷野家'],
    ['  ✨🛹 ', '物'],
    ['', '物'],
  ])('displays a short text mark for %s', (name, expected) => {
    render(<CustomKindGlyph name={name} />)
    expect(screen.getByText(expected)).toBeInTheDocument()
  })
})
