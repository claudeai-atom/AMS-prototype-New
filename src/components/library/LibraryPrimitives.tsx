import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns3,
  FileQuestion,
  Filter,
  HelpCircle,
  Inbox,
  Lock,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { WHATS_THIS_GLOSSARY } from '../../lib/libraryRules';
import { cn } from '../../lib/utils';
import { Button } from '../ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';

export function PageHeader({
  title,
  subtitle,
  backLabel,
  onBack,
  actions,
}: {
  title: string;
  subtitle?: string;
  backLabel?: string;
  onBack?: () => void;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
      <div className="min-w-0 space-y-1">
        {backLabel && onBack && (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{backLabel}</span>
          </button>
        )}
        <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          {title}
        </h1>
        {subtitle && (
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-3xl">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export function StatusChip({
  label,
  tone = 'neutral',
  icon,
}: {
  label: string;
  tone?: 'neutral' | 'amber' | 'indigo' | 'emerald' | 'rose' | 'slate';
  icon?: ReactNode;
}) {
  const styles: Record<string, string> = {
    neutral:
      'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
    slate:
      'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
    amber:
      'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200',
    indigo:
      'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200',
    emerald:
      'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200',
    rose:
      'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200',
  };

  const Icon =
    tone === 'emerald'
      ? CheckCircle2
      : tone === 'amber'
      ? Clock
      : tone === 'rose'
      ? AlertCircle
      : tone === 'indigo'
      ? Check
      : null;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap shrink-0',
        styles[tone]
      )}
    >
      {icon ?? (Icon ? <Icon className="h-3 w-3 shrink-0" /> : null)}
      <span>{label}</span>
    </span>
  );
}

export function WhatsThisPopover({
  term,
  inlineLabel,
}: {
  term: keyof typeof WHATS_THIS_GLOSSARY;
  inlineLabel?: string;
}) {
  const entry = WHATS_THIS_GLOSSARY[term];
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-1 rounded px-1 py-0.5 text-[11px] font-medium text-indigo-700 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-950/50 cursor-pointer"
          aria-label={`What's this? ${entry.title}`}
        >
          <HelpCircle className="h-3 w-3 shrink-0" />
          <span>{inlineLabel ?? "What's this?"}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-3 text-xs space-y-1.5">
        <div className="font-semibold text-slate-900 dark:text-slate-100">{entry.title}</div>
        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{entry.body}</p>
      </PopoverContent>
    </Popover>
  );
}

export function SaveIndicator({
  status,
  onRetry,
}: {
  status: { state: 'idle' | 'saving' | 'saved' | 'error'; timeLabel?: string };
  onRetry?: () => void;
}) {
  if (status.state === 'idle') return null;
  return (
    <div aria-live="polite" className="flex items-center gap-2 text-xs">
      {status.state === 'saving' && (
        <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
          <RefreshCw className="h-3.5 w-3.5 animate-spin" />
          <span>Saving…</span>
        </span>
      )}
      {status.state === 'saved' && (
        <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>Saved {status.timeLabel ?? ''}</span>
        </span>
      )}
      {status.state === 'error' && (
        <span className="inline-flex items-center gap-1.5 text-rose-700 dark:text-rose-400">
          <AlertTriangle className="h-3.5 w-3.5" />
          <span>Not saved, Retry</span>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="underline font-medium cursor-pointer"
            >
              Retry
            </button>
          )}
        </span>
      )}
    </div>
  );
}

