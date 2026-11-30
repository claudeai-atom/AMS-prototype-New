import {
  AlertCircle,
  AlertTriangle,
  Ban,
  CheckCircle2,
  ChevronDown,
  Clock,
  Eye,
  HelpCircle,
  MinusCircle,
  ShieldAlert,
} from 'lucide-react';
import { useState } from 'react';
import { formatOneLineAthleteStatus } from '../../lib/caseRules';
import { cn, formatDateCompact } from '../../lib/utils';
import type {
  Athlete,
  AttendanceStatus,
  AvailabilityStatus,
  CasePriority,
  CaseStatus,
  MedicalCase,
  ReadinessStatus,
  SessionLifecycle,
  SessionType,
} from '../../types/ams';

export function AvailabilityChip({
  status,
  permittedActivities,
  compact = false,
}: {
  status: AvailabilityStatus;
  permittedActivities?: string[];
  compact?: boolean;
}) {
  const styles: Record<AvailabilityStatus, string> = {
    Fit: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300',
    Restricted:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300',
    Unfit:
      'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300',
  };

  const Icon =
    status === 'Fit'
      ? CheckCircle2
      : status === 'Restricted'
      ? AlertTriangle
      : Ban;

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <span
        className={cn(
          'inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border px-2 py-0.5 text-xs font-medium',
          styles[status]
        )}
      >
        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{status}</span>
      </span>
      {!compact && status === 'Restricted' && permittedActivities && permittedActivities.length > 0 && (
        <span className="text-xs text-slate-600 dark:text-slate-400">
          {permittedActivities.join(' · ')}
        </span>
      )}
    </div>
  );
}

export function ReadinessChip({ status }: { status: ReadinessStatus }) {
  const styles: Record<ReadinessStatus, string> = {
    'In range':
      'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300',
    Deviating:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300',
    'Marked deviation':
      'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300',
    'Insufficient data':
      'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
  };

  const Icon =
    status === 'In range'
      ? CheckCircle2
      : status === 'Deviating'
      ? AlertTriangle
      : status === 'Marked deviation'
      ? AlertCircle
      : HelpCircle;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border px-2 py-0.5 text-xs font-medium',
        styles[status]
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}

export function CasePriorityBadge({ priority }: { priority: CasePriority }) {
  if (priority === 'Urgent') {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border border-rose-300 bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950/70 dark:text-rose-300">
        <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Urgent</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
      <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>Routine</span>
    </span>
  );
}

export function CaseStatusBadge({
  status,
  hasOwner = true,
}: {
  status: CaseStatus;
  hasOwner?: boolean;
}) {
  const isClosed = status === 'Closed';
  const isMonitoring = status === 'Monitoring';
  const isUnclaimed = status === 'Awaiting review' && !hasOwner;
  const label = isUnclaimed ? 'Unclaimed' : status;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border px-2 py-0.5 text-xs font-medium',
        isClosed
          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300'
          : isMonitoring
          ? 'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800/70 dark:bg-sky-950/60 dark:text-sky-300'
          : isUnclaimed
          ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300'
          : 'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800/70 dark:bg-indigo-950/60 dark:text-indigo-300'
      )}
    >
      {isClosed ? (
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      ) : isMonitoring ? (
        <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      ) : isUnclaimed ? (
        <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      )}
      <span>{label}</span>
    </span>
  );
}

