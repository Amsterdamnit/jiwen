import {
  ledgerExpenseCategories,
  ledgerIncomeCategories,
  type LedgerEntry,
  type LedgerKind,
} from '../types'

export interface LedgerSummary {
  income: number
  expense: number
  balance: number
  entryCount: number
}

export interface LedgerCategoryTotal {
  category: string
  amount: number
  count: number
  ratio: number
}

export type LedgerKindFilter = 'all' | LedgerKind

export interface LedgerFilters {
  month?: string
  kind?: LedgerKindFilter
  category?: string
  search?: string
}

export function getLedgerCategories(kind: LedgerKind): readonly string[] {
  return kind === 'income' ? ledgerIncomeCategories : ledgerExpenseCategories
}

export function getLedgerMonthKey(dateKey: string) {
  return /^\d{4}-\d{2}/.test(dateKey) ? dateKey.slice(0, 7) : ''
}

export function isValidLedgerDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function normalizeLedgerEntry(entry: Partial<LedgerEntry>): LedgerEntry {
  const kind: LedgerKind = entry.kind === 'income' ? 'income' : 'expense'
  const amount = Number(entry.amountCny)
  const categories = getLedgerCategories(kind)
  const category = typeof entry.category === 'string' && entry.category.trim()
    ? entry.category.trim()
    : categories[categories.length - 1]
  const now = new Date().toISOString()

  return {
    id: typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim() : '',
    kind,
    amountCny: Number.isFinite(amount) ? Math.max(0, Math.round(amount * 100) / 100) : 0,
    category,
    date: isValidLedgerDateKey(entry.date) ? entry.date : '',
    note: typeof entry.note === 'string' ? entry.note.trim().slice(0, 200) : '',
    createdAt: typeof entry.createdAt === 'string' && entry.createdAt ? entry.createdAt : now,
    updatedAt: typeof entry.updatedAt === 'string' && entry.updatedAt ? entry.updatedAt : now,
  }
}

export function normalizeLedgerEntries(entries: unknown): LedgerEntry[] {
  if (!Array.isArray(entries)) return []
  return entries
    .filter((entry): entry is Partial<LedgerEntry> => Boolean(entry) && typeof entry === 'object' && !Array.isArray(entry))
    .map(normalizeLedgerEntry)
    .filter((entry) => entry.id && entry.date && entry.amountCny > 0)
}

export function filterLedgerEntries(entries: LedgerEntry[], filters: LedgerFilters = {}) {
  const month = filters.month
  const kind = filters.kind && filters.kind !== 'all' ? filters.kind : undefined
  const category = filters.category && filters.category !== 'all' ? filters.category : undefined
  const search = filters.search?.trim().toLowerCase()

  return entries.filter((entry) => {
    if (month && getLedgerMonthKey(entry.date) !== month) return false
    if (kind && entry.kind !== kind) return false
    if (category && entry.category !== category) return false
    if (search) {
      const haystack = `${entry.category} ${entry.note}`.toLowerCase()
      if (!haystack.includes(search)) return false
    }
    return true
  })
}

export function sortLedgerEntries(entries: LedgerEntry[]) {
  return [...entries].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1
    const aCreated = a.createdAt || ''
    const bCreated = b.createdAt || ''
    if (aCreated !== bCreated) return aCreated < bCreated ? 1 : -1
    return a.id < b.id ? 1 : -1
  })
}

export function summarizeLedger(entries: LedgerEntry[]): LedgerSummary {
  let income = 0
  let expense = 0
  for (const entry of entries) {
    if (entry.kind === 'income') income += entry.amountCny
    else expense += entry.amountCny
  }
  income = Math.round(income * 100) / 100
  expense = Math.round(expense * 100) / 100
  return {
    income,
    expense,
    balance: Math.round((income - expense) * 100) / 100,
    entryCount: entries.length,
  }
}

export function summarizeLedgerByCategory(entries: LedgerEntry[], kind: LedgerKind): LedgerCategoryTotal[] {
  const totals = new Map<string, { amount: number; count: number }>()
  let total = 0
  for (const entry of entries) {
    if (entry.kind !== kind) continue
    total += entry.amountCny
    const current = totals.get(entry.category) ?? { amount: 0, count: 0 }
    current.amount += entry.amountCny
    current.count += 1
    totals.set(entry.category, current)
  }

  return [...totals.entries()]
    .map(([category, value]) => ({
      category,
      amount: Math.round(value.amount * 100) / 100,
      count: value.count,
      ratio: total > 0 ? value.amount / total : 0,
    }))
    .sort((a, b) => b.amount - a.amount || a.category.localeCompare(b.category, 'zh-CN'))
}

export function formatLedgerDateHeading(dateKey: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey)
  if (!match) return dateKey
  return `${Number(match[2])}月${Number(match[3])}日`
}

export function formatLedgerMonthLabel(monthKey: string) {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey)
  if (!match) return monthKey
  return `${match[1]}年${Number(match[2])}月`
}

export function shiftLedgerMonth(monthKey: string, delta: number) {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey)
  if (!match) return monthKey
  const date = new Date(Number(match[1]), Number(match[2]) - 1 + delta, 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function parseLedgerAmount(value: string) {
  const trimmed = value.trim()
  if (!/^\d+(\.\d{0,2})?$/.test(trimmed)) return null
  const amount = Number(trimmed)
  if (!Number.isFinite(amount) || amount <= 0 || amount > 99999999.99) return null
  return Math.round(amount * 100) / 100
}
