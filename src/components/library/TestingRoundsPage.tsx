import {
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  Lock,
  Plus,
  Users,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  canManageRounds,
  computeRoundProgressCell,
  isTestUsableInRoundOrBattery,
  type RoundCellProgressState,
} from '../../lib/libraryRules';
import { cn, formatDate } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import type { TestingRound, TestingRoundPurpose } from '../../types/ams';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import {
  ConfirmDialog,
  DataTable,
  DetailSheet,
  FilterBar,
  LibraryEmptyState,
  LibrarySkeleton,
  PageHeader,
  StatusChip,
  WhatsThisPopover,
} from './LibraryPrimitives';

const PURPOSES: TestingRoundPurpose[] = [
  'Baseline',
  'Mid-block',
  'Pre-camp',
  'Camp check',
  'Post-injury screen',
];

function stateTone(state: TestingRound['state']): 'emerald' | 'amber' | 'slate' {
  if (state === 'Open') return 'emerald';
  if (state === 'Draft') return 'amber';
  return 'slate';
}

function cellTone(state: RoundCellProgressState): string {
  switch (state) {
    case 'Published':
      return 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200';
    case 'Submitted':
      return 'border-indigo-200 bg-indigo-50 text-indigo-900 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200';
    case 'Scheduled':
      return 'border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-200';
    case 'Not tested':
      return 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200';
    case 'Excused':
      return 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300';
    default:
      return 'border-slate-200 bg-white text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400';
  }
}