export function AthleteStatusLine({
  athlete,
  cases,
  today,
  compact = false,
}: {
  athlete: Athlete;
  cases: MedicalCase[];
  today: string;
  compact?: boolean;
}) {
  const [openLimits, setOpenLimits] = useState(false);
  const summary = formatOneLineAthleteStatus(athlete, cases, today);
  const avail = athlete.availability;

  const badgeTone =
    avail === 'Fit'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300'
      : avail === 'Restricted'
      ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300'
      : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300';

  const Icon =
    avail === 'Fit' ? CheckCircle2 : avail === 'Restricted' ? AlertTriangle : Ban;

  const allowed =
    athlete.permittedActivities.length > 0
      ? athlete.permittedActivities
      : summary.primaryCase?.limits?.permittedActivities ?? [];
  const notAllowed =
    athlete.notAllowedActivities && athlete.notAllowedActivities.length > 0
      ? athlete.notAllowedActivities
      : summary.primaryCase?.limits?.notAllowedActivities ?? [];
  const compAllowed =
    athlete.competitionAllowed ?? summary.primaryCase?.limits?.competitionAllowed;
  const coachInstr =
    athlete.coachInstruction || summary.primaryCase?.limits?.coachInstruction;
  const estStart = athlete.estimateStart || summary.primaryCase?.estimateStart;
  const estEnd = athlete.estimateEnd || summary.primaryCase?.estimateEnd;
  const nextReview =
    athlete.nextReviewDate ||
    summary.primaryCase?.nextReviewDate ||
    summary.primaryCase?.followUpDate;

  const showDetailsTrigger =
    summary.hasLimits || Boolean(estStart || estEnd || nextReview);

  return (
    <div className="relative inline-flex flex-col items-start gap-1">
      <div className="inline-flex flex-wrap items-center gap-1.5">
        <span
          className={cn(
            'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium',
            badgeTone
          )}
        >
          <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{summary.line}</span>
        </span>

        {summary.isOverdue && (
          <span className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-rose-50 px-1.5 py-0.5 text-[11px] font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
            <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>Review overdue</span>
          </span>
        )}

        {showDetailsTrigger && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setOpenLimits((prev) => !prev);
            }}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
          >
            <span>{avail === 'Restricted' ? 'Limits' : 'Details'}</span>
            <ChevronDown
              className={cn('h-3 w-3 transition-transform', openLimits && 'rotate-180')}
              aria-hidden="true"
            />
          </button>
        )}
      </div>

      {openLimits && showDetailsTrigger && (
        <div
          onClick={(e) => e.stopPropagation()}
          className={cn(
            'z-30 mt-1 rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-900',
            compact ? 'w-72' : 'w-80'
          )}
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-1.5 mb-2 dark:border-slate-800">
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              Training Limits &amp; Timeline
            </span>
            <button
              type="button"
              onClick={() => setOpenLimits(false)}
              className="text-[11px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="space-y-1.5 text-[11px]">
            {avail === 'Restricted' && (
              <>
                <div>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    Allowed:{' '}
                  </span>
                  <span className="text-slate-700 dark:text-slate-300">
                    {allowed.length > 0 ? allowed.join(', ') : 'None specified'}
                  </span>
                </div>
                <div>
                  <span className="font-semibold text-rose-700 dark:text-rose-400">
                    Not allowed:{' '}
                  </span>
                  <span className="text-slate-700 dark:text-slate-300">
                    {notAllowed.length > 0 ? notAllowed.join(', ') : 'None specified'}
                  </span>
                </div>
                <div>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    Competition:{' '}
                  </span>
                  <span>{compAllowed ? 'Allowed' : 'Not allowed'}</span>
                </div>
                {coachInstr && (
                  <div className="rounded-md bg-slate-50 px-2 py-1.5 text-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
                    <span className="font-semibold">Coach instruction: </span>
                    {coachInstr}
                  </div>
                )}
              </>
            )}
            {nextReview && (
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span>Next review</span>
                <span className="font-mono font-medium">
                  {formatDateCompact(nextReview)}
                  {summary.isOverdue ? ' (Overdue)' : ''}
                </span>
              </div>
            )}
            {(estStart || estEnd) && (
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span>Estimate</span>
                <span className="font-mono font-medium">
                  {estStart ? formatDateCompact(estStart) : '?'}
                  {estEnd ? ` – ${formatDateCompact(estEnd)}` : ''}
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function AttendanceChip({
  status,
}: {
  status: AttendanceStatus;
}) {
  if (status === 'Present') {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        <span>Present</span>
      </span>
    );
  }
  if (status === 'Absent' || status === 'Leave') {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300">
        <MinusCircle className="h-3.5 w-3.5 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }
  if (status === 'Not Marked') {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
        <HelpCircle className="h-3.5 w-3.5 shrink-0" />
        <span>Not Marked</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300">
      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
      <span>{status}</span>
    </span>
  );
}

export function SessionLifecycleBadge({
  lifecycle,
  outcome,
}: {
  lifecycle: SessionLifecycle;
  outcome?: 'Conducted' | 'Not Conducted';
}) {
  if (outcome === 'Not Conducted') {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border border-slate-300 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 hatched-not-conducted dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
        <Ban className="h-3.5 w-3.5 shrink-0" />
        <span>Not Conducted</span>
      </span>
    );
  }
  if (lifecycle === 'Ongoing') {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-indigo-300 bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-800 dark:border-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
        <span className="h-2 w-2 rounded-full bg-indigo-600 animate-pulse dark:bg-indigo-400" />
        <span>Ongoing</span>
      </span>
    );
  }
  if (lifecycle === 'Completed') {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        <span>Completed</span>
      </span>
    );
  }
  if (lifecycle === 'Cancelled') {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-800 line-through dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300">
        <Ban className="h-3.5 w-3.5 shrink-0" />
        <span>Cancelled</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-800 dark:border-sky-800/70 dark:bg-sky-950/60 dark:text-sky-300">
      <Clock className="h-3.5 w-3.5 shrink-0" />
      <span>Upcoming</span>
    </span>
  );
}

export const SESSION_TYPE_COLORS: Record<
  SessionType,
  { block: string; dot: string; text: string }
> = {
  Training: {
    block:
      'border-indigo-200 bg-indigo-50/90 text-indigo-950 dark:border-indigo-800/70 dark:bg-indigo-950/60 dark:text-indigo-100',
    dot: 'bg-indigo-600 dark:bg-indigo-400',
    text: 'text-indigo-700 dark:text-indigo-300',
  },
  'Strength & Conditioning': {
    block:
      'border-amber-200 bg-amber-50/90 text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-100',
    dot: 'bg-amber-600 dark:bg-amber-400',
    text: 'text-amber-700 dark:text-amber-300',
  },
  Recovery: {
    block:
      'border-emerald-200 bg-emerald-50/90 text-emerald-950 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-100',
    dot: 'bg-emerald-600 dark:bg-emerald-400',
    text: 'text-emerald-700 dark:text-emerald-300',
  },
  Psychology: {
    block:
      'border-violet-200 bg-violet-50/90 text-violet-950 dark:border-violet-800/70 dark:bg-violet-950/60 dark:text-violet-100',
    dot: 'bg-violet-600 dark:bg-violet-400',
    text: 'text-violet-700 dark:text-violet-300',
  },
  'Competition/Match': {
    block:
      'border-rose-200 bg-rose-50/90 text-rose-950 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-100',
    dot: 'bg-rose-600 dark:bg-rose-400',
    text: 'text-rose-700 dark:text-rose-300',
  },
  'Assessment/Testing': {
    block:
      'border-sky-200 bg-sky-50/90 text-sky-950 dark:border-sky-800/70 dark:bg-sky-950/60 dark:text-sky-100',
    dot: 'bg-sky-600 dark:bg-sky-400',
    text: 'text-sky-700 dark:text-sky-300',
  },
  'Meeting/Camp Admin': {
    block:
      'border-slate-300 bg-slate-100/90 text-slate-900 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100',
    dot: 'bg-slate-500 dark:bg-slate-400',
    text: 'text-slate-700 dark:text-slate-300',
  },
};
