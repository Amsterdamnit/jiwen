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

function buildItem(overrides: Partial<Asset> = {}): Asset {
  return {
    id: 'item-1',
    name: '测试手机',
    kind: 'item',
    category: '数码',
    subcategory: '手机',
    valueTrackingEnabled: true,
    purchasePriceCny: 1000,
    purchaseDate: '2026-12-20',
    photoDataUrl: '',
    note: '',
    createdAt: '2026-12-24T04:00:00.000Z',
    updatedAt: '2026-12-24T04:00:00.000Z',
    ...overrides,
  }
}

async function renderApp() {
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: '清单' }, { timeout: 2500 }))
}

describe('item status, form order and category management', () => {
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

  it('orders new item fields from purchase details to note', async () => {
    await renderApp()
    fireEvent.click(screen.getByTitle('新增物品'))
    const form = await screen.findByRole('dialog', { name: '新增物品' })
    const labels = [
      within(form).getByText('物品名称'),
      within(form).getByText('购买时间'),
      within(form).getByText('购入平台'),
      within(form).getByText('物品状态'),
      within(form).getByText('事件分类（可选）'),
      within(form).getByText('物品分类'),
      within(form).getByText('备注'),
    ]
    for (let index = 0; index < labels.length - 1; index += 1) {
      expect(labels[index].compareDocumentPosition(labels[index + 1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    }
  })

  it('shows a green in-use badge and returns to the detail page after editing', async () => {
    await replaceAllData([buildItem()], { ...defaultSettings, hasSeededDemoData: true })
    await renderApp()

    const card = screen.getByRole('button', { name: /测试手机/ })
    expect(card.querySelector('.item-status-badge.in-use')).toHaveTextContent('使用中')

    fireEvent.click(card)
    const detail = screen.getByRole('dialog', { name: '物品详情' })
    expect(detail.querySelector('.item-status-badge.in-use')).toHaveTextContent('使用中')
    fireEvent.click(within(detail).getByRole('button', { name: '编辑' }))
    const form = screen.getByRole('dialog', { name: '编辑物品' })
    fireEvent.change(within(form).getByRole('textbox', { name: '物品名称' }), { target: { value: '改名手机' } })
    fireEvent.click(within(form).getByRole('button', { name: '保存' }))

    await waitFor(() => expect(screen.queryByRole('dialog', { name: '编辑物品' })).not.toBeInTheDocument())
    const detailAgain = screen.getByRole('dialog', { name: '物品详情' })
    expect(within(detailAgain).getByRole('heading', { name: '改名手机' })).toBeInTheDocument()
    fireEvent.click(within(detailAgain).getByRole('button', { name: '关闭' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '物品详情' })).not.toBeInTheDocument())
    expect(screen.getByPlaceholderText('搜索名称或备注')).toBeInTheDocument()
    expect((await loadAssets())[0].name).toBe('改名手机')
  })

  it('keeps the list page after creating an item from the list', async () => {
    await renderApp()
    fireEvent.click(screen.getByTitle('新增物品'))
    const form = await screen.findByRole('dialog', { name: '新增物品' })
    fireEvent.change(within(form).getByPlaceholderText('例如工作电脑、通勤耳机'), { target: { value: '新耳机' } })
    fireEvent.click(within(form).getByRole('switch', { name: /计算日均成本/ }))
    fireEvent.click(within(form).getByRole('button', { name: '保存' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '新增物品' })).not.toBeInTheDocument())
    expect(screen.getByPlaceholderText('搜索名称或备注')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /新耳机/ }).querySelector('.item-status-badge.in-use')).toHaveTextContent('使用中')
  })

  it('records damaged, retired and used statuses with an end date and no sale price', async () => {
    await replaceAllData([buildItem()], { ...defaultSettings, hasSeededDemoData: true })
    await renderApp()
    fireEvent.click(screen.getByRole('button', { name: /测试手机/ }))
    let detail = screen.getByRole('dialog', { name: '物品详情' })
    fireEvent.click(within(detail).getByRole('button', { name: '编辑' }))
    let form = screen.getByRole('dialog', { name: '编辑物品' })
    fireEvent.click(within(form).getByRole('button', { name: '已损坏' }))
    expect(within(form).queryByLabelText('卖出价格')).not.toBeInTheDocument()
    fireEvent.click(within(form).getByRole('button', { name: /^结束时间：/ }))
    const calendar = await screen.findByRole('dialog', { name: '选择结束时间' })
    fireEvent.click(within(calendar).getByRole('button', { name: '今天' }))
    fireEvent.click(within(form).getByRole('button', { name: '保存' }))

    await waitFor(() => expect(screen.queryByRole('dialog', { name: '编辑物品' })).not.toBeInTheDocument())
    const saved = (await loadAssets())[0]
    expect(saved).toMatchObject({ endReason: 'damaged', soldDate: toLocalDateKey(), soldPriceCny: 0 })
    detail = screen.getByRole('dialog', { name: '物品详情' })
    expect(detail.querySelector('.item-status-badge')).toHaveTextContent('已损坏')
    expect(within(detail).getByText('损坏时间').closest('.detail-row')).toHaveTextContent(toLocalDateKey())
    expect(within(detail).queryByText('卖出价格')).not.toBeInTheDocument()

    fireEvent.click(within(detail).getByRole('button', { name: '编辑' }))
    form = screen.getByRole('dialog', { name: '编辑物品' })
    fireEvent.click(within(form).getByRole('button', { name: '已停用' }))
    fireEvent.click(within(form).getByRole('button', { name: '保存' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '编辑物品' })).not.toBeInTheDocument())
    expect((await loadAssets())[0]).toMatchObject({ endReason: 'retired', soldDate: toLocalDateKey(), soldPriceCny: 0 })
    expect(screen.getByRole('dialog', { name: '物品详情' }).querySelector('.item-status-badge')).toHaveTextContent('已停用')

    fireEvent.click(within(screen.getByRole('dialog', { name: '物品详情' })).getByRole('button', { name: '编辑' }))
    form = screen.getByRole('dialog', { name: '编辑物品' })
    fireEvent.click(within(form).getByRole('button', { name: '已使用' }))
    expect(within(form).getByText('使用时间')).toBeInTheDocument()
    expect(within(form).queryByLabelText('卖出价格')).not.toBeInTheDocument()
    fireEvent.click(within(form).getByRole('button', { name: '保存' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '编辑物品' })).not.toBeInTheDocument())
    expect((await loadAssets())[0]).toMatchObject({ endReason: 'used', soldDate: toLocalDateKey(), soldPriceCny: 0 })
    const usedDetail = screen.getByRole('dialog', { name: '物品详情' })
    expect(usedDetail.querySelector('.item-status-badge')).toHaveTextContent('已使用')
    expect(within(usedDetail).getByText('使用时间').closest('.detail-row')).toHaveTextContent(toLocalDateKey())
    expect(within(usedDetail).queryByText('卖出价格')).not.toBeInTheDocument()
  })

  it('deletes a built-in category and restores it when added again', async () => {
    await renderApp()
    fireEvent.click(screen.getByTitle('新增物品'))
    const form = await screen.findByRole('dialog', { name: '新增物品' })
    fireEvent.click(within(form).getByRole('button', { name: '显示器' }))
    expect(within(form).getByRole('button', { name: '显示器' })).toHaveClass('active')
    fireEvent.click(within(form).getByRole('button', { name: '删除种类' }))
    const confirm = screen.getByRole('alertdialog', { name: '删除分类「显示器」？' })
    fireEvent.click(within(confirm).getByRole('button', { name: '删除' }))

    await waitFor(() => expect(within(form).queryByRole('button', { name: '显示器' })).not.toBeInTheDocument())
    expect((await loadSettings()).deletedSubcategories).toEqual([{ category: '数码', name: '显示器' }])
    expect(within(form).getByRole('button', { name: '手机' })).toHaveClass('active')

    fireEvent.click(within(form).getByRole('button', { name: '自定义' }))
    const panel = within(form).getByRole('group', { name: '新增自定义种类' })
    fireEvent.change(within(panel).getByRole('textbox', { name: '种类名称' }), { target: { value: '显示器' } })
    fireEvent.click(within(panel).getByRole('button', { name: '添加种类' }))
    await waitFor(() => expect(within(form).getByRole('button', { name: '显示器' })).toHaveClass('active'))
    expect((await loadSettings()).deletedSubcategories).toEqual([])
    expect((await loadSettings()).customSubcategories).toEqual([])
  })

  it('deletes a custom category from the picker', async () => {
    await renderApp()
    fireEvent.click(screen.getByTitle('新增物品'))
    const form = await screen.findByRole('dialog', { name: '新增物品' })
    fireEvent.click(within(form).getByRole('button', { name: '运动' }))
    fireEvent.click(within(form).getByRole('button', { name: '自定义' }))
    const panel = within(form).getByRole('group', { name: '新增自定义种类' })
    fireEvent.change(within(panel).getByRole('textbox', { name: '种类名称' }), { target: { value: '滑板车' } })
    expect(panel.querySelector('.custom-kind-glyph')).toHaveTextContent('滑板车')
    fireEvent.click(within(panel).getByRole('button', { name: '添加种类' }))
    await waitFor(() => expect(within(form).getByRole('button', { name: '滑板车' })).toHaveClass('active'))

    fireEvent.click(within(form).getByRole('button', { name: '删除种类' }))
    const confirm = screen.getByRole('alertdialog', { name: '删除分类「滑板车」？' })
    fireEvent.click(within(confirm).getByRole('button', { name: '删除' }))
    await waitFor(() => expect(within(form).queryByRole('button', { name: '滑板车' })).not.toBeInTheDocument())
    expect((await loadSettings()).customSubcategories).toEqual([])
  })

  it('hides the item save button while the custom category panel is open', async () => {
    await renderApp()
    fireEvent.click(screen.getByTitle('新增物品'))
    const form = await screen.findByRole('dialog', { name: '新增物品' })
    expect(within(form).getByRole('button', { name: '保存' })).toBeInTheDocument()

    fireEvent.click(within(form).getByRole('button', { name: '自定义' }))
    expect(within(form).queryByRole('button', { name: '保存' })).not.toBeInTheDocument()
    const panel = within(form).getByRole('group', { name: '新增自定义种类' })
    fireEvent.click(within(panel).getByRole('button', { name: '取消' }))
    expect(within(form).getByRole('button', { name: '保存' })).toBeInTheDocument()

    fireEvent.click(within(form).getByRole('button', { name: '运动' }))
    fireEvent.click(within(form).getByRole('button', { name: '自定义' }))
    let customPanel = within(form).getByRole('group', { name: '新增自定义种类' })
    fireEvent.change(within(customPanel).getByRole('textbox', { name: '种类名称' }), { target: { value: '滑板车' } })
    fireEvent.click(within(customPanel).getByRole('button', { name: '添加种类' }))
    await waitFor(() => expect(within(form).getByRole('button', { name: '滑板车' })).toHaveClass('active'))
    fireEvent.click(within(form).getByRole('button', { name: '编辑种类' }))
    customPanel = within(form).getByRole('group', { name: '编辑自定义种类' })
    expect(within(form).queryByRole('button', { name: '保存' })).not.toBeInTheDocument()
    fireEvent.click(within(customPanel).getByRole('button', { name: '取消' }))
    expect(within(form).getByRole('button', { name: '保存' })).toBeInTheDocument()
  })

  it('accepts a purchase amount with daily cost off and labels the item as recorded', async () => {
    await renderApp()
    fireEvent.click(screen.getByTitle('新增物品'))
    const form = await screen.findByRole('dialog', { name: '新增物品' })
    fireEvent.click(within(form).getByRole('switch', { name: /计算日均成本/ }))
    expect(within(form).getByLabelText('购入金额')).toBeInTheDocument()
    fireEvent.change(within(form).getByPlaceholderText('例如工作电脑、通勤耳机'), { target: { value: '旧书' } })
    fireEvent.change(within(form).getByLabelText('购入金额'), { target: { value: '88' } })
    fireEvent.click(within(form).getByRole('button', { name: '保存' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '新增物品' })).not.toBeInTheDocument())

    const saved = (await loadAssets()).find((asset) => asset.name === '旧书')
    expect(saved).toMatchObject({ valueTrackingEnabled: false, purchasePriceCny: 88 })
    const card = screen.getByRole('button', { name: /旧书/ })
    expect(card).toHaveTextContent('¥88.00')
    expect(card.querySelector('.asset-card-aside strong')).toHaveTextContent('仅记录')
    expect(screen.queryByText('仅收藏')).not.toBeInTheDocument()
  })

  it('shows a sold record with sale price but missing sale date as sold', async () => {
    await replaceAllData([buildItem({
      name: '数二 历年真题',
      category: '文娱',
      subcategory: '图书',
      event: '考研书籍',
      valueTrackingEnabled: false,
      purchasePriceCny: 43,
      purchaseDate: '',
      soldPriceCny: 20,
      soldDate: '',
    })], { ...defaultSettings, hasSeededDemoData: true })
    await renderApp()

    const groupToggle = screen.getByRole('button', { name: /考研书籍/ })
    expect(groupToggle).toHaveTextContent('卖出 ¥20')
    fireEvent.click(groupToggle)
    const card = screen.getByRole('button', { name: /数二 历年真题/ })
    expect(card.querySelector('.item-status-badge')).toHaveTextContent('已卖出')
    expect(card).toHaveTextContent('¥43.00')

    fireEvent.click(card)
    const detail = screen.getByRole('dialog', { name: '物品详情' })
    expect(within(detail).getByText('卖出时间').closest('.detail-row')).toHaveTextContent('未记录')
    expect(within(detail).getByText('卖出价格').closest('.detail-row')).toHaveTextContent('¥20.00')
    expect(within(detail).getByText('购入金额').closest('.detail-row')).toHaveTextContent('¥43.00')
  })

  it('renders the home timeline as status cards with single-line durations', async () => {
    const longName = '超长名称测试这是一个名字非常非常非常非常非常长的数码产品用来验证卡片布局是否会被撑破'
    await replaceAllData([
      buildItem({ id: 'old', name: '旧相机', purchasePriceCny: 1000, purchaseDate: '2026-01-01', purchasePlatform: '京东' }),
      buildItem({
        id: 'new',
        name: '新耳机',
        purchasePriceCny: 200,
        purchaseDate: '2026-12-20',
        purchasePlatform: '淘宝',
        endReason: 'retired',
        soldDate: '2026-12-24',
        soldPriceCny: 0,
      }),
      buildItem({ id: 'long', name: longName, purchasePriceCny: 500, purchaseDate: '2026-03-01' }),
    ], { ...defaultSettings, hasSeededDemoData: true })
    render(<App />)
    const heading = await screen.findByRole('heading', { name: '拥有时长' }, { timeout: 2500 })
    const headingRow = heading.closest('.timeline-heading') as HTMLElement
    expect(headingRow).toHaveTextContent(/^拥有时长$/)
    expect(within(headingRow).queryByText('日均成本')).not.toBeInTheDocument()

    const timeline = document.querySelector('.item-timeline-list') as HTMLElement
    const oldCard = within(timeline).getByRole('button', { name: /旧相机/ })
    const oldRow = oldCard.closest('.item-timeline-row') as HTMLElement
    const newCard = within(timeline).getByRole('button', { name: /新耳机/ })
    const newRow = newCard.closest('.item-timeline-row') as HTMLElement
    const longCard = within(timeline).getByRole('button', { name: /超长名称测试/ })
    const longRow = longCard.closest('.item-timeline-row') as HTMLElement

    expect(oldRow).toHaveClass('status-in-use')
    expect(oldRow.querySelector('.timeline-status.in-use')).toHaveTextContent('使用中')
    expect(oldCard).toHaveTextContent('2026-01-01')
    expect(oldCard).toHaveTextContent('京东')
    expect(oldCard.querySelector('.timeline-value')).toHaveTextContent('/天')
    // 底部信息分两行：上行日期 · 平台，下行购入金额；旧的三段并排结构已移除。
    expect(oldCard.querySelector('.timeline-records')).toBeNull()
    const oldMetaLines = oldCard.querySelectorAll('.timeline-meta-line')
    expect(oldMetaLines).toHaveLength(2)
    expect(oldMetaLines[0]).toHaveTextContent('2026-01-01')
    expect(oldMetaLines[0]).toHaveTextContent('京东')
    expect(oldMetaLines[1]).toHaveTextContent('¥1,000')

    // 时长胶囊只保留「数字 + 单位」同行显示，比例横条已移除。
    const oldDuration = oldRow.querySelector('.timeline-duration') as HTMLElement
    expect(oldDuration.querySelector('strong')).toHaveTextContent(/^\d+$/)
    expect(oldDuration.querySelector('small')).toHaveTextContent('天')
    expect(oldDuration.querySelector('.timeline-duration-bar')).toBeNull()
    expect(oldRow.querySelector('.timeline-duration-bar')).toBeNull()

    expect(newRow).toHaveClass('status-retired')
    expect(newRow.querySelector('.timeline-status')).toHaveTextContent('已停用')
    expect(newCard).toHaveTextContent('淘宝')

    // 超长名称仍收在卡片头部内，由名称区负责省略。
    const longHead = longRow.querySelector('.timeline-card-head') as HTMLElement
    expect(longHead.querySelector('.timeline-copy h3')).toHaveTextContent(longName)
    expect(longHead.querySelector('.timeline-status')).toHaveTextContent('使用中')
  })
})
