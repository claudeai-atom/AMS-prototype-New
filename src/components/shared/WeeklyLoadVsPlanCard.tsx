import { AlertTriangle, ArrowRight, Ban, SlidersHorizontal } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { getAthleteWeekAvailabilityBands } from '../../lib/caseRules';
import {
  computeWeeklyLoadVsPlan,
  getWeeklyLoadWeekOptions,
  type WeeklyLoadVsPlanResult,
  type WeeklyLoadZone,
} from '../../lib/monitoring';
import { showActionToast } from '../../lib/toast';
import { cn, formatShortDate } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';

interface WeeklyLoadVsPlanCardProps {
  athleteId: string;
  variant: 'compact' | 'full';
  onOpenDetails?: () => void;
}

const ZONE_BADGE_CLASS: Record<WeeklyLoadZone, string> = {
  'Below plan':
    'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
  'On plan':
    'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300',
  'Above plan':
    'border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-800/70 dark:bg-sky-950/60 dark:text-sky-200',
};

function describeArc(cx: number, cy: number, r: number, startPct: number, endPct: number): string {
  const s = Math.max(0, Math.min(200, startPct));
  const e = Math.max(0, Math.min(200, endPct));
  const thetaStart = Math.PI * (1 - s / 200);
  const thetaEnd = Math.PI * (1 - e / 200);
  const x1 = cx + r * Math.cos(thetaStart);
  const y1 = cy - r * Math.sin(thetaStart);
  const x2 = cx + r * Math.cos(thetaEnd);
  const y2 = cy - r * Math.sin(thetaEnd);
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

function pctPoint(cx: number, cy: number, r: number, pct: number): { x: number; y: number } {
  const clamped = Math.max(0, Math.min(200, pct));
  const theta = Math.PI * (1 - clamped / 200);
  return {
    x: cx + r * Math.cos(theta),
    y: cy - r * Math.sin(theta),
  };
}

function WeeklyLoadSemicircleGauge({
  result,
  compact = false,
}: {
  result: WeeklyLoadVsPlanResult;
  compact?: boolean;
}) {
  const cx = 130;
  const cy = 122;
  const r = 86;
  const showReading = result.status === 'ready' && result.rawPct !== null;
  const needlePct = showReading ? Math.min(200, Math.max(0, result.rawPct!)) : null;
  const needleTip = needlePct !== null ? pctPoint(cx, cy, r - 10, needlePct) : null;

  const lowerTick = pctPoint(cx, cy, r + 15, result.lowerLimit);
  const upperTick = pctPoint(cx, cy, r + 15, result.upperLimit);

  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox="0 0 260 144"
        className={cn('overflow-visible', compact ? 'w-44 h-[98px]' : 'w-60 h-[132px]')}
        role="img"
        aria-label={
          showReading && result.displayPct !== null && result.zone
            ? `Weekly load vs plan gauge at ${result.displayPct} percent, ${result.zone}`
            : result.status === 'incomplete'
            ? 'Weekly load vs plan gauge: not enough data'
            : 'Weekly load vs plan gauge: no planned sessions to compare'
        }
      >
        {showReading ? (
          <>
            <path
              d={describeArc(cx, cy, r, 0, result.lowerLimit)}
              fill="none"
              strokeWidth={14}
              strokeLinecap="butt"
              className="stroke-slate-300 dark:stroke-slate-600"
            />
            <path
              d={describeArc(cx, cy, r, result.lowerLimit, result.upperLimit)}
              fill="none"
              strokeWidth={14}
              strokeLinecap="butt"
              className="stroke-blue-600 dark:stroke-blue-500"
            />
            <path
              d={describeArc(cx, cy, r, result.upperLimit, 200)}
              fill="none"
              strokeWidth={14}
              strokeLinecap="butt"
              className="stroke-sky-300 dark:stroke-sky-400/80"
            />
          </>
        ) : (
          <path
            d={describeArc(cx, cy, r, 0, 200)}
            fill="none"
            strokeWidth={14}
            strokeLinecap="butt"
            className="stroke-slate-200 dark:stroke-slate-800"
          />
        )}

        {/* Scale labels */}
        <text
          x={cx - r - 4}
          y={cy + 14}
          textAnchor="middle"
          className="fill-slate-400 font-mono text-[10px]"
        >
          0%
        </text>
        <text
          x={lowerTick.x - 4}
          y={lowerTick.y}
          textAnchor="end"
          className="fill-slate-400 font-mono text-[10px]"
        >
          {result.lowerLimit}%
        </text>
        <text
          x={upperTick.x + 4}
          y={upperTick.y}
          textAnchor="start"
          className="fill-slate-400 font-mono text-[10px]"
        >
          {result.upperLimit}%
        </text>
        <text
          x={cx + r + 4}
          y={cy + 14}
          textAnchor="middle"
          className="fill-slate-400 font-mono text-[10px]"
        >
          200%
        </text>

        {/* Needle only when all compared sessions are complete */}
        {showReading && needleTip && (
          <g>
            <line
              x1={cx}
              y1={cy}
              x2={needleTip.x}
              y2={needleTip.y}
              strokeWidth={3}
              strokeLinecap="round"
              className="stroke-slate-900 dark:stroke-slate-100"
            />
            <circle cx={cx} cy={cy} r={5.5} className="fill-slate-900 dark:fill-slate-100" />
            <circle cx={cx} cy={cy} r={2.2} className="fill-white dark:fill-slate-900" />
          </g>
        )}
      </svg>

      {showReading && result.displayPct !== null && result.zone ? (
        <div className="mt-1 flex flex-col items-center gap-1">
          <div className="flex items-baseline gap-1.5">
            <span
              className={cn(
                'font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100',
                compact ? 'text-xl' : 'text-2xl'
              )}
            >
              {result.displayPct}%
            </span>
            {result.rawPct! > 200 && (
              <span className="text-[10px] font-medium text-slate-500">(&gt;200% scale)</span>
            )}
          </div>
          <span
            className={cn(
              'inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium',
              ZONE_BADGE_CLASS[result.zone]
            )}
          >
            {result.zone}
          </span>
        </div>
      ) : result.status === 'incomplete' ? (
        <div className="mt-1 text-center">
          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Not enough data
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {result.outstandingCount} session{result.outstandingCount === 1 ? '' : 's'} outstanding
          </div>
        </div>
      ) : (
        <div className="mt-1 text-center">
          <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
            No planned sessions to compare
          </div>
        </div>
      )}
    </div>
  );
}