export function TestingRoundsPage() {
  const activeRole = useAmsStore((s) => s.activeRole);
  const activeUserId = useAmsStore((s) => s.activeUserId);
  const demoClock = useAmsStore((s) => s.demoClock);
  const simulatedViewState = useAmsStore((s) => s.simulatedViewState);
  const testingRounds = useAmsStore((s) => s.testingRounds);
  const testResults = useAmsStore((s) => s.testResults);
  const libraryTests = useAmsStore((s) => s.libraryTests);
  const athletes = useAmsStore((s) => s.athletes);
  const rosters = useAmsStore((s) => s.rosters);
  const users = useAmsStore((s) => s.users);
  const sessions = useAmsStore((s) => s.sessions);
  const libraryReturnTarget = useAmsStore((s) => s.libraryReturnTarget);
  const setNav = useAmsStore((s) => s.setNav);
  const openLibrarySection = useAmsStore((s) => s.openLibrarySection);
  const openLibraryResults = useAmsStore((s) => s.openLibraryResults);
  const createTestingRound = useAmsStore((s) => s.createTestingRound);
  const updateTestingRound = useAmsStore((s) => s.updateTestingRound);
  const closeTestingRound = useAmsStore((s) => s.closeTestingRound);
  const setRoundExcused = useAmsStore((s) => s.setRoundExcused);

  const [tab, setTab] = useState<'Open' | 'Draft' | 'Closed' | 'All'>('Open');
  const [search, setSearch] = useState('');
  const [purposeFilter, setPurposeFilter] = useState<string>('ALL');
  const [selectedRoundId, setSelectedRoundId] = useState<string | null>(null);

  // Create/Edit modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingRoundId, setEditingRoundId] = useState<string | null>(null);
  const [fName, setFName] = useState('');
  const [fPurpose, setFPurpose] = useState<TestingRoundPurpose>('Baseline');
  const [fBaseline, setFBaseline] = useState(true);
  const [fStartDate, setFStartDate] = useState(demoClock.slice(0, 10));
  const [fEndDate, setFEndDate] = useState(demoClock.slice(0, 10));
  const [fLeadId, setFLeadId] = useState(activeUserId);
  const [fAthleteIds, setFAthleteIds] = useState<string[]>([]);
  const [fTestIds, setFTestIds] = useState<string[]>([]);
  const [fEditReason, setFEditReason] = useState('');
  const [fError, setFError] = useState('');
  const [athSearch, setAthSearch] = useState('');

  // Confirm dialogs
  const [closeRoundTarget, setCloseRoundTarget] = useState<TestingRound | null>(null);
  const [cellAction, setCellAction] = useState<{
    round: TestingRound;
    athleteId: string;
    testId: string;
    currentlyExcused: boolean;
    reasonText?: string;
  } | null>(null);

  const canManage = canManageRounds(activeRole);
  const activeAthletes = useMemo(
    () => athletes.filter((a) => a.status !== 'Deactivated'),
    [athletes]
  );
  const readyTests = useMemo(
    () => libraryTests.filter((t) => isTestUsableInRoundOrBattery(t)),
    [libraryTests]
  );
  const staffUsers = useMemo(
    () => users.filter((u) => !u.roles.includes('Athlete')),
    [users]
  );

  const filteredRounds = useMemo(() => {
    const q = search.trim().toLowerCase();
    return testingRounds.filter((r) => {
      if (tab !== 'All' && r.state !== tab) return false;
      if (purposeFilter !== 'ALL' && r.purpose !== purposeFilter) return false;
      if (q && !r.name.toLowerCase().includes(q) && !r.leadName.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [testingRounds, tab, purposeFilter, search]);

  const roundProgressMap = useMemo(() => {
    const map = new Map<
      string,
      { total: number; published: number; submitted: number; scheduled: number; excused: number; notTested: number }
    >();
    for (const r of testingRounds) {
      let published = 0;
      let submitted = 0;
      let scheduled = 0;
      let excused = 0;
      let notTested = 0;
      const total = r.athleteIds.length * r.testIds.length;
      for (const aid of r.athleteIds) {
        for (const tid of r.testIds) {
          const cell = computeRoundProgressCell({
            round: r,
            athleteId: aid,
            testId: tid,
            sessions,
            testResults,
          });
          if (cell.state === 'Published') published++;
          else if (cell.state === 'Submitted') submitted++;
          else if (cell.state === 'Scheduled') scheduled++;
          else if (cell.state === 'Excused') excused++;
          else if (cell.state === 'Not tested') notTested++;
        }
      }
      map.set(r.id, { total, published, submitted, scheduled, excused, notTested });
    }
    return map;
  }, [testingRounds, sessions, testResults]);

  const selectedRound = useMemo(
    () => testingRounds.find((r) => r.id === selectedRoundId) ?? null,
    [testingRounds, selectedRoundId]
  );

  const openCreateModal = () => {
    setEditingRoundId(null);
    setFName('');
    setFPurpose('Baseline');
    setFBaseline(true);
    setFStartDate(demoClock.slice(0, 10));
    setFEndDate(demoClock.slice(0, 10));
    setFLeadId(activeUserId);
    setFAthleteIds([]);
    setFTestIds([]);
    setFEditReason('');
    setFError('');
    setAthSearch('');
    setFormOpen(true);
  };

  const openEditModal = (r: TestingRound) => {
    setEditingRoundId(r.id);
    setFName(r.name);
    setFPurpose(r.purpose);
    setFBaseline(r.isBaseline);
    setFStartDate(r.startDate);
    setFEndDate(r.endDate);
    setFLeadId(r.leadId);
    setFAthleteIds([...r.athleteIds]);
    setFTestIds([...r.testIds]);
    setFEditReason('');
    setFError('');
    setAthSearch('');
    setFormOpen(true);
  };

  const handleSaveRound = (openImmediately: boolean) => {
    setFError('');
    if (editingRoundId) {
      const target = testingRounds.find((r) => r.id === editingRoundId);
      const res = updateTestingRound(
        editingRoundId,
        {
          name: fName.trim(),
          purpose: fPurpose,
          isBaseline: fBaseline,
          startDate: fStartDate,
          endDate: fEndDate,
          leadId: fLeadId,
          athleteIds: fAthleteIds,
          testIds: fTestIds,
          state: openImmediately ? 'Open' : target?.state,
        },
        fEditReason
      );
      if (!res.ok) {
        setFError(res.error ?? 'Could not save round.');
        return;
      }
      setFormOpen(false);
      showActionToast('Testing round updated');
    } else {
      const res = createTestingRound({
        name: fName,
        purpose: fPurpose,
        isBaseline: fBaseline,
        startDate: fStartDate,
        endDate: fEndDate,
        leadId: fLeadId,
        athleteIds: fAthleteIds,
        testIds: fTestIds,
        openImmediately,
      });
      if (!res.ok) {
        setFError(res.error ?? 'Could not create round.');
        return;
      }
      setFormOpen(false);
      if (res.roundId) setSelectedRoundId(res.roundId);
      showActionToast(openImmediately ? 'Testing round created & opened' : 'Testing round saved as Draft');
    }
  };

  if (simulatedViewState === 'loading') {
    return <LibrarySkeleton />;
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Testing Rounds"
        subtitle="Track squad completion across scheduled baseline, pre-camp, and mid-block testing windows."
        backLabel={libraryReturnTarget?.label ?? 'Library Overview'}
        onBack={() => {
          if (libraryReturnTarget) {
            setNav(libraryReturnTarget.nav);
          } else {
            openLibrarySection('library-overview');
          }
        }}
        actions={
          <>
            <WhatsThisPopover term="testing-round" />
            {canManage && (
              <Button type="button" size="sm" onClick={openCreateModal}>
                <Plus className="h-3.5 w-3.5" />
                <span>Create round</span>
              </Button>
            )}
          </>
        }
      />

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
        {(['Open', 'Draft', 'Closed', 'All'] as const).map((t) => {
          const count =
            t === 'All'
              ? testingRounds.length
              : testingRounds.filter((r) => r.state === t).length;
          return (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                tab === t
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
              )}
            >
              <span>{t}</span>
              <span className="font-mono tabular-nums opacity-75">({count})</span>
            </button>
          );
        })}
      </div>

      <FilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search testing rounds or lead…"
        quickFilters={
          <select
            value={purposeFilter}
            onChange={(e) => setPurposeFilter(e.target.value)}
            aria-label="Filter by purpose"
            className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="ALL">All purposes</option>
            {PURPOSES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        }
        activeChips={[
          ...(purposeFilter !== 'ALL'
            ? [
                {
                  key: 'purpose',
                  label: `Purpose: ${purposeFilter}`,
                  onRemove: () => setPurposeFilter('ALL'),
                },
              ]
            : []),
        ]}
        onClearAll={() => {
          setSearch('');
          setPurposeFilter('ALL');
        }}
        shownCount={filteredRounds.length}
        totalCount={testingRounds.length}
      />

      <DataTable
        rows={filteredRounds}
        rowKey={(r) => r.id}
        onRowClick={(r) => setSelectedRoundId(r.id)}
        emptySlot={
          <LibraryEmptyState
            variant={testingRounds.length === 0 ? 'nothing-yet' : 'no-match'}
            title={testingRounds.length === 0 ? 'No testing rounds yet' : 'No matching testing rounds'}
            description="Create a round to track athlete and test completion across sessions."
            ctaLabel={canManage ? 'Create round' : undefined}
            onCta={canManage ? openCreateModal : undefined}
          />
        }
        columns={[
          {
            key: 'name',
            header: 'Round',
            sortValue: (r) => r.name,
            render: (r) => (
              <div className="space-y-0.5">
                <div className="font-medium text-slate-900 dark:text-slate-100">{r.name}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {r.purpose}
                  {r.isBaseline ? ' · Baseline' : ''} · Lead: {r.leadName}
                </div>
              </div>
            ),
          },
          {
            key: 'dates',
            header: 'Window',
            sortValue: (r) => r.startDate,
            render: (r) => (
              <span className="font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300">
                {formatDate(r.startDate)} – {formatDate(r.endDate)}
              </span>
            ),
          },
          {
            key: 'scope',
            header: 'Scope',
            render: (r) => (
              <span className="font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400">
                {r.athleteIds.length} athletes · {r.testIds.length} tests
              </span>
            ),
          },
          {
            key: 'progress',
            header: 'Completion',
            render: (r) => {
              const prog = roundProgressMap.get(r.id);
              if (!prog || prog.total === 0) return '—';
              const done = prog.published + prog.notTested + prog.excused;
              const pct = Math.round((done / prog.total) * 100);
              return (
                <div className="min-w-[140px] space-y-1">
                  <div className="flex justify-between text-[11px] font-mono tabular-nums">
                    <span>
                      {done}/{prog.total} done
                    </span>
                    <span>{pct}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full bg-emerald-600 dark:bg-emerald-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            },
          },
          {
            key: 'state',
            header: 'State',
            sortValue: (r) => r.state,
            render: (r) => <StatusChip label={r.state} tone={stateTone(r.state)} />,
          },
        ]}
        renderPhoneCard={(r) => {
          const prog = roundProgressMap.get(r.id);
          const done = prog ? prog.published + prog.notTested + prog.excused : 0;
          return {
            title: r.name,
            subtitle: `${r.purpose} · Lead: ${r.leadName}`,
            badge: <StatusChip label={r.state} tone={stateTone(r.state)} />,
            facts: [
              { label: 'Window', value: `${formatDate(r.startDate)} – ${formatDate(r.endDate)}` },
              {
                label: 'Completion',
                value: prog ? `${done}/${prog.total} done` : '—',
              },
            ],
          };
        }}
      />

      {/* Round Progress Grid Sheet */}
      <DetailSheet
        open={Boolean(selectedRound)}
        onClose={() => setSelectedRoundId(null)}
        title={selectedRound?.name ?? ''}
        subtitle={
          selectedRound
            ? `${selectedRound.purpose}${selectedRound.isBaseline ? ' · Baseline' : ''} · ${formatDate(
                selectedRound.startDate
              )} – ${formatDate(selectedRound.endDate)} · Lead: ${selectedRound.leadName}`
            : undefined
        }
        footer={
          selectedRound ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => openLibraryResults({ tab: 'to-record', entryMode: 'list' })}
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                <span>Go to Results</span>
              </Button>
              {canManage && selectedRound.state === 'Draft' && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    const res = updateTestingRound(selectedRound.id, { state: 'Open' });
                    if (!res.ok) showErrorToast(res.error ?? 'Could not open round.');
                    else showActionToast('Testing round opened');
                  }}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Open round</span>
                </Button>
              )}
              {canManage && selectedRound.state !== 'Closed' && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => openEditModal(selectedRound)}
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Edit</span>
                </Button>
              )}
              {canManage && selectedRound.state === 'Open' && (
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => setCloseRoundTarget(selectedRound)}
                >
                  <Lock className="h-3.5 w-3.5" />
                  <span>Close round</span>
                </Button>
              )}
            </>
          ) : undefined
        }
      >
        {selectedRound && (() => {
          const prog = roundProgressMap.get(selectedRound.id);
          return (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <StatusChip label={selectedRound.state} tone={stateTone(selectedRound.state)} />
                {selectedRound.closedAt && (
                  <span className="text-[11px] text-slate-500">
                    Closed by {selectedRound.closedByName}
                  </span>
                )}
              </div>

              {prog && (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  <div className="rounded-lg border border-slate-200 p-2 text-center dark:border-slate-800">
                    <div className="font-mono tabular-nums text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                      {prog.published}
                    </div>
                    <div className="text-[10px] text-slate-500">Published</div>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-2 text-center dark:border-slate-800">
                    <div className="font-mono tabular-nums text-sm font-semibold text-indigo-700 dark:text-indigo-400">
                      {prog.submitted}
                    </div>
                    <div className="text-[10px] text-slate-500">Submitted</div>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-2 text-center dark:border-slate-800">
                    <div className="font-mono tabular-nums text-sm font-semibold text-sky-700 dark:text-sky-400">
                      {prog.scheduled}
                    </div>
                    <div className="text-[10px] text-slate-500">Scheduled</div>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-2 text-center dark:border-slate-800">
                    <div className="font-mono tabular-nums text-sm font-semibold text-amber-700 dark:text-amber-400">
                      {prog.notTested}
                    </div>
                    <div className="text-[10px] text-slate-500">Not tested</div>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-2 text-center dark:border-slate-800">
                    <div className="font-mono tabular-nums text-sm font-semibold text-slate-700 dark:text-slate-300">
                      {prog.excused}
                    </div>
                    <div className="text-[10px] text-slate-500">Excused</div>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-2 text-center dark:border-slate-800">
                    <div className="font-mono tabular-nums text-sm font-semibold text-slate-500">
                      {prog.total -
                        prog.published -
                        prog.submitted -
                        prog.scheduled -
                        prog.notTested -
                        prog.excused}
                    </div>
                    <div className="text-[10px] text-slate-500">Not sched.</div>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Athlete × Test progress grid
                  </h3>
                  {canManage && selectedRound.state !== 'Closed' && (
                    <span className="text-[11px] text-slate-500">
                      Click any cell to excuse / unexcuse
                    </span>
                  )}
                </div>

                <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-slate-50 dark:bg-slate-800/60">
                      <tr>
                        <th className="sticky left-0 bg-slate-50 px-2.5 py-2 font-medium dark:bg-slate-800">
                          Athlete
                        </th>
                        {selectedRound.testIds.map((tid) => {
                          const t = libraryTests.find((x) => x.id === tid);
                          return (
                            <th key={tid} className="px-2 py-2 font-medium whitespace-nowrap">
                              {t?.name ?? tid}
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {selectedRound.athleteIds.map((aid) => {
                        const ath = athletes.find((a) => a.id === aid);
                        return (
                          <tr key={aid}>
                            <td className="sticky left-0 bg-white px-2.5 py-1.5 font-medium text-slate-900 whitespace-nowrap dark:bg-slate-900 dark:text-slate-100">
                              {ath?.name ?? aid}
                            </td>
                            {selectedRound.testIds.map((tid) => {
                              const cell = computeRoundProgressCell({
                                round: selectedRound,
                                athleteId: aid,
                                testId: tid,
                                sessions,
                                testResults,
                              });
                              return (
                                <td key={tid} className="px-2 py-1.5">
                                  <button
                                    type="button"
                                    disabled={!canManage || selectedRound.state === 'Closed'}
                                    title={cell.reason ?? cell.state}
                                    onClick={() =>
                                      setCellAction({
                                        round: selectedRound,
                                        athleteId: aid,
                                        testId: tid,
                                        currentlyExcused: cell.state === 'Excused',
                                        reasonText: cell.reason,
                                      })
                                    }
                                    className={cn(
                                      'w-full rounded border px-1.5 py-1 text-center font-medium whitespace-nowrap cursor-pointer disabled:cursor-default',
                                      cellTone(cell.state)
                                    )}
                                  >
                                    {cell.state}
                                  </button>
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          );
        })()}
      </DetailSheet>

      {/* Create / Edit Round Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingRoundId ? 'Edit testing round' : 'Create testing round'}
            </DialogTitle>
            <DialogDescription>
              Select the testing window, athletes, and Ready tests to track in this round.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 text-xs">
            {fError && (
              <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-100">
                {fError}
              </div>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2 space-y-1">
                <label className="font-medium">Round name *</label>
                <input
                  value={fName}
                  onChange={(e) => setFName(e.target.value)}
                  placeholder="e.g., December Squad Baseline"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div className="space-y-1">
                <label className="font-medium">Purpose</label>
                <select
                  value={fPurpose}
                  onChange={(e) => setFPurpose(e.target.value as TestingRoundPurpose)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  {PURPOSES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-medium">Round lead</label>
                <select
                  value={fLeadId}
                  onChange={(e) => setFLeadId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                >
                  {staffUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-medium flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  <span>Start date *</span>
                </label>
                <input
                  type="date"
                  value={fStartDate}
                  onChange={(e) => setFStartDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div className="space-y-1">
                <label className="font-medium flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  <span>End date *</span>
                </label>
                <input
                  type="date"
                  value={fEndDate}
                  onChange={(e) => setFEndDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={fBaseline}
                onChange={(e) => setFBaseline(e.target.checked)}
              />
              <span>Mark as baseline testing round</span>
            </label>

            {/* Tests selection */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="font-medium">
                  Ready tests ({fTestIds.length} selected) *
                </label>
                <button
                  type="button"
                  onClick={() => setFTestIds([])}
                  className="text-[11px] text-slate-500 underline cursor-pointer"
                >
                  Clear tests
                </button>
              </div>
              <div className="grid max-h-40 grid-cols-1 gap-1.5 overflow-y-auto rounded-lg border border-slate-200 p-2 sm:grid-cols-2 dark:border-slate-700">
                {readyTests.map((t) => {
                  const checked = fTestIds.includes(t.id);
                  return (
                    <label
                      key={t.id}
                      className={cn(
                        'flex items-center gap-2 rounded px-2 py-1 cursor-pointer',
                        checked
                          ? 'bg-indigo-50 text-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-200'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800'
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setFTestIds((prev) =>
                            checked ? prev.filter((id) => id !== t.id) : [...prev, t.id]
                          )
                        }
                      />
                      <span className="truncate">{t.name}</span>
                      <span className="ml-auto text-[10px] text-slate-400">{t.unit}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Athletes selection */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="font-medium flex items-center gap-1">
                  <Users className="h-3.5 w-3.5" />
                  <span>Athletes ({fAthleteIds.length} selected) *</span>
                </label>
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-6 px-2 text-[11px]"
                    onClick={() => setFAthleteIds(activeAthletes.map((a) => a.id))}
                  >
                    All active ({activeAthletes.length})
                  </Button>
                  {rosters.map((ros) => (
                    <Button
                      key={ros.id}
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-6 px-2 text-[11px]"
                      onClick={() =>
                        setFAthleteIds((prev) =>
                          Array.from(
                            new Set([
                              ...prev,
                              ...ros.athleteIds.filter((id) =>
                                activeAthletes.some((a) => a.id === id)
                              ),
                            ])
                          )
                        )
                      }
                    >
                      + {ros.name}
                    </Button>
                  ))}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-6 px-2 text-[11px]"
                    onClick={() => setFAthleteIds([])}
                  >
                    Clear
                  </Button>
                </div>
              </div>
              <input
                value={athSearch}
                onChange={(e) => setAthSearch(e.target.value)}
                placeholder="Filter athletes…"
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
              />
              <div className="grid max-h-40 grid-cols-2 gap-1 overflow-y-auto rounded-lg border border-slate-200 p-2 sm:grid-cols-3 dark:border-slate-700">
                {activeAthletes
                  .filter(
                    (a) =>
                      !athSearch.trim() ||
                      a.name.toLowerCase().includes(athSearch.trim().toLowerCase())
                  )
                  .map((a) => {
                    const checked = fAthleteIds.includes(a.id);
                    return (
                      <label
                        key={a.id}
                        className="flex items-center gap-1.5 rounded px-1.5 py-1 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setFAthleteIds((prev) =>
                              checked ? prev.filter((id) => id !== a.id) : [...prev, a.id]
                            )
                          }
                        />
                        <span className="truncate">{a.name}</span>
                      </label>
                    );
                  })}
              </div>
            </div>

            {editingRoundId &&
              testingRounds.find((r) => r.id === editingRoundId)?.state === 'Open' && (
                <div className="space-y-1">
                  <label className="font-medium">Reason for editing Open round *</label>
                  <input
                    value={fEditReason}
                    onChange={(e) => setFEditReason(e.target.value)}
                    placeholder="At least 5 characters"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              )}

            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
              <Button type="button" variant="outline" size="sm" onClick={() => setFormOpen(false)}>
                Cancel
              </Button>
              {!editingRoundId && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleSaveRound(false)}
                >
                  Save as Draft
                </Button>
              )}
              <Button type="button" size="sm" onClick={() => handleSaveRound(true)}>
                {editingRoundId ? 'Save changes' : 'Create & Open round'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Close round confirm */}
      <ConfirmDialog
        open={Boolean(closeRoundTarget)}
        onOpenChange={(o) => {
          if (!o) setCloseRoundTarget(null);
        }}
        title="Close testing round?"
        description="Closing this round makes it read-only. New sessions will stop auto-linking to it."
        confirmLabel="Close round"
        destructive
        reasonRequired
        reasonLabel="Closing reason"
        onConfirm={(reason) => {
          if (!closeRoundTarget) return;
          const res = closeTestingRound(closeRoundTarget.id, reason);
          if (!res.ok) showErrorToast(res.error ?? 'Could not close round.');
          else showActionToast('Testing round closed');
        }}
      />

      {/* Excuse / Unexcuse cell dialog */}
      <ConfirmDialog
        open={Boolean(cellAction)}
        onOpenChange={(o) => {
          if (!o) setCellAction(null);
        }}
        title={
          cellAction?.currentlyExcused
            ? 'Remove excused status?'
            : 'Mark athlete as Excused for this test?'
        }
        description={
          cellAction
            ? `${
                athletes.find((a) => a.id === cellAction.athleteId)?.name ?? cellAction.athleteId
              } · ${
                libraryTests.find((t) => t.id === cellAction.testId)?.name ?? cellAction.testId
              }${
                cellAction.currentlyExcused && cellAction.reasonText
                  ? ` (Current reason: ${cellAction.reasonText})`
                  : ''
              }`
            : ''
        }
        confirmLabel={cellAction?.currentlyExcused ? 'Remove excused' : 'Mark excused'}
        reasonRequired={!cellAction?.currentlyExcused}
        reasonLabel="Excuse reason"
        onConfirm={(reason) => {
          if (!cellAction) return;
          const res = setRoundExcused(
            cellAction.round.id,
            cellAction.athleteId,
            cellAction.testId,
            !cellAction.currentlyExcused,
            reason
          );
          if (!res.ok) showErrorToast(res.error ?? 'Failed to update cell.');
          else {
            showActionToast(
              cellAction.currentlyExcused ? 'Excused status removed' : 'Marked as Excused'
            );
          }
        }}
      />
    </div>
  );
}
