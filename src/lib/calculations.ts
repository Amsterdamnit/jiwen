import { getItemStatus, type Asset, type DailyCostMode, type Settings } from '../types'
import { addLocalDays, diffLocalDays, toLocalDateKey } from './date'

export interface ComputedAsset extends Asset {
  daysHeld: number | null
  dailyCost: number | null
}

export interface PortfolioSummary {
  totalPurchase: number
  recentYearPurchase: number
  totalDailyCost: number
  averageDailyCost: number
  assetCount: number
  valueTrackedCount: number
  bestValue: ComputedAsset | null
  leastValue: ComputedAsset | null
}

export interface EventAssetGroup {
  name: string
  assets: ComputedAsset[]
  summary: PortfolioSummary
  /** Total sale/refund amount recorded for the items in this event. */
  soldTotal: number
}

function isValidDateKey(value: string | undefined): value is string {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value))
}

export function getHeldDays(
  purchaseDate: string,
  mode: DailyCostMode,
  todayKey = toLocalDateKey(),
  soldDate?: string,
) {
  // A sold item stops accruing daily cost on its sale date. Ignore future or
  // malformed sale dates so they can never extend the holding period.
  const endKey = isValidDateKey(soldDate) && soldDate <= todayKey ? soldDate : todayKey
  const elapsedDays = diffLocalDays(purchaseDate, endKey)
  const rawDays = mode === 'inclusive' ? elapsedDays + 1 : elapsedDays

  return Math.max(1, rawDays)
}

export function calculateDailyCost(
  purchasePriceCny: number,
  purchaseDate: string,
  mode: DailyCostMode,
  todayKey = toLocalDateKey(),
) {
  return purchasePriceCny / getHeldDays(purchaseDate, mode, todayKey)
}

export function computeAsset(
  asset: Asset,
  settings: Pick<Settings, 'dailyCostMode'>,
  todayKey = toLocalDateKey(),
): ComputedAsset {
  const daysHeld = asset.purchaseDate
    ? getHeldDays(asset.purchaseDate, settings.dailyCostMode, todayKey, asset.soldDate)
    : null

  if (!asset.valueTrackingEnabled) {
    return {
      ...asset,
      daysHeld,
      dailyCost: null,
    }
  }

  return {
    ...asset,
    daysHeld,
    dailyCost: daysHeld === null ? null : asset.purchasePriceCny / daysHeld,
  }
}

export function summarizePortfolio(
  assets: Asset[],
  settings: Pick<Settings, 'dailyCostMode'>,
  todayKey = toLocalDateKey(),
): PortfolioSummary {
  const computed = assets.map((asset) => computeAsset(asset, settings, todayKey))
  const valueTracked = computed.filter(
    (asset) => asset.valueTrackingEnabled && asset.dailyCost !== null,
  )
  const totalPurchase = computed.reduce(
    (total, asset) => total + (asset.purchasePriceCny > 0 ? asset.purchasePriceCny : 0),
    0,
  )
  const recentYearStart = addLocalDays(todayKey, -364)
  const recentYearPurchase = computed.reduce((total, asset) => {
    if (asset.purchasePriceCny <= 0) return total
    if (!/^\d{4}-\d{2}-\d{2}$/.test(asset.purchaseDate)) return total
    if (asset.purchaseDate < recentYearStart || asset.purchaseDate > todayKey) return total
    return total + asset.purchasePriceCny
  }, 0)
  const totalDailyCost = valueTracked.reduce((total, asset) => total + (asset.dailyCost ?? 0), 0)
  const averageDailyCost = valueTracked.length ? totalDailyCost / valueTracked.length : 0
  const byDailyCost = [...valueTracked].sort((a, b) => (a.dailyCost ?? 0) - (b.dailyCost ?? 0))

  return {
    totalPurchase,
    recentYearPurchase,
    totalDailyCost,
    averageDailyCost,
    assetCount: computed.length,
    valueTrackedCount: valueTracked.length,
    bestValue: byDailyCost[0] ?? null,
    leastValue: byDailyCost.at(-1) ?? null,
  }
}

export function formatCny(value: number) {
  return `¥${value.toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

export function formatDailyCny(value: number) {
  return `${formatCny(value)}/天`
}

export function formatAssetDailyCost(asset: Pick<ComputedAsset, 'dailyCost'>) {
  return asset.dailyCost === null ? '仅记录' : formatDailyCny(asset.dailyCost)
}

/**
 * Event-tagged items are tracked per event apart from the main collection.
 * An item marked `alsoInMainList` appears in both, but each list still counts
 * the underlying record only once.
 */
export function groupAssetsByEvent(
  assets: Asset[],
  settings: Pick<Settings, 'dailyCostMode'>,
  todayKey = toLocalDateKey(),
): EventAssetGroup[] {
  const grouped = new Map<string, Asset[]>()

  for (const asset of assets) {
    if (asset.kind === 'service') continue
    const name = asset.event?.trim()
    if (!name) continue
    const list = grouped.get(name)
    if (list) list.push(asset)
    else grouped.set(name, [asset])
  }

  return [...grouped.entries()]
    .map(([name, items]) => {
      const computed = items
        .map((item) => computeAsset(item, settings, todayKey))
        .sort((a, b) => {
          if (a.dailyCost === null && b.dailyCost === null) return 0
          if (a.dailyCost === null) return 1
          if (b.dailyCost === null) return -1
          return b.dailyCost - a.dailyCost
        })

      return {
        name,
        assets: computed,
        summary: summarizePortfolio(items, settings, todayKey),
        soldTotal: items.reduce(
          (total, item) => total + (getItemStatus(item) === 'sold' ? item.soldPriceCny ?? 0 : 0),
          0,
        ),
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
}