export function WeeklyLoadVsPlanCard({
  athleteId,
  variant,
  onOpenDetails,
}: WeeklyLoadVsPlanCardProps) {
  const { athletes, cases, sessions, demoClock, activeRole, settings, updateLoadPlanRanges } = useAmsStore();

  const weekOptions = useMemo(() => getWeeklyLoadWeekOptions(demoClock, 5), [demoClock]);
  const defaultWeekStart = weekOptions[0]?.weekStart ?? '';
  const [selectedWeekStart, setSelectedWeekStart] = useState(defaultWeekStart);

  useEffect(() => {
    setSelectedWeekStart(defaultWeekStart);
  }, [defaultWeekStart, athleteId]);

  const [editOpen, setEditOpen] = useState(false);
  const [lowerInput, setLowerInput] = useState(String(settings.loadPlanLowerPct ?? 80));
  const [upperInput, setUpperInput] = useState(String(settings.loadPlanUpperPct ?? 120));
  const [rangeError, setRangeError] = useState<string | null>(null);

  if (activeRole === 'Athlete') return null;

  const lowerLimit = settings.loadPlanLowerPct ?? 80;
  const upperLimit = settings.loadPlanUpperPct ?? 120;
  const effectiveWeekStart = variant === 'compact' ? defaultWeekStart : selectedWeekStart;

  const result = computeWeeklyLoadVsPlan(
    athleteId,
    sessions,
    demoClock,
    effectiveWeekStart,
    lowerLimit,
    upperLimit
  );

  const athObj = athletes.find((a) => a.id === athleteId);
  const weekBands = athObj
    ? getAthleteWeekAvailabilityBands(
        athObj,
        cases,
        sessions,
        demoClock,
        result.weekStart,
        result.weekEnd
      )
    : { unfitLabel: null, restrictedLabel: null };

  const openEditRanges = () => {
    setLowerInput(String(lowerLimit));
    setUpperInput(String(upperLimit));
    setRangeError(null);
    setEditOpen(true);
  };

  const handleSaveRanges = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedLower = Number(lowerInput);
    const parsedUpper = Number(upperInput);
    if (!Number.isFinite(parsedLower) || parsedLower < 1 || parsedLower >= 100) {
      setRangeError('Lower limit must be between 1% and 99% (under 100).');
      return;
    }
    if (!Number.isFinite(parsedUpper) || parsedUpper <= 100 || parsedUpper > 200) {
      setRangeError('Upper limit must be between 101% and 200% (over 100).');
      return;
    }
    const ok = updateLoadPlanRanges(parsedLower, parsedUpper);
    if (!ok) {
      setRangeError('Only Admin can update organisation ranges.');
      return;
    }
    setEditOpen(false);
    showActionToast(`Weekly load vs plan ranges updated (${Math.round(parsedLower)}%–${Math.round(parsedUpper)}%).`);
  };

  if (variant === 'compact') {
    return (
      <Card
        role="button"
        tabIndex={0}
        onClick={onOpenDetails}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenDetails?.();
          }
        }}
        className="cursor-pointer transition-colors hover:border-blue-300 dark:hover:border-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="text-xs">Weekly load vs plan</CardTitle>
              <div className="text-[11px] text-slate-400">So far</div>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400">
              Training load
              <ArrowRight className="h-3 w-3" />
            </span>
          </div>
        </CardHeader>
        <CardContent className="space-y-2.5 pt-0">
          <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-center sm:justify-between">
            <WeeklyLoadSemicircleGauge result={result} compact />
            <div className="grid w-full grid-cols-2 gap-2 text-xs sm:w-auto sm:min-w-[200px]">
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/60">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Planned</div>
                <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {result.status === 'none' ? '—' : `${result.plannedLoad.toLocaleString()} AU`}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/60">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Actual</div>
                <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {result.status === 'ready'
                    ? `${result.actualLoad.toLocaleString()} AU`
                    : result.status === 'incomplete'
                    ? 'Pending'
                    : '—'}
                </div>
              </div>
            </div>
          </div>
          {(weekBands.unfitLabel || weekBands.restrictedLabel) && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {weekBands.unfitLabel && (
                <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200">
                  <Ban className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{weekBands.unfitLabel}</span>
                </span>
              )}
              {weekBands.restrictedLabel && (
                <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200">
                  <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{weekBands.restrictedLabel}</span>
                </span>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  const updatedAtLabel = settings.loadPlanRangeUpdatedAt
    ? `${formatShortDate(settings.loadPlanRangeUpdatedAt.slice(0, 10))} at ${settings.loadPlanRangeUpdatedAt.slice(11, 16)}`
    : null;

  return (
    <>
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Weekly load vs plan</CardTitle>
              <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Compares training with the plan. It does not show whether the plan is right for this athlete.
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor={`week-select-${athleteId}`}>
                Select week
              </label>
              <select
                id={`week-select-${athleteId}`}
                value={effectiveWeekStart}
                onChange={(e) => setSelectedWeekStart(e.target.value)}
                className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                {weekOptions.map((opt) => (
                  <option key={opt.weekStart} value={opt.weekStart}>
                    {opt.label}
                  </option>
                ))}
              </select>

              {activeRole === 'Admin' && (
                <Button size="sm" variant="outline" onClick={openEditRanges}>
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Edit ranges
                </Button>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-[260px_1fr] md:items-center">
            <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-4 dark:border-slate-800 dark:bg-slate-900/40">
              <WeeklyLoadSemicircleGauge result={result} />
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950/40">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Planned load</div>
                  <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {result.status === 'none' ? '—' : `${result.plannedLoad.toLocaleString()} AU`}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950/40">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Actual load</div>
                  <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {result.status === 'ready'
                      ? `${result.actualLoad.toLocaleString()} AU`
                      : result.status === 'incomplete'
                      ? 'Pending'
                      : '—'}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950/40">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Sessions compared
                  </div>
                  <div className="mt-0.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {result.comparedCount} of {result.endedLoadSessionCount} sessions compared
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950/40">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Actual load outside comparison
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {result.actualLoadOutsideComparison.toLocaleString()} AU
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950/40">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Missed</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {result.missedCount}
                  </div>
                  <div className="text-[10px] text-slate-400">Kept in planned, 0 actual</div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950/40">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Excused</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {result.excusedCount}
                  </div>
                  <div className="text-[10px] text-slate-400">Kept in planned, 0 actual</div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {result.includesGroupApplied && (
                  <div className="inline-flex items-center rounded-md border border-blue-200 bg-blue-50/70 px-2.5 py-1 text-[11px] font-medium text-blue-800 dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-200">
                    Includes group-applied ratings
                  </div>
                )}
                {weekBands.unfitLabel && (
                  <div className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200">
                    <Ban className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{weekBands.unfitLabel}</span>
                  </div>
                )}
                {weekBands.restrictedLabel && (
                  <div className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200">
                    <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{weekBands.restrictedLabel}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <div>
              <span>
                Organisation ranges: Below plan &lt; {result.lowerLimit}% · On plan {result.lowerLimit}–
                {result.upperLimit}% · Above plan &gt; {result.upperLimit}%
              </span>
              {settings.loadPlanRangeUpdatedBy && updatedAtLabel && (
                <span className="ml-2 text-slate-400">
                  (Edited by {settings.loadPlanRangeUpdatedBy} · {updatedAtLabel})
                </span>
              )}
            </div>
            <div>Staff-rated load. Training outside AMS is not included. Excludes private sessions.</div>
          </div>
        </CardContent>
      </Card>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Weekly load vs plan ranges</DialogTitle>
            <DialogDescription>
              Applies organisation-wide across all weeks shown.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveRanges} className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-medium text-slate-700 dark:text-slate-300" htmlFor="lower-limit-input">
                  Lower limit (%)
                </label>
                <input
                  id="lower-limit-input"
                  type="number"
                  min={1}
                  max={99}
                  value={lowerInput}
                  onChange={(e) => {
                    setLowerInput(e.target.value);
                    setRangeError(null);
                  }}
                  className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <div className="text-[10px] text-slate-400">Must be under 100</div>
              </div>

              <div className="space-y-1">
                <label className="font-medium text-slate-700 dark:text-slate-300" htmlFor="upper-limit-input">
                  Upper limit (%)
                </label>
                <input
                  id="upper-limit-input"
                  type="number"
                  min={101}
                  max={200}
                  value={upperInput}
                  onChange={(e) => {
                    setUpperInput(e.target.value);
                    setRangeError(null);
                  }}
                  className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <div className="text-[10px] text-slate-400">Must be over 100 (up to 200)</div>
              </div>
            </div>

            {rangeError && (
              <div className="rounded-md border border-slate-300 bg-slate-100 px-3 py-2 text-[11px] font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                {rangeError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="outline" size="sm" onClick={() => setEditOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm">
                Save ranges
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
