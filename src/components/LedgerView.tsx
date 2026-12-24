import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus, Search, Trash2, X } from 'lucide-react'
import { createAssetId } from '../lib/asset-id'
import { formatCny } from '../lib/calculations'
import {
  filterLedgerEntries,
  formatLedgerDateHeading,
  formatLedgerMonthLabel,
  getLedgerCategories,
  getLedgerMonthKey,
  parseLedgerAmount,
  shiftLedgerMonth,
  sortLedgerEntries,
  summarizeLedger,
  summarizeLedgerByCategory,
  type LedgerKindFilter,
} from '../lib/ledger'
import type { LedgerEntry, LedgerKind } from '../types'
import { ThemeDatePicker } from './ThemeDatePicker'
import './LedgerView.css'

type LedgerViewProps = {
  entries: LedgerEntry[]
  todayKey: string
  onSave: (entry: LedgerEntry) => Promise<void>
  onDelete: (id: string) => Promise<void>
}

type LedgerSheetState = { entry: LedgerEntry | null }

export function LedgerView({ entries, todayKey, onSave, onDelete }: LedgerViewProps) {
  const currentMonth = getLedgerMonthKey(todayKey)
  const [month, setMonth] = useState(currentMonth)
  const [kindFilter, setKindFilter] = useState<LedgerKindFilter>('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [sheet, setSheet] = useState<LedgerSheetState | null>(null)

  useEffect(() => {
    function handleBack() {
      setSheet(null)
    }
    window.addEventListener('jiwen:close-ledger-layer', handleBack)
    return () => window.removeEventListener('jiwen:close-ledger-layer', handleBack)
  }, [])

  const monthEntries = useMemo(
    () => entries.filter((entry) => getLedgerMonthKey(entry.date) === month),
    [entries, month],
  )
  const summary = useMemo(() => summarizeLedger(monthEntries), [monthEntries])
  const breakdownKind: LedgerKind = kindFilter === 'income' ? 'income' : 'expense'
  const breakdown = useMemo(
    () => summarizeLedgerByCategory(monthEntries, breakdownKind),
    [monthEntries, breakdownKind],
  )
  const breakdownCount = monthEntries.filter((entry) => entry.kind === breakdownKind).length

  const categoryOptions = useMemo(() => {
    const options = new Set<string>()
    const kinds: LedgerKind[] = kindFilter === 'all' ? ['expense', 'income'] : [kindFilter]
    for (const kind of kinds) {
      for (const category of getLedgerCategories(kind)) options.add(category)
    }
    for (const entry of monthEntries) options.add(entry.category)
    return [...options]
  }, [kindFilter, monthEntries])

  const visibleEntries = useMemo(
    () => sortLedgerEntries(filterLedgerEntries(entries, {
      month,
      kind: kindFilter,
      category: categoryFilter,
      search,
    })),
    [entries, month, kindFilter, categoryFilter, search],
  )

  const groups = useMemo(() => {
    const grouped: { date: string; entries: LedgerEntry[] }[] = []
    for (const entry of visibleEntries) {
      const last = grouped[grouped.length - 1]
      if (last && last.date === entry.date) last.entries.push(entry)
      else grouped.push({ date: entry.date, entries: [entry] })
    }
    return grouped
  }, [visibleEntries])

  function changeMonth(delta: number) {
    setMonth((current) => shiftLedgerMonth(current, delta))
  }

  function changeKindFilter(next: LedgerKindFilter) {
    setKindFilter(next)
    setCategoryFilter('all')
  }

  return (
    <section className="stack ledger-view">
      <div className="ledger-month-bar">
        <button className="icon-button" type="button" aria-label="上个月" onClick={() => changeMonth(-1)}>
          <ChevronLeft size={18} />
        </button>
        <div className="ledger-month-label">
          <h2>{formatLedgerMonthLabel(month)}</h2>
          {month !== currentMonth && (
            <button type="button" className="ledger-month-reset" onClick={() => setMonth(currentMonth)}>回到本月</button>
          )}
        </div>
        <button className="icon-button" type="button" aria-label="下个月" onClick={() => changeMonth(1)}>
          <ChevronRight size={18} />
        </button>
      </div>

      <div className="ledger-summary" role="group" aria-label="本月汇总">
        <div className="ledger-summary-item">
          <span>本月支出</span>
          <strong>{formatCny(summary.expense)}</strong>
        </div>
        <div className="ledger-summary-item">
          <span>本月收入</span>
          <strong className="income">{formatCny(summary.income)}</strong>
        </div>
        <div className="ledger-summary-item">
          <span>结余</span>
          <strong className={summary.balance < 0 ? 'negative' : ''}>{formatCny(summary.balance)}</strong>
        </div>
      </div>

      <button className="ledger-add-button" type="button" onClick={() => setSheet({ entry: null })}>
        <Plus size={18} />
        记一笔
      </button>

      <div className="ledger-card ledger-breakdown">
        <div className="ledger-card-heading">
          <h3>{breakdownKind === 'expense' ? '本月支出分类' : '本月收入分类'}</h3>
          <span>{breakdownCount} 笔</span>
        </div>
        {breakdown.length === 0 ? (
          <p className="ledger-breakdown-empty">本月暂无{breakdownKind === 'expense' ? '支出' : '收入'}记录</p>
        ) : (
          <ul className="ledger-breakdown-list">
            {breakdown.map((item) => (
              <li key={item.category}>
                <div className="ledger-breakdown-row">
                  <span className="ledger-breakdown-name">{item.category}</span>
                  <span className="ledger-breakdown-amount">{formatCny(item.amount)}</span>
                  <span className="ledger-breakdown-ratio">{Math.round(item.ratio * 100)}%</span>
                </div>
                <div className="ledger-breakdown-track" aria-hidden="true">
                  <i style={{ width: `${Math.max(2, Math.round(item.ratio * 100))}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="ledger-filters">
        <div className="segmented ledger-kind-segmented" role="group" aria-label="收支筛选">
          {(['all', 'expense', 'income'] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              className={kindFilter === kind ? 'active' : ''}
              aria-pressed={kindFilter === kind}
              onClick={() => changeKindFilter(kind)}
            >
              {kind === 'all' ? '全部' : kind === 'expense' ? '支出' : '收入'}
            </button>
          ))}
        </div>
        <div className="ledger-filter-row">
          <label className="ledger-select-wrap">
            <span>分类</span>
            <select
              aria-label="按分类筛选"
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
            >
              <option value="all">全部分类</option>
              {categoryOptions.map((category) => (
                <option key={category} value={category}>{category}</option>
              ))}
            </select>
          </label>
          <label className="ledger-search-wrap">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              aria-label="搜索分类或备注"
              placeholder="搜索分类或备注"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        </div>
      </div>

      {visibleEntries.length === 0 ? (
        <div className="empty-state ledger-empty">
          <h2>{monthEntries.length === 0 ? '本月还没有记账' : '没有符合条件的记录'}</h2>
          <p>{monthEntries.length === 0 ? '点击「记一笔」开始记录日常收支。' : '换个筛选条件或关键词再试试。'}</p>
        </div>
      ) : (
        <div className="ledger-day-list">
          {groups.map((group) => {
            const daySummary = summarizeLedger(group.entries)
            return (
              <section key={group.date} className="ledger-day">
                <header className="ledger-day-header">
                  <strong>{formatLedgerDateHeading(group.date)}</strong>
                  <span>
                    {daySummary.expense > 0 && `支 ${formatCny(daySummary.expense)}`}
                    {daySummary.expense > 0 && daySummary.income > 0 && ' · '}
                    {daySummary.income > 0 && `收 ${formatCny(daySummary.income)}`}
                  </span>
                </header>
                <ul className="ledger-list">
                  {group.entries.map((entry) => (
                    <li key={entry.id}>
                      <button
                        type="button"
                        className="ledger-row"
                        onClick={() => setSheet({ entry })}
                        aria-label={`${entry.kind === 'income' ? '收入' : '支出'} ${entry.category} ${formatCny(entry.amountCny)}${entry.note ? ` ${entry.note}` : ''}`}
                      >
                        <span className={`ledger-category-badge ${entry.kind}`} aria-hidden="true">
                          {entry.category.slice(0, 1)}
                        </span>
                        <span className="ledger-row-main">
                          <strong>{entry.category}</strong>
                          {entry.note && <em>{entry.note}</em>}
                        </span>
                        <span className={`ledger-amount ${entry.kind}`}>
                          {entry.kind === 'income' ? '+' : '-'}{formatCny(entry.amountCny)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
        </div>
      )}

      {sheet && (
        <LedgerEntrySheet
          key={sheet.entry?.id ?? 'new'}
          entry={sheet.entry}
          todayKey={todayKey}
          onClose={() => setSheet(null)}
          onSave={onSave}
          onDelete={onDelete}
        />
      )}
    </section>
  )
}

type LedgerFormState = {
  kind: LedgerKind
  amount: string
  category: string
  date: string
  note: string
}

function createFormState(entry: LedgerEntry | null, todayKey: string): LedgerFormState {
  if (entry) {
    return {
      kind: entry.kind,
      amount: String(entry.amountCny),
      category: entry.category,
      date: entry.date,
      note: entry.note,
    }
  }
  return {
    kind: 'expense',
    amount: '',
    category: getLedgerCategories('expense')[0],
    date: todayKey,
    note: '',
  }
}

function LedgerEntrySheet({
  entry,
  todayKey,
  onClose,
  onSave,
  onDelete,
}: {
  entry: LedgerEntry | null
  todayKey: string
  onClose: () => void
  onSave: (entry: LedgerEntry) => Promise<void>
  onDelete: (id: string) => Promise<void>
}) {
  const [form, setForm] = useState<LedgerFormState>(() => createFormState(entry, todayKey))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const categories = useMemo(() => {
    const list = getLedgerCategories(form.kind)
    return list.includes(form.category) ? list : [form.category, ...list]
  }, [form.kind, form.category])

  function changeKind(kind: LedgerKind) {
    if (kind === form.kind) return
    const nextCategories = getLedgerCategories(kind)
    setForm({
      ...form,
      kind,
      category: nextCategories.includes(form.category) ? form.category : nextCategories[0],
    })
  }

  async function submit() {
    if (saving) return
    const amountCny = parseLedgerAmount(form.amount)
    if (amountCny === null) {
      setError('请输入大于 0 且最多两位小数的金额')
      return
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date)) {
      setError('请选择日期')
      return
    }
    const now = new Date().toISOString()
    const nextEntry: LedgerEntry = {
      id: entry?.id ?? createAssetId(),
      kind: form.kind,
      amountCny,
      category: form.category || getLedgerCategories(form.kind)[0],
      date: form.date,
      note: form.note.trim().slice(0, 200),
      createdAt: entry?.createdAt ?? now,
      updatedAt: now,
    }
    setSaving(true)
    setError('')
    try {
      await onSave(nextEntry)
      onClose()
    } catch {
      setError('保存失败，请重试')
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    if (!entry || saving) return
    setSaving(true)
    setError('')
    try {
      await onDelete(entry.id)
      onClose()
    } catch {
      setError('删除失败，请重试')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="sheet-backdrop ledger-sheet-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget && !saving) onClose()
      }}
    >
      <section className="sheet ledger-sheet" role="dialog" aria-modal="true" aria-label={entry ? '编辑记账' : '新增记账'}>
        <div className="sheet-header">
          <h2>{entry ? '编辑记账' : '记一笔'}</h2>
          <button className="icon-button cancel-button" type="button" onClick={onClose} title="关闭" aria-label="关闭">
            <X size={18} />
          </button>
        </div>

        <div className="ledger-sheet-body">
          <div className="segmented ledger-kind-switch" role="group" aria-label="收支类型">
            {(['expense', 'income'] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                className={form.kind === kind ? 'active' : ''}
                aria-pressed={form.kind === kind}
                onClick={() => changeKind(kind)}
              >
                {kind === 'expense' ? '支出' : '收入'}
              </button>
            ))}
          </div>

          <label className="field ledger-amount-field">
            <span>金额（元）</span>
            <input
              className="ledger-amount-input"
              inputMode="decimal"
              placeholder="0.00"
              value={form.amount}
              onChange={(event) => setForm({ ...form, amount: event.target.value })}
            />
          </label>

          <div className="form-section">
            <span>分类</span>
            <div className="ledger-category-grid" role="group" aria-label="记账分类">
              {categories.map((category) => (
                <button
                  key={category}
                  type="button"
                  className={form.category === category ? 'active' : ''}
                  aria-pressed={form.category === category}
                  onClick={() => setForm({ ...form, category })}
                >
                  {category}
                </button>
              ))}
            </div>
          </div>

          <div className="field ledger-date-field">
            <span>日期</span>
            <ThemeDatePicker
              value={form.date}
              onChange={(date) => setForm({ ...form, date })}
              label="日期"
            />
          </div>

          <label className="field">
            <span>备注</span>
            <input
              placeholder="可选，例如和同事午餐"
              maxLength={200}
              value={form.note}
              onChange={(event) => setForm({ ...form, note: event.target.value })}
            />
          </label>

          {error && <p className="ledger-form-error" role="alert">{error}</p>}

          {confirmDelete ? (
            <div className="ledger-delete-confirm">
              <span>删除这笔记录？</span>
              <button type="button" onClick={() => setConfirmDelete(false)} disabled={saving}>取消</button>
              <button className="danger" type="button" onClick={() => void remove()} disabled={saving}>确认删除</button>
            </div>
          ) : (
            <div className="sheet-actions">
              {entry && (
                <button type="button" className="danger" onClick={() => setConfirmDelete(true)} disabled={saving}>
                  <Trash2 size={16} />
                  删除
                </button>
              )}
              <button type="button" className="primary" onClick={() => void submit()} disabled={saving}>
                {saving ? '保存中…' : '保存'}
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
