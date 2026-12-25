import 'fake-indexeddb/auto'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { defaultSettings, loadAssets, replaceAllData } from './lib/storage'
import { toLocalDateKey } from './lib/date'
import type { Asset } from './types'

vi.mock('@capacitor/app', () => ({
  App: {
    addListener: vi.fn(async () => ({ remove: vi.fn() })),
    exitApp: vi.fn(),
  },
}))

vi.mock('@capacitor/splash-screen', () => ({
  SplashScreen: { hide: vi.fn(async () => undefined) },
}))

vi.mock('@capacitor/status-bar', () => ({
  Style: { Dark: 'DARK', Light: 'LIGHT' },
  StatusBar: {
    setOverlaysWebView: vi.fn(async () => undefined),
    setBackgroundColor: vi.fn(async () => undefined),
    setStyle: vi.fn(async () => undefined),
  },
}))

function buildItem(overrides: Partial<Asset> = {}): Asset {
  return {
    id: 'item-1',
    name: '测试手机',
    kind: 'item',
    category: '数码',
    subcategory: '手机',
    valueTrackingEnabled: true,
    purchasePriceCny: 1000,
    purchaseDate: toLocalDateKey(),
    photoDataUrl: '',
    note: '',
    createdAt: '2026-12-24T04:00:00.000Z',
    updatedAt: '2026-12-24T04:00:00.000Z',
    ...overrides,
  }
}

async function renderRecords() {
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: '清单' }, { timeout: 2500 }))
}

describe('items shared between an event and the main list', () => {
  beforeEach(async () => {
    await replaceAllData([], { ...defaultSettings, hasSeededDemoData: true })
    vi.stubGlobal('matchMedia', vi.fn(() => ({
      matches: false,
      media: '(prefers-color-scheme: dark)',
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })))
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      callback(0)
      return 1
    })
  })

  it('shows the shared toggle after an event is chosen and lists the item in both places', async () => {
    await renderRecords()

    fireEvent.click(screen.getByTitle('新增物品'))
    const form = await screen.findByRole('dialog', { name: '新增物品' })
    expect(within(form).queryByRole('switch', { name: '同时显示在主清单' })).not.toBeInTheDocument()

    fireEvent.change(within(form).getByPlaceholderText('例如工作电脑、通勤耳机'), { target: { value: '共享相机' } })
    fireEvent.change(within(form).getByLabelText('购入金额'), { target: { value: '1000' } })
    fireEvent.change(within(form).getByLabelText('事件分类'), { target: { value: '摄影' } })

    const sharedSwitch = within(form).getByRole('switch', { name: '同时显示在主清单' })
    expect(sharedSwitch).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(sharedSwitch)
    expect(sharedSwitch).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(within(form).getByRole('button', { name: '保存' }))

    await waitFor(() => expect(screen.queryByRole('dialog', { name: '新增物品' })).not.toBeInTheDocument())
    const saved = await loadAssets()
    expect(saved[0]).toMatchObject({ name: '共享相机', event: '摄影', alsoInMainList: true })

    // Main list shows the item with an event tag, and the event group also keeps it.
    const mainCard = screen.getByRole('button', { name: /共享相机/ })
    expect(mainCard).toHaveTextContent('事件 · 摄影')
    const groupToggle = screen.getByRole('button', { name: /^摄影1 件/ })
    expect(groupToggle).toHaveTextContent('1 件')

    fireEvent.click(groupToggle)
    const sharedCards = screen.getAllByRole('button', { name: /共享相机/ })
    expect(sharedCards).toHaveLength(2)
    expect(sharedCards.some((card) => card.textContent?.includes('也在主清单'))).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: '总览' }))
    expect(await screen.findByRole('button', { name: /^共享相机，/ })).toBeInTheDocument()
  })

  it('counts a shared item once in the overview summary and timeline', async () => {
    const todayKey = toLocalDateKey()
    await replaceAllData([
      buildItem({
        id: 'shared',
        name: '共享相机',
        subcategory: '相机',
        purchasePriceCny: 1000,
        purchaseDate: todayKey,
        event: '摄影',
        alsoInMainList: true,
      }),
      buildItem({
        id: 'plain',
        name: '普通耳机',
        subcategory: '耳机',
        purchasePriceCny: 500,
        purchaseDate: todayKey,
      }),
    ], { ...defaultSettings, hasSeededDemoData: true })

    render(<App />)
    await screen.findByRole('button', { name: '清单' }, { timeout: 2500 })

    expect(screen.getByRole('tab', { name: /物品/ })).toHaveTextContent('2')
    expect(screen.getAllByText('¥1,500').length).toBeGreaterThan(0)
    expect(screen.queryByText('¥2,000')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^共享相机，/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^普通耳机，/ })).toBeInTheDocument()
  })

  it('keeps the edit toggle checked and clears it when the event is removed', async () => {
    await replaceAllData([
      buildItem({ id: 'shared', name: '共享相机', event: '摄影', alsoInMainList: true }),
    ], { ...defaultSettings, hasSeededDemoData: true })
    await renderRecords()

    fireEvent.click(screen.getByRole('button', { name: /共享相机/ }))
    const detail = await screen.findByRole('dialog', { name: '物品详情' })
    fireEvent.click(within(detail).getByRole('button', { name: '编辑' }))
    const form = await screen.findByRole('dialog', { name: '编辑物品' })

    const sharedSwitch = within(form).getByRole('switch', { name: '同时显示在主清单' })
    expect(sharedSwitch).toHaveAttribute('aria-checked', 'true')
    fireEvent.change(within(form).getByLabelText('事件分类'), { target: { value: '' } })
    expect(within(form).queryByRole('switch', { name: '同时显示在主清单' })).not.toBeInTheDocument()
    fireEvent.click(within(form).getByRole('button', { name: '保存' }))

    await waitFor(() => expect(screen.queryByRole('dialog', { name: '编辑物品' })).not.toBeInTheDocument())
    const saved = await loadAssets()
    expect(saved[0].event).toBe('')
    expect(saved[0].alsoInMainList).toBeUndefined()
  })
})