export function ErrorSummary({
  errors,
  title = 'Fix the following before continuing',
}: {
  errors: Array<{ field: string; label: string; message: string }>;
  title?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (errors.length > 0 && ref.current) {
      ref.current.focus();
    }
  }, [errors.length]);

  if (errors.length === 0) return null;
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      className="rounded-xl border border-rose-300 bg-rose-50 p-3.5 text-xs text-rose-900 focus:outline-none focus:ring-2 focus:ring-rose-500 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-100"
    >
      <div className="flex items-center gap-2 font-semibold">
        <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
        <span>
          {title} ({errors.length})
        </span>
      </div>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        {errors.map((err, i) => (
          <li key={`${err.field}-${i}`}>
            <button
              type="button"
              onClick={() => {
                const el = document.getElementById(err.field);
                if (el) {
                  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  el.focus();
                }
              }}
              className="text-left underline decoration-rose-400 underline-offset-2 hover:text-rose-700 dark:hover:text-rose-200 cursor-pointer"
            >
              {err.message}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface ActiveFilterChip {
  key: string;
  label: string;
  onRemove: () => void;
}

export function FilterBar({
  search,
  onSearchChange,
  searchPlaceholder = 'Search…',
  quickFilters,
  moreFiltersContent,
  activeChips,
  onClearAll,
  shownCount,
  totalCount,
}: {
  search: string;
  onSearchChange: (val: string) => void;
  searchPlaceholder?: string;
  quickFilters?: ReactNode;
  moreFiltersContent?: ReactNode;
  activeChips: ActiveFilterChip[];
  onClearAll: () => void;
  shownCount: number;
  totalCount?: number;
}) {
  const [moreOpen, setMoreOpen] = useState(false);

  return (
    <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>
        {quickFilters}
        {moreFiltersContent && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setMoreOpen(true)}
            className="h-8 text-xs"
          >
            <Filter className="h-3.5 w-3.5" />
            <span>More filters</span>
          </Button>
        )}
        <span
          aria-live="polite"
          className="ml-auto text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400"
        >
          {shownCount}
          {totalCount !== undefined ? ` of ${totalCount}` : ''} shown
        </span>
      </div>

      {activeChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={chip.onRemove}
              className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-800 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200 cursor-pointer"
            >
              <span>{chip.label}</span>
              <X className="h-3 w-3" />
            </button>
          ))}
          <button
            type="button"
            onClick={onClearAll}
            className="text-[11px] font-medium text-slate-600 hover:text-slate-900 underline ml-1 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
          >
            Clear all
          </button>
        </div>
      )}

      {moreFiltersContent && (
        <DetailSheet
          open={moreOpen}
          onClose={() => setMoreOpen(false)}
          title="More filters"
          subtitle="Narrow results without losing your current tab."
        >
          <div className="space-y-4">
            {moreFiltersContent}
            <div className="flex items-center justify-between border-t border-slate-200 pt-3 dark:border-slate-800">
              <Button type="button" variant="outline" size="sm" onClick={onClearAll}>
                Clear all
              </Button>
              <Button type="button" size="sm" onClick={() => setMoreOpen(false)}>
                Apply filters
              </Button>
            </div>
          </div>
        </DetailSheet>
      )}
    </div>
  );
}

export interface DataTableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right';
  numeric?: boolean;
  optional?: boolean;
  sortValue?: (row: T) => string | number;
  render: (row: T) => ReactNode;
}

