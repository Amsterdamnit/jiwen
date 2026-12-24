import 'fake-indexeddb/auto'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { defaultSettings, loadLedgerEntries, replaceAllData } from './lib/storage'
import type { LedgerEntry } from './types'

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

const existing: LedgerEntry = {
  id: 'meal-1',
  kind: 'expense',
  amountCny: 35,
  category: '餐饮',
  date: '2026-12-02',
  note: '午饭',
  createdAt: '2026-12-02T04:00:00.000Z',
  updatedAt: '2026-12-02T04:00:00.000Z',
}

describe('ledger tab', () => {
  beforeEach(async () => {
    await replaceAllData([], { ...defaultSettings, hasSeededDemoData: true }, [existing])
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

  it('shows monthly totals, category breakdown and existing records', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 24, 12))
    try {
      render(<App />)
      fireEvent.click(await screen.findByRole('button', { name: '记账' }, { timeout: 2500 }))
      expect(await screen.findByText('2026年12月')).toBeInTheDocument()
      const summary = screen.getByRole('group', { name: '本月汇总' })
      expect(summary).toHaveTextContent('¥35.00')
      expect(screen.getByRole('heading', { name: '本月支出分类' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /支出 餐饮 ¥35\.00 午饭/ })).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('adds, edits and deletes a ledger record and persists it', async () => {
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: '记账' }, { timeout: 2500 }))
    fireEvent.click(screen.getByRole('button', { name: /记一笔/ }))

    let sheet = await screen.findByRole('dialog', { name: '新增记账' })
    fireEvent.change(within(sheet).getByLabelText('金额（元）'), { target: { value: '18.5' } })
    fireEvent.click(within(sheet).getByRole('button', { name: '交通' }))
    fireEvent.change(within(sheet).getByPlaceholderText('可选，例如和同事午餐'), { target: { value: '地铁' } })
    fireEvent.click(within(sheet).getByRole('button', { name: '保存' }))

    await waitFor(() => expect(screen.queryByRole('dialog', { name: '新增记账' })).not.toBeInTheDocument())
    expect(await screen.findByRole('button', { name: /支出 交通 ¥18\.50 地铁/ })).toBeInTheDocument()
    const saved = await loadLedgerEntries()
    expect(saved).toHaveLength(2)
    expect(saved.find((entry) => entry.note === '地铁')).toMatchObject({ kind: 'expense', amountCny: 18.5, category: '交通' })

    fireEvent.click(screen.getByRole('button', { name: /支出 餐饮 ¥35\.00 午饭/ }))
    sheet = await screen.findByRole('dialog', { name: '编辑记账' })
    fireEvent.click(within(sheet).getByRole('button', { name: '收入' }))
    fireEvent.change(within(sheet).getByLabelText('金额（元）'), { target: { value: '50' } })
    fireEvent.click(within(sheet).getByRole('button', { name: '保存' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '编辑记账' })).not.toBeInTheDocument())
    expect(await screen.findByRole('button', { name: /收入 工资 ¥50\.00 午饭/ })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /收入 工资 ¥50\.00 午饭/ }))
    sheet = await screen.findByRole('dialog', { name: '编辑记账' })
    fireEvent.click(within(sheet).getByRole('button', { name: '删除' }))
    fireEvent.click(within(sheet).getByRole('button', { name: '确认删除' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '编辑记账' })).not.toBeInTheDocument())
    await waitFor(async () => expect((await loadLedgerEntries()).map((entry) => entry.note)).toEqual(['地铁']))
  })

  it('keeps the form open with an error when the amount is invalid', async () => {
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: '记账' }, { timeout: 2500 }))
    fireEvent.click(screen.getByRole('button', { name: /记一笔/ }))
    const sheet = await screen.findByRole('dialog', { name: '新增记账' })
    fireEvent.change(within(sheet).getByLabelText('金额（元）'), { target: { value: '0' } })
    fireEvent.click(within(sheet).getByRole('button', { name: '保存' }))
    expect(within(sheet).getByRole('alert')).toHaveTextContent('请输入大于 0 且最多两位小数的金额')
    expect(await loadLedgerEntries()).toHaveLength(1)
  })
})
