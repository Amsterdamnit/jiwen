import type { Settings } from '../types'

export const defaultSettings: Settings = {
  dailyCostMode: 'inclusive',
  theme: 'system',
  hasSeededDemoData: false,
  customSubcategories: [],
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