export function DataTable<T>({
  rows,
  rowKey,
  columns,
  onRowClick,
  renderPhoneCard,
  pageSize = 25,
  emptySlot,
}: {
  rows: T[];
  rowKey: (row: T) => string;
  columns: DataTableColumn<T>[];
  onRowClick?: (row: T) => void;
  renderPhoneCard: (row: T) => {
    title: string;
    subtitle?: string;
    badge?: ReactNode;
    facts: Array<{ label: string; value: string }>;
  };
  pageSize?: number;
  emptySlot?: ReactNode;
}) {
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [hiddenCols, setHiddenCols] = useState<string[]>(() =>
    columns.filter((c) => c.optional).map((c) => c.key)
  );

  useEffect(() => {
    setPage(1);
  }, [rows.length]);

  const sorted = useMemo(() => {
    if (!sortKey) return rows;
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return rows;
    const copy = [...rows];
    copy.sort((a, b) => {
      const va = col.sortValue!(a);
      const vb = col.sortValue!(b);
      if (typeof va === 'number' && typeof vb === 'number') {
        return sortDir === 'asc' ? va - vb : vb - va;
      }
      return sortDir === 'asc'
        ? String(va).localeCompare(String(vb))
        : String(vb).localeCompare(String(va));
    });
    return copy;
  }, [rows, sortKey, sortDir, columns]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = sorted.slice((safePage - 1) * pageSize, safePage * pageSize);

  const visibleColumns = columns.filter((c) => !hiddenCols.includes(c.key));
  const optionalCols = columns.filter((c) => c.optional);

  if (rows.length === 0 && emptySlot) {
    return <>{emptySlot}</>;
  }

  return (
    <div className="space-y-3">
      {optionalCols.length > 0 && (
        <div className="hidden md:flex justify-end">
          <Popover>
            <PopoverTrigger asChild>
              <Button type="button" variant="outline" size="sm" className="h-7 text-[11px]">
                <Columns3 className="h-3.5 w-3.5" />
                <span>Columns</span>
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-52 p-2.5 text-xs space-y-1.5">
              <div className="font-semibold text-slate-700 dark:text-slate-200 px-1">
                Optional columns
              </div>
              {optionalCols.map((col) => {
                const visible = !hiddenCols.includes(col.key);
                return (
                  <label
                    key={col.key}
                    className="flex items-center gap-2 rounded px-1.5 py-1 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={visible}
                      onChange={() =>
                        setHiddenCols((prev) =>
                          visible ? [...prev, col.key] : prev.filter((k) => k !== col.key)
                        )
                      }
                    />
                    <span>{col.header}</span>
                  </label>
                );
              })}
            </PopoverContent>
          </Popover>
        </div>
      )}

      {/* Desktop Table */}
      <div className="hidden md:block rounded-xl border border-slate-200 bg-white overflow-x-auto dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/90 dark:text-slate-300">
            <tr>
              {visibleColumns.map((col, idx) => (
                <th
                  key={col.key}
                  className={cn(
                    'px-3.5 py-2.5 whitespace-nowrap',
                    idx === 0 &&
                      'sticky left-0 z-20 bg-slate-50 dark:bg-slate-800/95 border-r border-slate-100 dark:border-slate-800',
                    col.align === 'right' && 'text-right'
                  )}
                >
                  {col.sortValue ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (sortKey === col.key) {
                          setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                        } else {
                          setSortKey(col.key);
                          setSortDir('asc');
                        }
                      }}
                      className={cn(
                        'inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer',
                        col.align === 'right' && 'flex-row-reverse'
                      )}
                    >
                      <span>{col.header}</span>
                      {sortKey === col.key ? (
                        sortDir === 'asc' ? (
                          <ArrowUp className="h-3 w-3" />
                        ) : (
                          <ArrowDown className="h-3 w-3" />
                        )
                      ) : (
                        <ArrowUpDown className="h-3 w-3 opacity-40" />
                      )}
                    </button>
                  ) : (
                    col.header
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {pagedRows.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={() => onRowClick?.(row)}
                className={cn(
                  'hover:bg-slate-50/90 dark:hover:bg-slate-800/40 transition-colors',
                  onRowClick && 'cursor-pointer'
                )}
              >
                {visibleColumns.map((col, idx) => (
                  <td
                    key={col.key}
                    className={cn(
                      'px-3.5 py-2.5 align-middle',
                      idx === 0 &&
                        'sticky left-0 bg-white dark:bg-slate-900 border-r border-slate-100 dark:border-slate-800 font-medium text-slate-900 dark:text-slate-100',
                      col.align === 'right' && 'text-right',
                      col.numeric && 'font-mono tabular-nums'
                    )}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Phone Cards (< md) */}
      <div className="space-y-2.5 md:hidden">
        {pagedRows.map((row) => {
          const card = renderPhoneCard(row);
          return (
            <div
              key={rowKey(row)}
              className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {card.title}
                  </div>
                  {card.subtitle && (
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {card.subtitle}
                    </div>
                  )}
                </div>
                {card.badge}
              </div>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
                {card.facts.slice(0, 4).map((f) => (
                  <div key={f.label}>
                    <dt className="text-[11px] text-slate-500 dark:text-slate-400">{f.label}</dt>
                    <dd className="font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                      {f.value}
                    </dd>
                  </div>
                ))}
              </dl>
              {onRowClick && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="w-full min-h-[44px] text-xs"
                  onClick={() => onRowClick(row)}
                >
                  View details
                </Button>
              )}
            </div>
          );
        })}
      </div>

      {/* Pagination (25 rows/page) */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
          <span className="font-mono tabular-nums">
            Page {safePage} of {totalPages} · {sorted.length} total
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Previous</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function Stepper({
  steps,
  currentStep,
  onSelectStep,
}: {
  steps: Array<{ number: number; name: string }>;
  currentStep: number;
  onSelectStep?: (stepNumber: number) => void;
}) {
  const cur = steps.find((s) => s.number === currentStep) ?? steps[0];
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900 space-y-2.5">
      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
        Step {currentStep} of {steps.length}: {cur?.name}
      </div>
      <ol className="flex flex-wrap items-center gap-2">
        {steps.map((s) => {
          const isCurrent = s.number === currentStep;
          const isPast = s.number < currentStep;
          return (
            <li key={s.number}>
              <button
                type="button"
                onClick={() => onSelectStep?.(s.number)}
                disabled={!onSelectStep}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                  isCurrent
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-800 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-200'
                    : isPast
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                    : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-400'
                )}
              >
                <span className="font-mono tabular-nums">{s.number}.</span>
                <span>{s.name}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function StickyActionBar({
  saveStatus,
  onRetrySave,
  leftActions,
  rightActions,
}: {
  saveStatus: { state: 'idle' | 'saving' | 'saved' | 'error'; timeLabel?: string };
  onRetrySave?: () => void;
  leftActions?: ReactNode;
  rightActions?: ReactNode;
}) {
  return (
    <div className="sticky bottom-14 md:bottom-0 z-20 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
      <div className="flex flex-wrap items-center gap-2">
        {leftActions}
        <SaveIndicator status={saveStatus} onRetry={onRetrySave} />
      </div>
      <div className="flex flex-wrap items-center gap-2 ml-auto">{rightActions}</div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Confirm',
  destructive = false,
  reasonRequired = false,
  reasonLabel = 'Reason',
  extraContent,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  reasonRequired?: boolean;
  reasonLabel?: string;
  extraContent?: ReactNode;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setReason('');
      setError('');
    }
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-xs">
          {extraContent}
          {reasonRequired && (
            <div className="space-y-1">
              <label className="font-medium text-slate-700 dark:text-slate-300">
                {reasonLabel} *
              </label>
              <input
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setError('');
                }}
                placeholder="At least 5 characters"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
              {error && <div className="text-rose-600 dark:text-rose-400">{error}</div>}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              variant={destructive ? 'destructive' : 'default'}
              onClick={() => {
                if (reasonRequired && reason.trim().length < 5) {
                  setError('Enter a reason of at least 5 characters.');
                  return;
                }
                onConfirm(reason.trim());
                onOpenChange(false);
              }}
            >
              {confirmLabel}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function DetailSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/40"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-xl flex-col border-l border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 text-xs">{children}</div>
        {footer && (
          <div className="border-t border-slate-200 px-5 py-3 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900 flex flex-wrap items-center justify-end gap-2">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function ChartCard({
  title,
  subtitle,
  chartSlot,
  tableSlot,
  legend,
  summary,
  showToggles,
  headerExtra,
  minHeightClass = 'min-h-[220px]',
  lazyReveal = false,
}: {
  title: string;
  subtitle?: string;
  chartSlot: ReactNode;
  tableSlot: ReactNode;
  legend?: ReactNode;
  summary?: string;
  showToggles?: Array<{ key: string; label: string; checked: boolean; onToggle: () => void }>;
  headerExtra?: ReactNode;
  minHeightClass?: string;
  lazyReveal?: boolean;
}) {
  const [mode, setMode] = useState<'chart' | 'table'>('chart');
  const [revealed, setRevealed] = useState(!lazyReveal);
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!lazyReveal || revealed) return;
    if (typeof IntersectionObserver === 'undefined') {
      setRevealed(true);
      return;
    }
    const node = hostRef.current;
    if (!node) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setRevealed(true);
          obs.disconnect();
        }
      },
      { rootMargin: '120px' }
    );
    obs.observe(node);
    return () => obs.disconnect();
  }, [lazyReveal, revealed]);

  return (
    <div
      ref={hostRef}
      className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
          {subtitle && (
            <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {headerExtra}
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setMode('chart')}
              className={cn(
                'rounded-md px-2.5 py-1 font-medium cursor-pointer',
                mode === 'chart'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 dark:text-slate-400'
              )}
            >
              Chart
            </button>
            <button
              type="button"
              onClick={() => setMode('table')}
              className={cn(
                'rounded-md px-2.5 py-1 font-medium cursor-pointer',
                mode === 'table'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 dark:text-slate-400'
              )}
            >
              Table
            </button>
          </div>
        </div>
      </div>
      {summary && (
        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">{summary}</p>
      )}
      {showToggles && showToggles.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 pt-0.5 text-xs">
          {showToggles.map((t) => (
            <label
              key={t.key}
              className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              <input type="checkbox" checked={t.checked} onChange={t.onToggle} />
              <span>{t.label}</span>
            </label>
          ))}
        </div>
      )}
      {legend && <div className="text-xs text-slate-600 dark:text-slate-400">{legend}</div>}
      <div className={minHeightClass}>
        {!revealed ? (
          <div className="h-[220px] rounded-lg bg-slate-50 dark:bg-slate-800/40 animate-pulse" />
        ) : mode === 'chart' ? (
          chartSlot
        ) : (
          tableSlot
        )}
      </div>
    </div>
  );
}

export function LibrarySkeleton() {
  return (
    <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Loading library">
      <div className="h-14 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
      <div className="h-12 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
      <div className="h-72 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
    </div>
  );
}

export function LibraryEmptyState({
  variant,
  title,
  description,
  ctaLabel,
  onCta,
}: {
  variant: 'nothing-yet' | 'no-match' | 'not-available';
  title: string;
  description: string;
  ctaLabel?: string;
  onCta?: () => void;
}) {
  const Icon =
    variant === 'no-match'
      ? FileQuestion
      : variant === 'not-available'
      ? Lock
      : Inbox;

  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white py-12 px-4 text-center dark:border-slate-700 dark:bg-slate-900">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-400">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
      <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">{description}</p>
      {ctaLabel && onCta && (
        <Button type="button" size="sm" className="mt-4" onClick={onCta}>
          {ctaLabel}
        </Button>
      )}
    </div>
  );
}
