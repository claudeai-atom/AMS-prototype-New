import { CheckCircle2, ClipboardList, Clock, Flag, Lock } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  canNutritionistViewAthleteProfile,
  getAgeOnDate,
  getAthleteDisplayPlanStatus,
} from '../../lib/nutritionRules';
import { showActionToast } from '../../lib/toast';
import { formatDateCompact, parseClock } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import type { Athlete } from '../../types/ams';
import {
  DataTable,
  FilterBar,
  LibraryEmptyState,
  PageHeader,
  StatusChip,
  type DataTableColumn,
} from '../library/LibraryPrimitives';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';

interface QueueRow {
  athlete: Athlete;
  rosterName: string;
  age: number;
  consented: boolean;
  starterStatus: 'Not started' | 'Draft' | 'Submitted';
  planStatus: string;
  waitingSinceDate: string;
}

export function NutritionQueuePage() {
  const {
    activeRole,
    activeUserId,
    demoClock,
    athletes,
    rosters,
    nutritionAssignments,
    nutritionConsents,
    nutritionStarterForms,
    nutritionPlans,
    nutritionFollowUps,
    nutritionCoachReviewRequests,
    markCoachReviewRequestReviewed,
    openAthleteProfile,
    recordNutritionAccess,
  } = useAmsStore();

  const [rosterFilter, setRosterFilter] = useState('ALL');
  const [formFilter, setFormFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (activeRole === 'Nutritionist') {
      recordNutritionAccess('Opened Nutrition queue');
    }
  }, [activeRole, activeUserId]);

  const { date: today } = parseClock(demoClock);

  const rows = useMemo<QueueRow[]>(() => {
    if (activeRole !== 'Nutritionist') return [];
    const items: QueueRow[] = [];
    for (const ath of athletes) {
      if (ath.status === 'Deactivated') continue;
      const access = canNutritionistViewAthleteProfile(
        ath,
        activeUserId,
        nutritionAssignments,
        nutritionConsents,
        rosters,
        today
      );
      if (!access.assigned || !access.assignment) continue;
      if (access.assignment.nutritionistId !== activeUserId) continue;

      const roster = rosters.find((r) => r.id === ath.rosterId);
      const form = nutritionStarterForms[ath.id];
      const starterStatus: QueueRow['starterStatus'] = form?.status ?? 'Not started';
      const waitingSinceDate =
        access.consentState.record?.acceptedAt?.slice(0, 10) ??
        access.assignment.startDate;
      const planStatus = getAthleteDisplayPlanStatus({
        athlete: ath,
        assignments: nutritionAssignments,
        plans: nutritionPlans,
        rosters,
        today,
        consented: access.consented,
      });

      items.push({
        athlete: ath,
        rosterName: roster?.name ?? 'Unassigned',
        age: getAgeOnDate(ath.dateOfBirth, today),
        consented: access.consented,
        starterStatus,
        planStatus,
        waitingSinceDate,
      });
    }

    // Oldest first
    return items.sort((a, b) => a.waitingSinceDate.localeCompare(b.waitingSinceDate));
  }, [
    activeRole,
    athletes,
    activeUserId,
    nutritionAssignments,
    nutritionConsents,
    rosters,
    nutritionStarterForms,
    nutritionPlans,
    today,
  ]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (q && !row.athlete.name.toLowerCase().includes(q)) return false;
      if (rosterFilter !== 'ALL' && row.athlete.rosterId !== rosterFilter) return false;
      if (formFilter === 'Consent pending') return !row.consented;
      if (formFilter !== 'ALL') {
        if (!row.consented) return false;
        if (row.starterStatus !== formFilter) return false;
      }
      return true;
    });
  }, [rows, search, rosterFilter, formFilter]);

  if (activeRole !== 'Nutritionist') {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-14 text-center">
          <Lock className="h-6 w-6 text-slate-500 mb-2" />
          <h2 className="text-base font-semibold">Not available</h2>
          <p className="mt-1 text-xs text-slate-500">
            Only Nutritionist can view the Nutrition queue.
          </p>
        </CardContent>
      </Card>
    );
  }

  const columns: DataTableColumn<QueueRow>[] = [
    {
      key: 'name',
      header: 'Athlete',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-medium text-slate-900 dark:text-slate-100">
            {row.athlete.name}
          </span>
          {nutritionFollowUps[row.athlete.id]?.needsReminder && (
            <StatusChip
              label="Needs a reminder"
              tone="indigo"
              icon={<Flag className="h-3 w-3" />}
            />
          )}
        </div>
      ),
    },
    {
      key: 'roster',
      header: 'Roster',
      render: (row) => <span>{row.consented ? row.rosterName : '—'}</span>,
    },
    {
      key: 'age',
      header: 'Age',
      render: (row) => (
        <span className="font-mono tabular-nums">{row.consented ? row.age : '—'}</span>
      ),
    },
    {
      key: 'starter',
      header: 'Starter form',
      render: (row) => {
        if (!row.consented) {
          return (
            <StatusChip
              label="Consent pending"
              tone="neutral"
              icon={<Clock className="h-3 w-3" />}
            />
          );
        }
        return (
          <StatusChip
            label={
              row.starterStatus === 'Submitted'
                ? 'Starter form submitted'
                : `Starter form: ${row.starterStatus}`
            }
            tone={row.starterStatus === 'Submitted' ? 'indigo' : 'neutral'}
            icon={
              row.starterStatus === 'Submitted' ? (
                <CheckCircle2 className="h-3 w-3" />
              ) : (
                <ClipboardList className="h-3 w-3" />
              )
            }
          />
        );
      },
    },
    {
      key: 'plan',
      header: 'Plan',
      render: (row) => (
        <StatusChip
          label={row.planStatus}
          tone={row.planStatus.startsWith('Published') ? 'indigo' : 'neutral'}
        />
      ),
    },
    {
      key: 'waiting',
      header: 'Waiting since',
      render: (row) => (
        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
          {row.consented
            ? `Waiting since ${formatDateCompact(row.waitingSinceDate)}`
            : 'Consent pending'}
        </span>
      ),
    },
  ];

  const waitingCoachReviews = nutritionCoachReviewRequests.filter(
    (r) => r.status === 'Waiting'
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Nutrition queue"
        subtitle="Demo data · Assigned athletes ordered oldest first. Athletes without consent show Consent pending with no data."
      />

      {waitingCoachReviews.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">
              Coach review requests ({waitingCoachReviews.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 dark:divide-slate-800">
            {waitingCoachReviews.map((req) => {
              const ath = athletes.find((a) => a.id === req.athleteId);
              return (
                <div
                  key={req.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs first:pt-1 last:pb-1"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {ath?.name ?? req.athleteId}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Coach asked for a nutrition review · {req.coachName} ·{' '}
                      <span className="font-mono tabular-nums">
                        {formatDateCompact(req.createdAt.slice(0, 10))}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => openAthleteProfile(req.athleteId, 'nutrition')}
                    >
                      Open profile
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        markCoachReviewRequestReviewed(req.id);
                        showActionToast('Marked reviewed.');
                      }}
                    >
                      Mark reviewed
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      <FilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search athlete..."
        quickFilters={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by roster"
              value={rosterFilter}
              onChange={(e) => setRosterFilter(e.target.value)}
              className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="ALL">All rosters</option>
              {rosters.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by starter form or consent status"
              value={formFilter}
              onChange={(e) => setFormFilter(e.target.value)}
              className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="ALL">All statuses</option>
              <option value="Not started">Starter form: Not started</option>
              <option value="Draft">Starter form: Draft</option>
              <option value="Submitted">Starter form: Submitted</option>
              <option value="Consent pending">Consent pending</option>
            </select>
          </div>
        }
        activeChips={[
          ...(rosterFilter !== 'ALL'
            ? [
                {
                  key: 'roster',
                  label: `Roster: ${rosters.find((r) => r.id === rosterFilter)?.name ?? rosterFilter}`,
                  onRemove: () => setRosterFilter('ALL'),
                },
              ]
            : []),
          ...(formFilter !== 'ALL'
            ? [
                {
                  key: 'status',
                  label: `Status: ${formFilter}`,
                  onRemove: () => setFormFilter('ALL'),
                },
              ]
            : []),
        ]}
        onClearAll={() => {
          setSearch('');
          setRosterFilter('ALL');
          setFormFilter('ALL');
        }}
        shownCount={filteredRows.length}
        totalCount={rows.length}
      />

      <DataTable
        rows={filteredRows}
        columns={columns}
        rowKey={(r) => r.athlete.id}
        onRowClick={(r) => openAthleteProfile(r.athlete.id, 'nutrition')}
        renderPhoneCard={(r) => ({
          title: r.athlete.name,
          subtitle: r.consented ? `${r.rosterName} · Age ${r.age}` : 'Consent pending',
          badge: !r.consented ? (
            <StatusChip
              label="Consent pending"
              tone="neutral"
              icon={<Clock className="h-3 w-3" />}
            />
          ) : (
            <StatusChip
              label={
                r.starterStatus === 'Submitted'
                  ? 'Starter form submitted'
                  : `Starter form: ${r.starterStatus}`
              }
              tone={r.starterStatus === 'Submitted' ? 'indigo' : 'neutral'}
              icon={
                r.starterStatus === 'Submitted' ? (
                  <CheckCircle2 className="h-3 w-3" />
                ) : (
                  <ClipboardList className="h-3 w-3" />
                )
              }
            />
          ),
          facts: [
            { label: 'Plan', value: r.planStatus },
            {
              label: 'Waiting since',
              value: r.consented
                ? `Waiting since ${formatDateCompact(r.waitingSinceDate)}`
                : 'Consent pending',
            },
          ],
        })}
        emptySlot={
          <LibraryEmptyState
            variant="nothing-yet"
            title="No assigned athletes in queue"
            description="Athletes assigned to you appear here once Admin creates an assignment."
          />
        }
      />
    </div>
  );
}
