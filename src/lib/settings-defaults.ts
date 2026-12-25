import { canonicalizeItemCategoryPair, type DeletedSubcategory, type Settings } from '../types'

export const defaultSettings: Settings = {
  dailyCostMode: 'inclusive',
  theme: 'system',
  hasSeededDemoData: false,
  customSubcategories: [],
  deletedSubcategories: [],
  archivedEvents: [],
}

export function normalizeArchivedEvents(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const names = new Set<string>()
  for (const item of value) {
    if (typeof item !== 'string') continue
    const name = item.trim()
    if (name) names.add(name)
  }
  return [...names].sort((a, b) => a.localeCompare(b, 'zh-CN'))
}

export function normalizeDeletedSubcategories(value: unknown): DeletedSubcategory[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const result: DeletedSubcategory[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue
    const raw = item as { category?: unknown; name?: unknown }
    if (typeof raw.category !== 'string' || typeof raw.name !== 'string') continue
    const pair = canonicalizeItemCategoryPair(raw.category, raw.name)
    if (!raw.category.trim() || !pair.subcategory) continue
    const key = `${pair.category}::${pair.subcategory}`
    if (seen.has(key)) continue
    seen.add(key)
    result.push({ category: pair.category, name: pair.subcategory })
  }
  return result
}
