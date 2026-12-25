import 'fake-indexeddb/auto'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { defaultSettings, loadAssets, loadSettings, replaceAllData } from './lib/storage'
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

function buildItem(overrides: Partial<Asset>): Asset {
  return {
    id: 'item-1',
    name: '测试物品',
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

describe('item form fields, filters and event groups', () => {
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

  it('saves platform, sale details and event, then keeps event items out of the main list', async () => {
    const todayKey = toLocalDateKey()
    render(<App />)

    fireEvent.click(await screen.findByRole('button', { name: '新增物品' }, { timeout: 2500 }))
    const form = await screen.findByRole('dialog', { name: '新增物品' })
    fireEvent.change(within(form).getByPlaceholderText('例如工作电脑、通勤耳机'), { target: { value: '游戏手柄' } })
    fireEvent.change(within(form).getByLabelText('购入金额'), { target: { value: '1200' } })
    fireEvent.change(within(form).getByLabelText('购入平台'), { target: { value: '京东' } })
    fireEvent.change(within(form).getByLabelText('事件分类'), { target: { value: '游戏消费' } })

    fireEvent.click(within(form).getByRole('button', { name: '已卖出' }))
    fireEvent.click(within(form).getByRole('button', { name: /^卖出时间：/ }))
    const calendar = await screen.findByRole('dialog', { name: '选择卖出时间' })
    fireEvent.click(within(calendar).getByRole('button', { name: '今天' }))
    fireEvent.change(within(form).getByLabelText('卖出价格'), { target: { value: '800' } })
    fireEvent.click(within(form).getByRole('button', { name: '保存' }))

    await waitFor(() => expect(screen.queryByRole('dialog', { name: '新增物品' })).not.toBeInTheDocument())
    const saved = await loadAssets()
    expect(saved).toHaveLength(1)
    expect(saved[0]).toMatchObject({
      name: '游戏手柄',
      purchasePriceCny: 1200,
      purchasePlatform: '京东',
      soldDate: todayKey,
      soldPriceCny: 800,
      event: '游戏消费',
    })

    // Event items do not appear in the main overview timeline.
    expect(screen.queryByRole('button', { name: /游戏手柄/ })).not.toBeInTheDocument()
    expect(screen.getByText('记录拥有日期，开启时间线')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '清单' }))
    expect(screen.getByRole('heading', { name: '事件分类' })).toBeInTheDocument()
    const groupToggle = screen.getByRole('button', { name: /游戏消费/ })
    expect(groupToggle).toHaveTextContent('1 件')
    expect(groupToggle).toHaveTextContent('¥1,200')
    expect(groupToggle).toHaveTextContent('¥1,200.00/天')
    expect(groupToggle).toHaveTextContent('卖出 ¥800')
    expect(screen.queryByRole('button', { name: /游戏手柄/ })).not.toBeInTheDocument()

    fireEvent.click(groupToggle)
    fireEvent.click(screen.getByRole('button', { name: /游戏手柄/ }))
    const detail = screen.getByRole('dialog', { name: '物品详情' })
    expect(within(detail).getByText('已卖出', { exact: false })).toBeInTheDocument()
    expect(within(detail).getByText('游戏消费')).toBeInTheDocument()
    expect(within(detail).getByText('京东')).toBeInTheDocument()
    expect(within(detail).getByText('卖出时间').closest('.detail-row')).toHaveTextContent(todayKey)
    expect(within(detail).getByText('卖出价格').closest('.detail-row')).toHaveTextContent('¥800.00')
  })

  it('shows every category filter and the compact sort control on one row', async () => {
    await replaceAllData([buildItem({ id: 'a', name: '手机 A' })], { ...defaultSettings, hasSeededDemoData: true })
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: '清单' }, { timeout: 2500 }))

    const categoryGroup = screen.getByLabelText('分类筛选')
    expect(Array.from(categoryGroup.querySelectorAll('button')).map((button) => button.textContent)).toEqual([
      '全部', '数码', '家居', '穿戴', '运动', '日用', '个护', '饮食', '出行', '工具', '文娱', '凭证',
    ])
    const sortTrigger = screen.getByRole('button', { name: '日均从高到低' })
    const row = categoryGroup.closest('.filter-sort-row')
    expect(row).not.toBeNull()
    expect(row).toContainElement(sortTrigger)

    fireEvent.click(sortTrigger)
    expect(screen.getByRole('listbox', { name: '排序方式' })).toBeInTheDocument()
  })

  it('excludes event items from overview totals while showing separate event totals', async () => {
    await replaceAllData([
      buildItem({ id: 'normal-1', name: '普通手机', purchasePriceCny: 1000 }),
      buildItem({ id: 'event-1', name: '赛事装备', purchasePriceCny: 600, event: '运动消费' }),
    ], { ...defaultSettings, hasSeededDemoData: true })
    const { container } = render(<App />)

    await waitFor(() => expect(container.querySelector('.bottom-nav')).toBeInTheDocument(), { timeout: 2500 })
    const itemPage = container.querySelector('#home-mode-item-page') as HTMLElement
    expect(itemPage.querySelector('.overview-item-name')).toHaveTextContent('普通手机')
    expect(Array.from(itemPage.querySelectorAll('.portfolio-value')).map((node) => node.textContent)).toEqual(['¥1,000', '¥1,000'])

    fireEvent.click(screen.getByRole('button', { name: '清单' }))
    expect(screen.getByRole('button', { name: /普通手机/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /赛事装备/ })).not.toBeInTheDocument()
    const groupToggle = screen.getByRole('button', { name: /运动消费/ })
    expect(groupToggle).toHaveTextContent('1 件')
    expect(groupToggle).toHaveTextContent('¥600')
    fireEvent.click(groupToggle)
    expect(screen.getByRole('button', { name: /赛事装备/ })).toBeInTheDocument()
  })

  it('archives an event: removes it from event chips and restores it on demand', async () => {
    await replaceAllData([
      buildItem({ id: 'camp-1', name: '露营帐篷', purchasePriceCny: 500, event: '露营' }),
      buildItem({ id: 'sport-1', name: '羽毛球拍', purchasePriceCny: 300, event: '运动消费' }),
    ], { ...defaultSettings, hasSeededDemoData: true })
    render(<App />)

    fireEvent.click(await screen.findByRole('button', { name: '新增物品' }, { timeout: 2500 }))
    let form = await screen.findByRole('dialog', { name: '新增物品' })
    expect(within(form).getByRole('button', { name: '露营' })).toBeInTheDocument()
    expect(within(form).getByRole('button', { name: '运动消费' })).toBeInTheDocument()
    fireEvent.click(within(form).getByTitle('关闭'))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '新增物品' })).not.toBeInTheDocument())

    fireEvent.click(screen.getByRole('button', { name: '清单' }))
    const campGroup = screen.getByRole('button', { name: /露营/ }).closest('.event-group') as HTMLElement
    fireEvent.click(within(campGroup).getByRole('button', { name: '归档' }))

    await waitFor(() => expect((screen.getByRole('region', { name: '已归档事件' }))).toBeInTheDocument())
    expect(screen.queryByRole('button', { name: /露营/ })).not.toBeInTheDocument()
    expect((await loadSettings()).archivedEvents).toEqual(['露营'])

    fireEvent.click(screen.getByRole('button', { name: /已归档事件（1）/ }))
    const restoredGroup = screen.getByRole('button', { name: /露营/ }).closest('.event-group') as HTMLElement
    fireEvent.click(within(restoredGroup).getByRole('button', { name: '恢复' }))

    await waitFor(() => expect(screen.queryByRole('region', { name: '已归档事件' })).not.toBeInTheDocument())
    expect(within(screen.getByRole('region', { name: '事件分类' })).getByRole('button', { name: /露营/ })).toBeInTheDocument()
    expect((await loadSettings()).archivedEvents).toEqual([])

    fireEvent.click(screen.getByTitle('新增物品'))
    form = await screen.findByRole('dialog', { name: '新增物品' })
    expect(within(form).getByRole('button', { name: '露营' })).toBeInTheDocument()
    fireEvent.click(within(form).getByTitle('关闭'))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '新增物品' })).not.toBeInTheDocument())

    const activeGroup = screen.getByRole('button', { name: /露营/ }).closest('.event-group') as HTMLElement
    fireEvent.click(within(activeGroup).getByRole('button', { name: '归档' }))
    await waitFor(() => expect(within(screen.getByRole('region', { name: '事件分类' })).queryByRole('button', { name: /露营/ })).not.toBeInTheDocument())
    expect(within(screen.getByRole('region', { name: '已归档事件' })).getByRole('button', { name: /露营/ })).toBeInTheDocument()
    fireEvent.click(screen.getByTitle('新增物品'))
    form = await screen.findByRole('dialog', { name: '新增物品' })
    expect(within(form).queryByRole('button', { name: '露营' })).not.toBeInTheDocument()
    fireEvent.change(within(form).getByPlaceholderText('例如工作电脑、通勤耳机'), { target: { value: '新帐篷' } })
    fireEvent.change(within(form).getByLabelText('购入金额'), { target: { value: '200' } })
    fireEvent.change(within(form).getByLabelText('事件分类'), { target: { value: '露营' } })
    fireEvent.click(within(form).getByRole('button', { name: '保存' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '新增物品' })).not.toBeInTheDocument())
    expect((await loadSettings()).archivedEvents).toEqual([])
  })

  it('applies the selected item sort to items inside event groups', async () => {
    await replaceAllData([
      buildItem({ id: 'e1', name: 'B 相机', purchasePriceCny: 300, event: '摄影' }),
      buildItem({ id: 'e2', name: 'A 镜头', purchasePriceCny: 100, event: '摄影' }),
    ], { ...defaultSettings, hasSeededDemoData: true })
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: '清单' }, { timeout: 2500 }))

    const findGroup = () => screen.getByRole('button', { name: /摄影/ }).closest('.event-group') as HTMLElement
    fireEvent.click(within(findGroup()).getByRole('button', { name: /摄影/ }))
    fireEvent.click(screen.getByRole('button', { name: '日均从高到低' }))
    fireEvent.click(screen.getByRole('option', { name: '名称排序' }))

    const cards = Array.from(findGroup().querySelectorAll('.asset-card'))
    expect(cards).toHaveLength(2)
    expect(cards[0]).toHaveTextContent('A 镜头')
    expect(cards[1]).toHaveTextContent('B 相机')
  })
})
