import { Calendar, FolderKanban, Lock, Search, Stethoscope, User } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { getCaseDisplayStage, hasCaseOwner, isInCaseCareTeam } from '../../lib/caseRules';
import { canViewProgramme, canViewSessionDetails } from '../../lib/privacy';
import { useAmsStore } from '../../store/useAmsStore';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog';

export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const [query, setQuery] = useState('');
  const {
    activeRole,
    activeUserId,
    users,
    athletes,
    programmes,
    sessions,
    cases,
    rosters,
    openAthleteProfile,
    openProgramme,
    openSession,
    openCase,
    setNav,
  } = useAmsStore();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onOpenChange]);

  const activeUser = users.find((u) => u.id === activeUserId);
  const isClinical = activeRole === 'Medic' || activeRole === 'Physiotherapist';
  const isAthlete = activeRole === 'Athlete';

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();

    const visibleAthletes = isAthlete
      ? athletes.filter((a) => a.id === activeUser?.athleteId)
      : athletes.filter((a) => a.status !== 'Deactivated' || (q.length > 0 && a.name.toLowerCase().includes(q)));

    const athMatches = visibleAthletes
      .filter((a) => {
        const rName = rosters.find((r) => r.id === a.rosterId)?.name ?? '';
        return !q || a.name.toLowerCase().includes(q) || rName.toLowerCase().includes(q);
      })
      .slice(0, 5);

    const progMatches = programmes
      .filter((p) => canViewProgramme(p, rosters, activeUser, activeRole))
      .filter((p) => !q || p.name.toLowerCase().includes(q))
      .slice(0, 4);

    const sessMatches = sessions
      .filter((s) => {
        if (!canViewSessionDetails(s, activeUser, activeRole)) return false;
        if (
          isAthlete &&
          activeUser?.athleteId &&
          (!s.athleteIds.includes(activeUser.athleteId) ||
            s.attendance[activeUser.athleteId]?.addedInError)
        ) {
          return false;
        }
        return !q || s.title.toLowerCase().includes(q) || s.date.includes(q);
      })
      .slice(0, 5);

    const caseMatches = isClinical
      ? cases
          .filter((c) => {
            if (c.reportedInError) return false;
            const ath = athletes.find((a) => a.id === c.athleteId);
            if (activeRole === 'Medic') {
              return (
                !q ||
                c.title.toLowerCase().includes(q) ||
                (ath?.name.toLowerCase().includes(q) ?? false)
              );
            }
            if (isInCaseCareTeam(c, activeUserId, 'Physiotherapist')) {
              return (
                !q ||
                c.title.toLowerCase().includes(q) ||
                (ath?.name.toLowerCase().includes(q) ?? false)
              );
            }
            if (c.status === 'Awaiting review' && !hasCaseOwner(c)) {
              return !q || (ath?.name.toLowerCase().includes(q) ?? false);
            }
            return false;
          })
          .slice(0, 5)
      : [];

    return { athMatches, progMatches, sessMatches, caseMatches };
  }, [query, athletes, programmes, sessions, cases, rosters, isAthlete, isClinical, activeUser, activeUserId, activeRole]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-0 max-w-lg overflow-hidden">
        <DialogHeader className="sr-only">
          <DialogTitle>Command Palette</DialogTitle>
        </DialogHeader>
        <div className="flex items-center gap-2.5 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <Search className="h-4 w-4 text-slate-400 shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to athlete, programme, session, or case..."
            className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
          />
          <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-mono text-slate-500 dark:border-slate-700 dark:bg-slate-800">
            ESC
          </kbd>
        </div>
        <div className="max-h-96 overflow-y-auto p-2 space-y-3">
          {results.athMatches.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Athletes
              </div>
              {results.athMatches.map((a) => {
                const roster = rosters.find((r) => r.id === a.rosterId);
                return (
                  <button
                    key={a.id}
                    onClick={() => {
                      openAthleteProfile(a.id);
                      onOpenChange(false);
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <span className="flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100">
                      <User className="h-3.5 w-3.5 text-slate-400" />
                      {a.name}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {roster?.name} · {a.status === 'Deactivated' ? 'Deactivated' : a.availability}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {results.progMatches.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Programmes
              </div>
              {results.progMatches.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    openProgramme(p.id);
                    onOpenChange(false);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <span className="flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100">
                    <FolderKanban className="h-3.5 w-3.5 text-slate-400" />
                    {p.name}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">{p.status}</span>
                </button>
              ))}
            </div>
          )}

          {results.sessMatches.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Sessions
              </div>
              {results.sessMatches.map((s) => (
                <button
                  key={s.id}
                  onClick={() => {
                    openSession(s.id);
                    onOpenChange(false);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <span className="flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100 truncate">
                    <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{s.title}</span>
                  </span>
                  <span className="text-xs text-slate-500 tabular-nums shrink-0 ml-2 dark:text-slate-400">
                    {s.date} · {s.startTime}
                  </span>
                </button>
              ))}
            </div>
          )}

          {isClinical ? (
            results.caseMatches.length > 0 && (
              <div>
                <div className="px-2.5 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Clinical Cases
                </div>
                {results.caseMatches.map((c) => {
                  const ath = athletes.find((a) => a.id === c.athleteId);
                  const inTeam = isInCaseCareTeam(c, activeUserId, activeRole);
                  return (
                    <button
                      key={c.id}
                      onClick={() => {
                        openCase(c.id);
                        onOpenChange(false);
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <span className="flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100 truncate">
                        <Stethoscope className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                        <span className="truncate">
                          {ath?.name} · {inTeam ? c.title : 'Unclaimed report'}
                        </span>
                      </span>
                      <span className="text-xs text-slate-500 shrink-0 ml-2 dark:text-slate-400">
                        {getCaseDisplayStage(c)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )
          ) : (
            <div>
              <div className="px-2.5 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Restricted Records
              </div>
              <button
                onClick={() => {
                  setNav('access-denied');
                  onOpenChange(false);
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <span className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <Lock className="h-3.5 w-3.5 text-slate-400" />
                  <span>Open Clinical Case Record (Permission Check)</span>
                </span>
                <span className="text-xs text-slate-400">Clinical only</span>
              </button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
