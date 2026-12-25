import { describe, expect, it } from 'vitest'
import { computeAsset, formatCny, groupAssetsByEvent, summarizePortfolio } from './calculations'
import type { Asset, Settings } from '../types'

const settings: Settings = { dailyCostMode: 'inclusive', theme: 'system', hasSeededDemoData: true, customSubcategories: [] }
const asset: Asset = {
  id: '1', name: '电脑', category: '数码', subcategory: '笔记本', valueTrackingEnabled: true,
  purchasePriceCny: 1000, purchaseDate: '2026-01-01', photoDataUrl: '', note: '', createdAt: '', updatedAt: '',
}

describe('daily cost calculations', () => {
  it('counts the purchase day in inclusive mode', () => {
    expect(computeAsset(asset, settings, '2026-01-10').daysHeld).toBe(10)
  })

  it('summarizes portfolio totals and rankings', () => {
    const summary = summarizePortfolio([asset], settings, '2026-01-10')
    expect(summary.totalPurchase).toBe(1000)
    expect(summary.recentYearPurchase).toBe(1000)
    expect(summary.totalDailyCost).toBe(100)
  })

  it('only includes the rolling 365-day window in recent investment', () => {
    const olderAsset = { ...asset, id: 'older', purchaseDate: '2025-01-10', purchasePriceCny: 500 }
    const summary = summarizePortfolio([asset, olderAsset], settings, '2026-01-10')

    expect(summary.totalPurchase).toBe(1500)
    expect(summary.recentYearPurchase).toBe(1000)
  })

  it('formats CNY values with two decimals', () => {
    expect(formatCny(12)).toBe('¥12.00')
  })

  it('freezes daily cost on the sale date', () => {
    const sold = { ...asset, soldDate: '2026-01-05', soldPriceCny: 400 }

    expect(computeAsset(sold, settings, '2026-01-10')).toMatchObject({ daysHeld: 5, dailyCost: 200 })
    expect(computeAsset(sold, settings, '2026-03-01')).toMatchObject({ daysHeld: 5, dailyCost: 200 })
    expect(computeAsset(sold, settings, '2026-01-10').soldPriceCny).toBe(400)
  })

  it('also freezes daily cost for damaged and retired items without a sale price', () => {
    const damaged = { ...asset, endReason: 'damaged' as const, soldDate: '2026-01-05' }
    const retired = { ...asset, endReason: 'retired' as const, soldDate: '2026-01-05' }

    expect(computeAsset(damaged, settings, '2026-03-01')).toMatchObject({ daysHeld: 5, dailyCost: 200 })
    expect(computeAsset(damaged, settings, '2026-03-01').soldPriceCny).toBeUndefined()
    expect(computeAsset(retired, settings, '2026-03-01')).toMatchObject({ daysHeld: 5, dailyCost: 200 })
  })

  it('groups event-tagged items with separate totals and excludes them from other groups', () => {
    const normal = { ...asset, id: 'normal' }
    const gameA = { ...asset, id: 'game-a', event: '游戏消费', purchasePriceCny: 500 }
    const gameB = { ...asset, id: 'game-b', event: '游戏消费', purchasePriceCny: 300 }
    const trip = { ...asset, id: 'trip', event: '202507-202509', purchasePriceCny: 900 }

    const groups = groupAssetsByEvent([normal, gameA, gameB, trip], settings, '2026-01-10')

    expect(groups.map((group) => group.name)).toEqual(['202507-202509', '游戏消费'])
    const game = groups.find((group) => group.name === '游戏消费')!
    expect(game.assets.map((item) => item.id)).toEqual(['game-a', 'game-b'])
    expect(game.summary.totalPurchase).toBe(800)
    expect(game.summary.totalDailyCost).toBe(80)
    expect(game.summary.assetCount).toBe(2)
    expect(game.soldTotal).toBe(0)
  })

  it('totals sale proceeds per event alongside purchase totals', () => {
    const sold = { ...asset, id: 'sold', event: '摄影', purchasePriceCny: 1000, soldPriceCny: 600, soldDate: '2026-01-05' }
    const kept = { ...asset, id: 'kept', event: '摄影', purchasePriceCny: 500 }

    const [group] = groupAssetsByEvent([sold, kept], settings, '2026-01-10')

    expect(group.summary.totalPurchase).toBe(1500)
    expect(group.soldTotal).toBe(600)
  })
})
