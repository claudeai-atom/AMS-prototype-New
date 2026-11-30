import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  getReportPermissions,
  isCaseOpen,
  WARNING_SIGN_OPTIONS,
} from '../../lib/caseRules';
import { parseClock, timeToMinutes } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import type { Athlete, ReportReasonCategory, TrainingSession } from '../../types/ams';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog';
import { showActionToast, showErrorToast } from '../../lib/toast';

const ALLOWED_PRESETS = [
  'Linear running',
  'Non-contact drills',
  'Upper body S&C',
  'Lower body S&C',
  'Pool conditioning',
  'Footwork only',
  'Stationary bike',
  'Mobility',
];

const NOT_ALLOWED_PRESETS = [
  'Full contact',
  'Max sprint',
  'Jumping / plyometrics',
  'Overhead strokes',
  'Match play',
  'Heavy squats / deadlifts',
];

function clampTimeToSession(time: string, start: string, end: string): string {
  const t = timeToMinutes(time);
  const s = timeToMinutes(start);
  const e = timeToMinutes(end);
  const clamped = Math.max(s + 1, Math.min(e, t));
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function MarkAvailabilityModal({
  athlete,
  sessionContext,
  onClose,
}: {
  athlete: Athlete | null;
  sessionContext?: TrainingSession;
  onClose: () => void;
}) {
  const {
    activeUserId,
    activeRole,
    demoClock,
    rosters,
    sessions,
    cases,
    markAthleteAvailabilityStatus,
  } = useAmsStore();

  const permissions = useMemo(() => {
    if (!athlete) return { canReport: false, canChooseRestricted: false };
    return getReportPermissions(
      athlete.id,
      activeUserId,
      activeRole,
      rosters,
      sessions,
      sessionContext
    );
  }, [athlete, activeUserId, activeRole, rosters, sessions, sessionContext]);

  const hasOpenCase = useMemo(() => {
    if (!athlete) return false;
    return cases.some((c) => c.athleteId === athlete.id && isCaseOpen(c));
  }, [athlete, cases]);

  const { date: today, time: nowTime } = parseClock(demoClock);

  const [availability, setAvailability] = useState<'Unfit' | 'Restricted'>('Unfit');
  const [reasonCategory, setReasonCategory] = useState<ReportReasonCategory>('Injury');
  const [occurredAt, setOccurredAt] = useState(demoClock);
  const [tookPart, setTookPart] = useState<'yes' | 'no'>('no');
  const [timeStopped, setTimeStopped] = useState(nowTime);
  const [observation, setObservation] = useState('');
  const [warningSigns, setWarningSigns] = useState<string[]>([]);
  const [existingCaseChoice, setExistingCaseChoice] = useState<
    'same' | 'different' | 'not_sure'
  >('same');

  // Clinical limits (Medic / Physio only when Restricted)
  const [permittedActivities, setPermittedActivities] = useState<string[]>([
    'Non-contact drills',
  ]);
  const [notAllowedActivities, setNotAllowedActivities] = useState<string[]>([
    'Full contact',
  ]);
  const [customAllowed, setCustomAllowed] = useState('');
  const [customNotAllowed, setCustomNotAllowed] = useState('');
  const [competitionAllowed, setCompetitionAllowed] = useState(false);
  const [coachInstruction, setCoachInstruction] = useState('');
  const [nextReviewDate, setNextReviewDate] = useState('');
  const [estimateStart, setEstimateStart] = useState('');
  const [estimateEnd, setEstimateEnd] = useState('');

  useEffect(() => {
    if (athlete) {
      setAvailability('Unfit');
      setReasonCategory('Injury');
      setOccurredAt(demoClock);
      setTookPart('no');
      if (sessionContext) {
        const defaultTime =
          sessionContext.date === today && nowTime < sessionContext.endTime
            ? nowTime
            : sessionContext.endTime;
        setTimeStopped(
          clampTimeToSession(defaultTime, sessionContext.startTime, sessionContext.endTime)
        );
      } else {
        setTimeStopped(nowTime);
      }
      setObservation('');
      setWarningSigns([]);
      setExistingCaseChoice('same');
      setPermittedActivities(['Non-contact drills']);
      setNotAllowedActivities(['Full contact']);
      setCustomAllowed('');
      setCustomNotAllowed('');
      setCompetitionAllowed(false);
      setCoachInstruction('');
      setNextReviewDate('');
      setEstimateStart('');
      setEstimateEnd('');
    }
  }, [athlete, demoClock, today, nowTime, sessionContext]);

  const effectiveAvailability: 'Unfit' | 'Restricted' =
    permissions.canChooseRestricted && reasonCategory !== 'Other'
      ? availability
      : 'Unfit';

  const showOpenCaseQuestion =
    hasOpenCase && reasonCategory !== 'Other';

  const handleToggleWarningSign = (sign: string) => {
    setWarningSigns((prev) =>
      prev.includes(sign) ? prev.filter((s) => s !== sign) : [...prev, sign]
    );
  };

  const addCustomTag = (
    val: string,
    setter: (v: string) => void,
    list: string[],
    setList: (next: string[]) => void
  ) => {
    const clean = val.trim();
    if (!clean) return;
    if (!list.includes(clean)) setList([...list, clean]);
    setter('');
  };

  const handleSubmit = () => {
    if (!athlete || !permissions.canReport) return;

    if (!observation.trim()) {
      showErrorToast(
        reasonCategory === 'Other'
          ? 'Enter a short non-medical reason.'
          : 'Describe what you saw or heard.'
      );
      return;
    }

    if (effectiveAvailability === 'Restricted') {
      if (
        permittedActivities.length === 0 ||
        notAllowedActivities.length === 0 ||
        !coachInstruction.trim() ||
        !nextReviewDate
      ) {
        showErrorToast(
          'Restricted requires allowed activities, not-allowed activities, coach instruction, and next review date.'
        );
        return;
      }
    }

    const clampedStopped =
      sessionContext && tookPart === 'yes'
        ? clampTimeToSession(timeStopped, sessionContext.startTime, sessionContext.endTime)
        : undefined;

    const resultId = markAthleteAvailabilityStatus({
      athleteId: athlete.id,
      availability: effectiveAvailability,
      reasonCategory,
      occurredAt,
      observation: observation.trim(),
      warningSigns: reasonCategory === 'Other' ? [] : warningSigns,
      sourceSessionId: sessionContext?.id,
      tookPartInSession: sessionContext ? tookPart === 'yes' : undefined,
      timeStopped: clampedStopped,
      existingCaseChoice: showOpenCaseQuestion ? existingCaseChoice : undefined,
      limits:
        effectiveAvailability === 'Restricted'
          ? {
              permittedActivities,
              notAllowedActivities,
              competitionAllowed,
              coachInstruction: coachInstruction.trim(),
            }
          : undefined,
      nextReviewDate:
        reasonCategory !== 'Other' && nextReviewDate ? nextReviewDate : undefined,
      estimateStart:
        reasonCategory !== 'Other' && estimateStart ? estimateStart : undefined,
      estimateEnd:
        reasonCategory !== 'Other' && estimateEnd ? estimateEnd : undefined,
    });

    if (!resultId) {
      showErrorToast('You do not have permission to file this report.');
      return;
    }

    showActionToast(
      reasonCategory === 'Other'
        ? `${athlete.name} marked Unfit (non-medical)`
        : `${athlete.name} marked ${effectiveAvailability}`
    );
    onClose();
  };

  return (
    <Dialog open={Boolean(athlete)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {permissions.canChooseRestricted
              ? `Report Availability · ${athlete?.name ?? ''}`
              : `Mark Unfit · ${athlete?.name ?? ''}`}
          </DialogTitle>
        </DialogHeader>

        {!permissions.canReport ? (
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
            {permissions.reason || 'You do not have permission to report on this athlete.'}
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            {/* Emergency notice */}
            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50/80 px-3 py-2 text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              <span className="font-medium">
                Emergency? Follow the centre&apos;s emergency procedure first. AMS is not an emergency service.
              </span>
            </div>

            {/* Reason */}
            <div className="space-y-1.5">
              <label className="font-medium text-slate-800 dark:text-slate-200">
                Reason
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['Injury', 'Illness', 'Other'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      setReasonCategory(r);
                      if (r === 'Other') setAvailability('Unfit');
                    }}
                    className={`min-h-[44px] rounded-lg border font-medium cursor-pointer ${
                      reasonCategory === r
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-900 dark:border-indigo-500 dark:bg-indigo-950/50 dark:text-indigo-200'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
              {reasonCategory === 'Other' && (
                <p className="rounded-md border border-amber-200 bg-amber-50/80 px-2.5 py-1.5 text-[11px] font-medium text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                  Don&apos;t enter medical details. Creates no medical case.
                </p>
              )}
            </div>

            {/* Availability toggle (Medic & Physio only, never for Other) */}
            {permissions.canChooseRestricted && reasonCategory !== 'Other' && (
              <div className="space-y-1.5">
                <label className="font-medium text-slate-800 dark:text-slate-200">
                  Availability status
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['Unfit', 'Restricted'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setAvailability(st)}
                      className={`min-h-[44px] rounded-lg border font-medium cursor-pointer ${
                        availability === st
                          ? st === 'Unfit'
                            ? 'border-rose-600 bg-rose-600 text-white'
                            : 'border-amber-600 bg-amber-600 text-white'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Neutral open-case link */}
            {showOpenCaseQuestion && (
              <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-900 dark:bg-amber-950/30">
                <div className="flex items-center gap-1.5 font-semibold text-amber-950 dark:text-amber-200">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>This athlete has an open case</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'same', label: 'Same problem' },
                      { id: 'different', label: 'Different problem' },
                      { id: 'not_sure', label: 'Not sure' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setExistingCaseChoice(opt.id)}
                      className={`min-h-[40px] rounded-lg border px-2 text-[11px] font-medium cursor-pointer ${
                        existingCaseChoice === opt.id
                          ? 'border-indigo-600 bg-indigo-600 text-white'
                          : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* When it happened */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="font-medium text-slate-800 dark:text-slate-200">
                  When it happened
                </label>
                <input
                  type="datetime-local"
                  value={occurredAt}
                  onChange={(e) => setOccurredAt(e.target.value)}
                  className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              {sessionContext && (
                <div className="space-y-1">
                  <label className="font-medium text-slate-800 dark:text-slate-200">
                    Did the athlete take part?
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['yes', 'no'] as const).map((ans) => (
                      <button
                        key={ans}
                        type="button"
                        onClick={() => setTookPart(ans)}
                        className={`min-h-[40px] rounded-lg border font-medium capitalize cursor-pointer ${
                          tookPart === ans
                            ? 'border-indigo-600 bg-indigo-600 text-white'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {ans}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {sessionContext && tookPart === 'yes' && (
              <div className="space-y-1 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-900/50">
                <label className="font-medium text-slate-800 dark:text-slate-200">
                  Time stopped ({sessionContext.startTime}–{sessionContext.endTime})
                </label>
                <input
                  type="time"
                  min={sessionContext.startTime}
                  max={sessionContext.endTime}
                  value={timeStopped}
                  onChange={(e) => setTimeStopped(e.target.value)}
                  className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            )}

            {/* What did you see or hear? */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="font-medium text-slate-800 dark:text-slate-200">
                  {reasonCategory === 'Other' ? 'Reason (non-medical)' : 'What did you see or hear?'}
                </label>
                <span className="text-[11px] text-slate-500">
                  {reasonCategory === 'Other'
                    ? "Don't enter medical details."
                    : "Describe only. Don't diagnose."}
                </span>
              </div>
              <textarea
                rows={2}
                value={observation}
                onChange={(e) => setObservation(e.target.value)}
                placeholder={
                  reasonCategory === 'Other'
                    ? 'e.g. Exam clash, external travel...'
                    : 'e.g. Pulled up mid-sprint holding back of leg...'
                }
                className="w-full rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            {/* Urgent warning signs checklist (hidden for Other) */}
            {reasonCategory !== 'Other' && (
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    Urgent warning signs (any tick = Urgent)
                  </span>
                  <span className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] text-slate-500 dark:border-slate-700 dark:bg-slate-800">
                    Example, review before use
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {WARNING_SIGN_OPTIONS.map((sign) => {
                    const checked = warningSigns.includes(sign);
                    return (
                      <label
                        key={sign}
                        className={`flex min-h-[40px] items-center gap-2 rounded-lg border px-2.5 py-1.5 cursor-pointer ${
                          checked
                            ? 'border-rose-400 bg-rose-50 text-rose-900 dark:border-rose-700 dark:bg-rose-950/40 dark:text-rose-200'
                            : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleWarningSign(sign)}
                        />
                        <span className="capitalize">{sign}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Restricted limits (Medic & Physio only) */}
            {effectiveAvailability === 'Restricted' && (
              <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/40 p-3 dark:border-amber-900 dark:bg-amber-950/20">
                <div className="font-semibold text-amber-950 dark:text-amber-200">
                  Required Limits for Restricted Status
                </div>

                {/* Allowed activities */}
                <div className="space-y-1.5">
                  <label className="font-medium">Allowed activities *</label>
                  <div className="flex flex-wrap gap-1.5">
                    {ALLOWED_PRESETS.map((act) => {
                      const active = permittedActivities.includes(act);
                      return (
                        <button
                          key={act}
                          type="button"
                          onClick={() =>
                            setPermittedActivities((prev) =>
                              prev.includes(act) ? prev.filter((x) => x !== act) : [...prev, act]
                            )
                          }
                          className={`rounded-md border px-2 py-1 text-[11px] cursor-pointer ${
                            active
                              ? 'border-emerald-600 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200'
                              : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'
                          }`}
                        >
                          {act}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      value={customAllowed}
                      onChange={(e) => setCustomAllowed(e.target.value)}
                      placeholder="Add allowed activity..."
                      className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        addCustomTag(
                          customAllowed,
                          setCustomAllowed,
                          permittedActivities,
                          setPermittedActivities
                        )
                      }
                    >
                      Add
                    </Button>
                  </div>
                </div>

                {/* Not allowed activities */}
                <div className="space-y-1.5">
                  <label className="font-medium">Not-allowed activities *</label>
                  <div className="flex flex-wrap gap-1.5">
                    {NOT_ALLOWED_PRESETS.map((act) => {
                      const active = notAllowedActivities.includes(act);
                      return (
                        <button
                          key={act}
                          type="button"
                          onClick={() =>
                            setNotAllowedActivities((prev) =>
                              prev.includes(act) ? prev.filter((x) => x !== act) : [...prev, act]
                            )
                          }
                          className={`rounded-md border px-2 py-1 text-[11px] cursor-pointer ${
                            active
                              ? 'border-rose-600 bg-rose-50 text-rose-900 dark:bg-rose-950/60 dark:text-rose-200'
                              : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'
                          }`}
                        >
                          {act}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      value={customNotAllowed}
                      onChange={(e) => setCustomNotAllowed(e.target.value)}
                      placeholder="Add not-allowed activity..."
                      className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        addCustomTag(
                          customNotAllowed,
                          setCustomNotAllowed,
                          notAllowedActivities,
                          setNotAllowedActivities
                        )
                      }
                    >
                      Add
                    </Button>
                  </div>
                </div>

                {/* Competition allowed */}
                <div className="space-y-1">
                  <label className="font-medium">Competition allowed? *</label>
                  <div className="grid grid-cols-2 gap-2">
                    {[false, true].map((val) => (
                      <button
                        key={String(val)}
                        type="button"
                        onClick={() => setCompetitionAllowed(val)}
                        className={`min-h-[38px] rounded-lg border font-medium cursor-pointer ${
                          competitionAllowed === val
                            ? 'border-indigo-600 bg-indigo-600 text-white'
                            : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'
                        }`}
                      >
                        {val ? 'Yes' : 'No'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Short coach instruction */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="font-medium">Short coach instruction *</label>
                    <span className="text-[11px] text-slate-500">No medical details</span>
                  </div>
                  <input
                    value={coachInstruction}
                    onChange={(e) => setCoachInstruction(e.target.value)}
                    placeholder="e.g. Non-contact pitch drills only; cap sprints at 75%"
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>

                {/* Next review & optional Estimate */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div className="space-y-1">
                    <label className="font-medium">Next review *</label>
                    <input
                      type="date"
                      value={nextReviewDate}
                      onChange={(e) => setNextReviewDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-medium">Estimate from</label>
                    <input
                      type="date"
                      value={estimateStart}
                      onChange={(e) => setEstimateStart(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-medium">Estimate to</label>
                    <input
                      type="date"
                      value={estimateEnd}
                      onChange={(e) => setEstimateEnd(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Optional review & estimate when clinical user marks Unfit */}
            {permissions.canChooseRestricted &&
              effectiveAvailability === 'Unfit' &&
              reasonCategory !== 'Other' && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                  <div className="space-y-1">
                    <label className="font-medium">Next review</label>
                    <input
                      type="date"
                      value={nextReviewDate}
                      onChange={(e) => setNextReviewDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-medium">Estimate from</label>
                    <input
                      type="date"
                      value={estimateStart}
                      onChange={(e) => setEstimateStart(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-medium">Estimate to</label>
                    <input
                      type="date"
                      value={estimateEnd}
                      onChange={(e) => setEstimateEnd(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                </div>
              )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" className="min-h-[40px]" onClick={onClose}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                size="sm"
                className="min-h-[40px]"
                onClick={handleSubmit}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {effectiveAvailability === 'Restricted' ? 'Confirm Restricted' : 'Submit Report'}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
