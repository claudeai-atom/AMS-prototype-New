import { Gauge } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { canManageSessionLoad, getPublicSessions } from '../../lib/privacy';
import { showActionToast } from '../../lib/toast';
import { deriveSessionLifecycle, formatDurationMins } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { EmptyState } from '../ui/state-wrappers';

export function SessionRpePage() {
  const {
    sessions,
    athletes,
    users,
    demoClock,
    activeRole,
    activeUserId,
    selectedLoadSessionId,
    updateSessionRpe,
  } = useAmsStore();

  const activeUser = users.find((u) => u.id === activeUserId);

  const completedSessions = useMemo(
    () =>
      getPublicSessions(sessions)
        .filter((s) => {
          const lc = deriveSessionLifecycle(s, demoClock);
          if (lc !== 'Completed' || s.outcome === 'Not Conducted') return false;
          return canManageSessionLoad(s, activeUser, activeRole);
        })
        .sort((a, b) => b.date.localeCompare(a.date)),
    [sessions, demoClock, activeUser, activeRole]
  );

  const [selectedId, setSelectedId] = useState<string>(
    selectedLoadSessionId ?? completedSessions[0]?.id ?? ''
  );

  useEffect(() => {
    if (
      selectedLoadSessionId &&
      completedSessions.some((s) => s.id === selectedLoadSessionId)
    ) {
      setSelectedId(selectedLoadSessionId);
      setRpeDraft({});
    }
  }, [selectedLoadSessionId, completedSessions]);

  const session = completedSessions.find((s) => s.id === selectedId) ?? completedSessions[0];

  const [groupEffort, setGroupEffort] = useState<number>(6);
  const [rpeDraft, setRpeDraft] = useState<
    Record<string, { rpe?: number; mins?: number; isGroupEffort?: boolean }>
  >({});
  const [confirmOverwriteCount, setConfirmOverwriteCount] = useState<number | null>(null);

  if (!session) {
    return (
      <EmptyState
        title="No completed sessions available for Staff-rated load"
        description="Once a conducted session collecting load completes and Present athletes are marked, assigned staff can record Staff-rated load (1–10 effort × minutes)."
      />
    );
  }

  const defaultMins = Math.max(1, formatDurationMins(session.startTime, session.endTime));
  const presentAthletes = athletes.filter(
    (a) =>
      session.athleteIds.includes(a.id) &&
      !session.attendance[a.id]?.addedInError &&
      session.attendance[a.id]?.status === 'Present'
  );

  const clampMins = (val: number) => Math.max(1, Math.min(defaultMins, Math.round(val)));

  const commitGroupEffort = () => {
    const next: Record<string, { rpe?: number; mins?: number; isGroupEffort?: boolean }> = {
      ...rpeDraft,
    };
    for (const a of presentAthletes) {
      const cur = session.attendance[a.id];
      next[a.id] = {
        rpe: groupEffort,
        mins: clampMins(next[a.id]?.mins ?? cur?.minutesOverride ?? defaultMins),
        isGroupEffort: true,
      };
    }
    setRpeDraft(next);
    setConfirmOverwriteCount(null);
  };

  const handleApplyGroupClick = () => {
    const existingCount = presentAthletes.filter((a) => {
      const cur = session.attendance[a.id];
      const d = rpeDraft[a.id];
      const effectiveEffort = d && 'rpe' in d ? d.rpe : cur?.rpe;
      return typeof effectiveEffort === 'number';
    }).length;
    if (existingCount > 0) {
      setConfirmOverwriteCount(existingCount);
    } else {
      commitGroupEffort();
    }
  };

  const ratedCount = presentAthletes.filter((a) => {
    const cur = session.attendance[a.id];
    const d = rpeDraft[a.id];
    const effective = d && 'rpe' in d ? d.rpe : cur?.rpe;
    return typeof effective === 'number';
  }).length;
  const isIncomplete = presentAthletes.length > 0 && ratedCount < presentAthletes.length;
  const plannedLoad =
    typeof session.plannedEffort === 'number' ? session.plannedEffort * defaultMins : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold">Staff-rated Load Entry (1–10 effort)</h2>
            {presentAthletes.length > 0 && (
              <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                {ratedCount} of {presentAthletes.length} sessions rated
              </span>
            )}
            {isIncomplete && (
              <span className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                Incomplete
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Staff-entered effort (1–10) × minutes (clamped 1–{defaultMins} min). Present athletes only; missing ratings stay Missing.
            {plannedLoad !== null
              ? ` · Planned: ${session.plannedEffort}/10 (${plannedLoad.toLocaleString()} AU)`
              : ''}
          </p>
        </div>

        <select
          value={session.id}
          onChange={(e) => {
            setSelectedId(e.target.value);
            setRpeDraft({});
          }}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
        >
          {completedSessions.slice(0, 20).map((s) => (
            <option key={s.id} value={s.id}>
              {s.date} · {s.title}
            </option>
          ))}
        </select>
      </div>

      {/* Group Effort Setter */}
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-medium">Set group effort value:</span>
            <select
              value={groupEffort}
              onChange={(e) => setGroupEffort(Number(e.target.value))}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono dark:border-slate-700 dark:bg-slate-800"
            >
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <option key={n} value={n}>
                  {n} / 10
                </option>
              ))}
            </select>
            <Button size="sm" variant="outline" onClick={handleApplyGroupClick}>
              Apply to all Present ({presentAthletes.length})
            </Button>
          </div>
          <Button
            size="sm"
            onClick={() => {
              const payload = presentAthletes.map((a) => {
                const cur = session.attendance[a.id];
                const d = rpeDraft[a.id];
                const eff = d && 'rpe' in d ? d.rpe : cur?.rpe;
                const mins = clampMins(d?.mins ?? cur?.minutesOverride ?? defaultMins);
                const isGroup =
                  d && 'isGroupEffort' in d ? d.isGroupEffort : cur?.isGroupEffort;
                return {
                  athleteId: a.id,
                  rpe: eff,
                  minutesOverride: mins,
                  isGroupEffort: isGroup,
                };
              });
              updateSessionRpe(session.id, payload);
              setRpeDraft({});
              showActionToast(`Saved Staff-rated load for ${session.title}`);
            }}
          >
            <Gauge className="h-3.5 w-3.5" />
            Save Staff-rated Load
          </Button>
        </CardContent>
      </Card>

      {presentAthletes.length === 0 ? (
        <EmptyState
          title="No Present athletes in this session"
          description="Mark attendance on the Session page first. Only active Present athletes appear for Staff-rated load entry."
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>
              {session.title} · Scheduled duration {defaultMins} min
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
                  <th className="px-4 py-2.5">Athlete</th>
                  <th className="px-3 py-2.5">Effort (1–10)</th>
                  <th className="px-3 py-2.5">Minutes (1–{defaultMins})</th>
                  {plannedLoad !== null && <th className="px-3 py-2.5 text-right">Planned (AU)</th>}
                  <th className="px-4 py-2.5 text-right">Actual Load (AU)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {presentAthletes.map((a) => {
                  const cur = session.attendance[a.id];
                  const d = rpeDraft[a.id];
                  const effortVal =
                    d && 'rpe' in d ? d.rpe ?? '' : cur?.rpe ?? '';
                  const minsVal = clampMins(d?.mins ?? cur?.minutesOverride ?? defaultMins);
                  const isGroup =
                    d && 'isGroupEffort' in d ? d.isGroupEffort : cur?.isGroupEffort;
                  const load = typeof effortVal === 'number' ? effortVal * minsVal : null;

                  return (
                    <tr key={a.id}>
                      <td className="px-4 py-2.5 font-medium">
                        <div className="flex items-center gap-2">
                          <span>{a.name}</span>
                          {isGroup && typeof effortVal === 'number' && (
                            <span className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300">
                              Group
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <select
                          aria-label={`Effort rating for ${a.name}`}
                          value={effortVal}
                          onChange={(e) =>
                            setRpeDraft({
                              ...rpeDraft,
                              [a.id]: {
                                rpe: e.target.value ? Number(e.target.value) : undefined,
                                mins: minsVal,
                                isGroupEffort: false,
                              },
                            })
                          }
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono dark:border-slate-700 dark:bg-slate-800"
                        >
                          <option value="">Missing</option>
                          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                            <option key={n} value={n}>
                              {n}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          type="number"
                          min={1}
                          max={defaultMins}
                          value={minsVal}
                          onChange={(e) => {
                            const raw = Number(e.target.value);
                            setRpeDraft({
                              ...rpeDraft,
                              [a.id]: {
                                rpe: typeof effortVal === 'number' ? effortVal : undefined,
                                mins: Number.isFinite(raw) ? clampMins(raw) : defaultMins,
                                isGroupEffort: isGroup,
                              },
                            });
                          }}
                          className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-mono dark:border-slate-700 dark:bg-slate-800"
                        />
                      </td>
                      {plannedLoad !== null && (
                        <td className="px-3 py-2.5 text-right font-mono text-slate-500 tabular-nums">
                          {plannedLoad.toLocaleString()} AU
                        </td>
                      )}
                      <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums">
                        {load !== null ? (
                          `${load.toLocaleString()} AU`
                        ) : (
                          <span className="text-amber-700 dark:text-amber-400">Missing</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* Confirm Group Overwrite Dialog */}
      <Dialog
        open={confirmOverwriteCount !== null}
        onOpenChange={(o) => !o && setConfirmOverwriteCount(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Overwrite Existing Effort Ratings?</DialogTitle>
            <DialogDescription>
              {confirmOverwriteCount} athlete(s) already have an effort rating entered. Applying group effort {groupEffort}/10 will overwrite their existing ratings and mark them as Group.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setConfirmOverwriteCount(null)}>
              Cancel
            </Button>
            <Button size="sm" onClick={commitGroupEffort}>
              Overwrite &amp; Apply Group Effort
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
