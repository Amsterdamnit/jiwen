import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { createBackup, parseBackup } from './backup'
import {
  filterLedgerEntries,
  normalizeLedgerEntry,
  parseLedgerAmount,
  shiftLedgerMonth,
  sortLedgerEntries,
  summarizeLedger,
  summarizeLedgerByCategory,
} from './ledger'
import {
  deleteLedgerEntry,
  loadAssets,
  loadLedgerEntries,
  replaceAllData,
  saveLedgerEntry,
} from './storage'
import { defaultSettings } from './settings-defaults'
import type { Asset, LedgerEntry, Settings } from '../types'

const settings: Settings = { ...defaultSettings, hasSeededDemoData: true }

const meal: LedgerEntry = {
  id: 'l1', kind: 'expense', amountCny: 35, category: '餐饮', date: '2026-12-02',
  note: '午饭', createdAt: '2026-12-02T04:00:00.000Z', updatedAt: '2026-12-02T04:00:00.000Z',
}
const salary: LedgerEntry = {
  id: 'l2', kind: 'income', amountCny: 8000, category: '工资', date: '2026-12-10',
  note: '', createdAt: '2026-12-10T01:00:00.000Z', updatedAt: '2026-12-10T01:00:00.000Z',
}
const transport: LedgerEntry = {
  id: 'l3', kind: 'expense', amountCny: 12.5, category: '交通', date: '2026-12-10',
  note: '地铁', createdAt: '2026-12-10T02:00:00.000Z', updatedAt: '2026-12-10T02:00:00.000Z',
}
const lastMonth: LedgerEntry = {
  id: 'l4', kind: 'expense', amountCny: 100, category: '购物', date: '2026-11-18',
  note: '', createdAt: '2026-11-18T04:00:00.000Z', updatedAt: '2026-11-18T04:00:00.000Z',
}

const asset: Asset = {
  id: 'asset-1', name: '相机', kind: 'item', category: '数码', subcategory: '相机',
  valueTrackingEnabled: true, purchasePriceCny: 6000, purchaseDate: '2026-01-01',
  photoDataUrl: '', note: '', createdAt: '', updatedAt: '',
}

describe('ledger helpers', () => {
  it('normalizes amounts, dates and defaults', () => {
    expect(normalizeLedgerEntry({ id: ' a ', kind: 'income', amountCny: 12.345, date: '2026-12-01', category: '' }))
      .toMatchObject({ id: 'a', kind: 'income', amountCny: 12.35, date: '2026-12-01', category: '其他', note: '' })
    expect(normalizeLedgerEntry({ id: 'b', date: '2026-02-30' }).date).toBe('')
    expect(normalizeLedgerEntry({ id: 'c' }).kind).toBe('expense')
  })

  it('validates user-entered amounts', () => {
    expect(parseLedgerAmount('35')).toBe(35)
    expect(parseLedgerAmount('12.5')).toBe(12.5)
    expect(parseLedgerAmount('0')).toBeNull()
    expect(parseLedgerAmount('-3')).toBeNull()
    expect(parseLedgerAmount('1.234')).toBeNull()
    expect(parseLedgerAmount('abc')).toBeNull()
    expect(parseLedgerAmount('')).toBeNull()
  })

  it('summarizes totals and category ratios for a month', () => {
    const entries = [meal, salary, transport, lastMonth]
    expect(summarizeLedger(entries)).toEqual({ income: 8000, expense: 147.5, balance: 7852.5, entryCount: 4 })
    expect(summarizeLedgerByCategory(entries, 'expense')).toEqual([
      { category: '购物', amount: 100, count: 1, ratio: 100 / 147.5 },
      { category: '餐饮', amount: 35, count: 1, ratio: 35 / 147.5 },
      { category: '交通', amount: 12.5, count: 1, ratio: 12.5 / 147.5 },
    ])
  })

  it('filters by month, kind, category and search, then sorts newest first', () => {
    const entries = [meal, salary, transport, lastMonth]
    expect(filterLedgerEntries(entries, { month: '2026-12' }).map((entry) => entry.id)).toEqual(['l1', 'l2', 'l3'])
    expect(filterLedgerEntries(entries, { kind: 'income' }).map((entry) => entry.id)).toEqual(['l2'])
    expect(filterLedgerEntries(entries, { category: '交通' }).map((entry) => entry.id)).toEqual(['l3'])
    expect(filterLedgerEntries(entries, { search: '地铁' }).map((entry) => entry.id)).toEqual(['l3'])
    expect(sortLedgerEntries(entries).map((entry) => entry.id)).toEqual(['l3', 'l2', 'l1', 'l4'])
  })

  it('shifts month keys across year boundaries', () => {
    expect(shiftLedgerMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftLedgerMonth('2026-01', -1)).toBe('2025-12')
  })
})

describe('ledger backup compatibility', () => {
  it('exports version 3 with ledger records and round-trips them', () => {
    const backup = createBackup([asset], settings, [meal, salary])
    expect(backup.version).toBe(3)
    const imported = parseBackup(JSON.parse(JSON.stringify(backup)))
    expect(imported.assets).toHaveLength(1)
    expect(imported.ledger).toEqual([meal, salary])
  })

  it('imports version 1 and 2 backups with an empty ledger', () => {
    const v2 = parseBackup({ version: 2, assets: [asset], settings })
    expect(v2.ledger).toEqual([])
    const v1 = parseBackup({ version: 1, assets: [asset] })
    expect(v1.ledger).toEqual([])
  })

  it('rejects malformed ledger records before replacing data', () => {
    const bad = [
      { id: 'x', kind: 'expense', amountCny: 0, date: '2026-12-01' },
      { id: 'x', kind: 'transfer', amountCny: 10, date: '2026-12-01' },
      { id: '', kind: 'expense', amountCny: 10, date: '2026-12-01' },
      { id: 'x', kind: 'expense', amountCny: 10, date: '2026-02-30' },
      { id: 'x', kind: 'expense', amountCny: -1, date: '2026-12-01' },
    ]
    for (const entry of bad) {
      expect(() => parseBackup({ version: 3, assets: [], ledger: [entry] })).toThrow('未导入任何数据')
    }
    expect(() => parseBackup({ version: 3, assets: [], ledger: [meal, meal] })).toThrow('未导入任何数据')
    expect(() => parseBackup({ version: 3, assets: [], ledger: 'oops' })).toThrow('未导入任何数据')
  })
})

describe('ledger storage', () => {
  it('keeps assets, settings and ledger records together when replacing data', async () => {
    await replaceAllData([asset], settings, [meal, salary])
    expect(await loadAssets()).toHaveLength(1)
    expect((await loadLedgerEntries()).map((entry) => entry.id).sort()).toEqual(['l1', 'l2'])
  })

  it('saves, updates and deletes a ledger record', async () => {
    await replaceAllData([asset], settings, [])
    await saveLedgerEntry(meal)
    await saveLedgerEntry({ ...meal, amountCny: 42, note: '午饭加饮料' })
    expect(await loadLedgerEntries()).toMatchObject([{ id: 'l1', amountCny: 42, note: '午饭加饮料' }])
    await deleteLedgerEntry('l1')
    expect(await loadLedgerEntries()).toEqual([])
    expect(await loadAssets()).toHaveLength(1)
  })

  it('clears ledger records when importing an older backup without ledger data', async () => {
    await replaceAllData([asset], settings, [meal])
    await replaceAllData([asset], settings)
    expect(await loadLedgerEntries()).toEqual([])
    expect(await loadAssets()).toHaveLength(1)
  })
})
