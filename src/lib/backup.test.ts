import { describe, expect, it } from 'vitest'
import { buildCsv, createBackup, parseBackup } from './backup'
import type { Asset, Settings } from '../types'

const asset: Asset = {
  id: '1', name: '相机', category: '数码', subcategory: '相机', valueTrackingEnabled: true,
  purchasePriceCny: 6000, purchaseDate: '2026-01-01', photoDataUrl: '', note: '旅行', createdAt: '', updatedAt: '',
}
const settings: Settings = { dailyCostMode: 'inclusive', theme: 'system', hasSeededDemoData: true, customSubcategories: [] }

describe('backup helpers', () => {
  it('parses a JSON backup created by export', () => {
    expect(parseBackup(createBackup([asset], settings)).assets[0].name).toBe('相机')
  })

  it('creates a CSV list for spreadsheet review', () => {
    expect(buildCsv([asset])).toContain('相机')
  })

  it('exports the current display category for a legacy item without changing service categories', () => {
    const csv = buildCsv([
      { ...asset, category: '日用', subcategory: '平底锅' },
      { ...asset, category: '家电', subcategory: '吹风机' },
      { ...asset, kind: 'service', serviceCategory: '生活服务', planName: '年卡' },
    ])
    expect(csv).toContain('"家居","平底锅"')
    expect(csv).toContain('"日用","吹风机"')
    expect(csv).toContain('"生活服务","年卡"')
  })

  it('migrates renamed service categories while importing an older backup', () => {
    const imported = parseBackup({
      version: 2,
      assets: [
        {
          ...asset,
          id: 'legacy-service',
          name: '背单词',
          kind: 'service',
          serviceCategory: '阅读学习',
          serviceAmountCny: 30,
        },
      ],
      settings,
    })

    expect(imported.assets[0].serviceCategory).toBe('学习教育')
  })

  it('accepts version 1 records without the newer optional fields', () => {
    expect(parseBackup({ version: 1, assets: [asset] }).assets[0].name).toBe('相机')
  })

  it('restores an old Other custom item into Daily without changing its name or service categories', () => {
    const imported = parseBackup({
      version: 2,
      assets: [
        { ...asset, category: '其他', subcategory: '纪念品', photoDataUrl: 'data:image/png;base64,AA==', note: '旧备注' },
        { ...asset, id: 'service', kind: 'service', category: '其他', serviceCategory: '其他', serviceAmountCny: 35 },
      ],
      settings: { ...settings, customSubcategories: [{ category: '其他', name: '纪念品', emoji: '✨', iconKey: 'books' }] },
    })
    expect(imported.assets[0]).toMatchObject({ category: '日用', subcategory: '纪念品', purchasePriceCny: 6000, photoDataUrl: 'data:image/png;base64,AA==', note: '旧备注' })
    expect(imported.settings.customSubcategories[0]).toMatchObject({ category: '日用', name: '纪念品', iconKey: 'books' })
    expect(imported.assets[1].serviceCategory).toBe('其他')
    const roundtrip = parseBackup(JSON.parse(JSON.stringify(createBackup(imported.assets, imported.settings))))
    expect(roundtrip).toEqual(imported)
  })

  it('round-trips purchase platform, sale details and event category', () => {
    const detailed: Asset = {
      ...asset,
      purchasePlatform: '京东',
      soldDate: '2026-06-01',
      soldPriceCny: 4500,
      event: '游戏消费',
    }
    const parsed = parseBackup(JSON.parse(JSON.stringify(createBackup([detailed], settings))))

    expect(parsed.assets[0]).toMatchObject({
      purchasePlatform: '京东',
      soldDate: '2026-06-01',
      soldPriceCny: 4500,
      event: '游戏消费',
    })
    expect(buildCsv([detailed])).toContain('"京东","2026-06-01","4500","游戏消费"')
  })

  it('round-trips items shared between an event and the main list', () => {
    const shared: Asset = { ...asset, event: '摄影', alsoInMainList: true }
    const parsed = parseBackup(JSON.parse(JSON.stringify(createBackup([shared], settings))))

    expect(parsed.assets[0]).toMatchObject({ event: '摄影', alsoInMainList: true })
    expect(buildCsv([shared])).toContain('"摄影","使用中","是"')
  })

  it('round-trips archived event names and rejects malformed ones', () => {
    const archived = { ...settings, archivedEvents: [' 摄影 ', '租房', '', '摄影'] }
    const parsed = parseBackup(JSON.parse(JSON.stringify(createBackup([asset], archived))))

    expect(parsed.settings.archivedEvents).toEqual(['摄影', '租房'])
    expect(() => parseBackup({ version: 3, assets: [asset], settings: { archivedEvents: '摄影' } }))
      .toThrow('未导入任何数据')
    expect(() => parseBackup({ version: 3, assets: [asset], settings: { archivedEvents: ['摄影', 7] } }))
      .toThrow('未导入任何数据')
  })

  it('round-trips damaged/retired/used statuses and removed categories', () => {
    const damaged: Asset = { ...asset, id: 'damaged', endReason: 'damaged', soldDate: '2026-06-01', soldPriceCny: 0 }
    const retired: Asset = { ...asset, id: 'retired', endReason: 'retired', soldDate: '2026-07-01' }
    const used: Asset = { ...asset, id: 'used', endReason: 'used', soldDate: '2026-08-01', soldPriceCny: 0 }
    const removed = {
      ...settings,
      deletedSubcategories: [
        { category: '数码' as const, name: '显示器' },
        { category: '数码' as const, name: '显示器' },
      ],
    }
    const parsed = parseBackup(JSON.parse(JSON.stringify(createBackup([damaged, retired, used], removed))))

    expect(parsed.assets[0]).toMatchObject({ endReason: 'damaged', soldDate: '2026-06-01' })
    expect(parsed.assets[1]).toMatchObject({ endReason: 'retired', soldDate: '2026-07-01' })
    expect(parsed.assets[2]).toMatchObject({ endReason: 'used', soldDate: '2026-08-01' })
    expect(parsed.settings.deletedSubcategories).toEqual([{ category: '数码', name: '显示器' }])
    expect(buildCsv([asset, damaged, retired, used])).toContain('"使用中"')
    expect(buildCsv([asset, damaged, retired, used])).toContain('"已损坏"')
    expect(buildCsv([asset, damaged, retired, used])).toContain('"已停用"')
    expect(buildCsv([asset, damaged, retired, used])).toContain('"已使用"')
  })

  it.each([
    { assets: [null] },
    { assets: [{ ...asset, name: '' }] },
    { assets: [{ ...asset, purchasePriceCny: -1 }] },
    { assets: [{ ...asset, purchaseDate: '2026-02-30' }] },
    { assets: [{ ...asset, soldPriceCny: -1 }] },
    { assets: [{ ...asset, soldDate: '2026-13-01' }] },
    { assets: [{ ...asset, event: 123 }] },
    { assets: [{ ...asset, alsoInMainList: 'yes' }] },
    { assets: [{ ...asset, endReason: 'lost' }] },
    { assets: [asset, asset] },
    { assets: [asset], settings: { customSubcategories: [null] } },
    { assets: [asset], settings: { deletedSubcategories: '显示器' } },
    { assets: [asset], settings: { deletedSubcategories: [{ category: '数码', name: 7 }] } },
  ])('rejects malformed backups before replacing data: %#', (payload) => {
    expect(() => parseBackup({ version: 2, ...payload })).toThrow('未导入任何数据')
  })
})
