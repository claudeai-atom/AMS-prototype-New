import { Award, Layers, Medal, Trophy } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  canTestCountInBatteryRanking,
  computeBatteryRankingCohort,
  computeSingleTestRankingCohort,
  findAthleteAgeGroup,
} from '../../lib/libraryRules';
import { cn, formatShortDate, parseClock } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import { ROSTER_SPORTS, type RosterSport } from '../../types/ams';
import { Button } from '../ui/button';
import {
  DataTable,
  LibraryEmptyState,
  LibrarySkeleton,
  PageHeader,
  StatusChip,
  WhatsThisPopover,
} from './LibraryPrimitives';

type RankingMode = 'single-test' | 'battery';
type CohortScope = 'centre' | 'sport' | 'roster' | 'age-group';

export function RankingsPage() {
  const {
    activeRole,
    activeUserId,
    users,
    athletes,
    rosters,
    libraryTests,
    libraryBatteries,
    librarySettings,
    testResults,
    demoClock,
    simulatedViewState,
    rankingContext,
    libraryReturnTarget,
    setNav,
    openLibrarySection,
    openAthleteProfile,
  } = useAmsStore();

  const { date: todayDate } = parseClock(demoClock);
  const activeUser = users.find((u) => u.id === activeUserId);
  const isAthlete = activeRole === 'Athlete';
  const viewerAthleteId = isAthlete ? activeUser?.athleteId : undefined;

  const rankableTests = useMemo(
    () =>
      libraryTests
        .filter(
          (t) =>
            !t.isTemplate &&
            t.enabled &&
            t.state === 'Ready' &&
            (t.domain !== 'Psychology & Cognition' || activeRole === 'Psychologist') &&
            canTestCountInBatteryRanking(t).ok
        )
        .sort((a, b) => a.name.localeCompare(b.name)),
    [libraryTests, activeRole]
  );

  const rankableBatteries = useMemo(
    () =>
      libraryBatteries
        .filter((b) => b.state === 'Ready' && !b.inactive && b.overallRanking.enabled)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [libraryBatteries]
  );

  const [mode, setMode] = useState<RankingMode>(() =>
    rankingContext?.batteryId ? 'battery' : 'single-test'
  );
  const [selectedTestId, setSelectedTestId] = useState<string>(
    () => rankingContext?.testId ?? rankableTests[0]?.id ?? ''
  );
  const [selectedBatteryId, setSelectedBatteryId] = useState<string>(
    () => rankingContext?.batteryId ?? rankableBatteries[0]?.id ?? ''
  );
  const [scope, setScope] = useState<CohortScope>(() =>
    rankingContext?.rosterId ? 'roster' : 'centre'
  );
  const [selectedSport, setSelectedSport] = useState<RosterSport>('Football');
  const [selectedRosterId, setSelectedRosterId] = useState<string>(
    () => rankingContext?.rosterId ?? rosters[0]?.id ?? ''
  );
  const [selectedAgeGroupId, setSelectedAgeGroupId] = useState<string>(
    () => librarySettings.ageGroups[0]?.id ?? ''
  );
  const [genderFilter, setGenderFilter] = useState<'ALL' | 'Male' | 'Female'>('ALL');

  useEffect(() => {
    if (!rankingContext) return;
    if (rankingContext.batteryId) {
      setMode('battery');
      setSelectedBatteryId(rankingContext.batteryId);
    } else if (rankingContext.testId) {
      setMode('single-test');
      setSelectedTestId(rankingContext.testId);
    }
    if (rankingContext.rosterId) {
      setScope('roster');
      setSelectedRosterId(rankingContext.rosterId);
    }
  }, [rankingContext]);

  const cohortAthletes = useMemo(() => {
    let base = athletes.filter((a) => a.status !== 'Deactivated');
    if (scope === 'sport') {
      base = base.filter(
        (a) =>
          a.mainSport === selectedSport ||
          a.sport === selectedSport ||
          a.sportDetails?.some((d) => d.sport === selectedSport)
      );
    } else if (scope === 'roster') {
      const r = rosters.find((x) => x.id === selectedRosterId);
      base = r ? base.filter((a) => r.athleteIds.includes(a.id)) : [];
    } else if (scope === 'age-group') {
      const ag = librarySettings.ageGroups.find((g) => g.id === selectedAgeGroupId);
      if (ag) {
        base = base.filter((a) => findAthleteAgeGroup(a.age, [ag])?.id === ag.id);
      }
    }
    if (genderFilter !== 'ALL') {
      base = base.filter((a) => a.gender === genderFilter);
    }
    return base;
  }, [
    athletes,
    scope,
    selectedSport,
    selectedRosterId,
    selectedAgeGroupId,
    genderFilter,
    rosters,
    librarySettings.ageGroups,
  ]);

  const selectedTest = libraryTests.find((t) => t.id === selectedTestId);
  const selectedBattery = libraryBatteries.find((b) => b.id === selectedBatteryId);

  const rankingOut = useMemo(() => {
    if (mode === 'single-test') {
      if (!selectedTest) {
        return {
          eligible: false,
          blockedReason: 'Select a rankable Ready test.',
          count: 0,
          rows: [],
        };
      }
      return computeSingleTestRankingCohort({
        athletes: cohortAthletes,
        test: selectedTest,
        results: testResults,
        settings: librarySettings,
        todayDate,
        minCount: 5,
        viewerAthleteId,
      });
    }
    if (!selectedBattery) {
      return {
        eligible: false,
        blockedReason: 'Select an active Ready battery with overall ranking enabled.',
        count: 0,
        rows: [],
      };
    }
    return computeBatteryRankingCohort({
      athletes: cohortAthletes,
      battery: selectedBattery,
      tests: libraryTests,
      results: testResults,
      settings: librarySettings,
      todayDate,
      minCount: 5,
      viewerAthleteId,
    });
  }, [
    mode,
    selectedTest,
    selectedBattery,
    cohortAthletes,
    testResults,
    librarySettings,
    libraryTests,
    todayDate,
    viewerAthleteId,
  ]);

  if (simulatedViewState === 'loading') {
    return <LibrarySkeleton />;
  }

  const scopeRoster =
    scope === 'roster' ? rosters.find((r) => r.id === selectedRosterId) : undefined;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Rankings"
        subtitle="Session-only competition rankings across the centre, sport, roster, or age group (last 12 months, Demo data)."
        backLabel={libraryReturnTarget?.label ?? 'Library Overview'}
        onBack={() => {
          if (libraryReturnTarget) {
            setNav(libraryReturnTarget.nav);
          } else {
            openLibrarySection('library-overview');
          }
        }}
        actions={
          <div className="flex items-center gap-2">
            <WhatsThisPopover term="overall-ranking" inlineLabel="How rankings work" />
            <StatusChip label="Demo data" tone="neutral" />
          </div>
        }
      />

      {/* Controls */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 text-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setMode('single-test')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium cursor-pointer',
                mode === 'single-test'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 dark:text-slate-400'
              )}
            >
              <Medal className="h-3.5 w-3.5" />
              <span>Single test</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('battery')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium cursor-pointer',
                mode === 'battery'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 dark:text-slate-400'
              )}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Battery overall</span>
            </button>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span>
              Cohort size: <strong className="font-mono tabular-nums">{cohortAthletes.length}</strong> athletes
            </span>
            <span>·</span>
            <span>Minimum 5 session-recorded athletes required</span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {mode === 'single-test' ? (
            <div className="space-y-1">
              <label className="font-medium">Test</label>
              <select
                value={selectedTestId}
                onChange={(e) => setSelectedTestId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
              >
                {rankableTests.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.unit || t.type})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="space-y-1">
              <label className="font-medium">Battery</label>
              <select
                value={selectedBatteryId}
                onChange={(e) => setSelectedBatteryId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
              >
                {rankableBatteries.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1">
            <label className="font-medium">Cohort</label>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as CohortScope)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="centre">Whole centre</option>
              <option value="sport">By sport</option>
              <option value="roster">By roster</option>
              <option value="age-group">By age group</option>
            </select>
          </div>

          {scope === 'sport' && (
            <div className="space-y-1">
              <label className="font-medium">Sport</label>
              <select
                value={selectedSport}
                onChange={(e) => setSelectedSport(e.target.value as RosterSport)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
              >
                {ROSTER_SPORTS.map((sp) => (
                  <option key={sp} value={sp}>
                    {sp}
                  </option>
                ))}
              </select>
            </div>
          )}

          {scope === 'roster' && (
            <div className="space-y-1">
              <label className="font-medium">Roster</label>
              <select
                value={selectedRosterId}
                onChange={(e) => setSelectedRosterId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
              >
                {rosters.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.sport})
                  </option>
                ))}
              </select>
            </div>
          )}

          {scope === 'age-group' && (
            <div className="space-y-1">
              <label className="font-medium">Age group</label>
              <select
                value={selectedAgeGroupId}
                onChange={(e) => setSelectedAgeGroupId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
              >
                {librarySettings.ageGroups.map((ag) => (
                  <option key={ag.id} value={ag.id}>
                    {ag.name} ({ag.ageMin}–{ag.ageMax}y)
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1">
            <label className="font-medium">Gender</label>
            <select
              value={genderFilter}
              onChange={(e) => setGenderFilter(e.target.value as 'ALL' | 'Male' | 'Female')}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="ALL">All genders</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
            </select>
          </div>
        </div>

        {scopeRoster && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
            <span>
              Athlete roster ranking visibility:{' '}
              <strong>
                {scopeRoster.athleteRosterRankingEnabled ? 'Enabled for athletes' : 'Staff only'}
              </strong>
            </span>
          </div>
        )}
      </div>

      {/* Results / Blocked State */}
      {!rankingOut.eligible ? (
        <LibraryEmptyState
          variant="no-match"
          title={rankingOut.blockedReason ?? 'Rankings unavailable'}
          description={`Found ${rankingOut.count} eligible published session result(s) in this cohort over the last 12 months. Imported results, drafts, ratings, body measures, and tests without Admin unusual-result limits are excluded.`}
        />
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-600" />
              <span>
                Showing <strong className="font-mono tabular-nums">{rankingOut.rows.length}</strong> ranked athlete(s)
                {mode === 'single-test' && selectedTest
                  ? ` · ${selectedTest.direction}`
                  : selectedBattery
                  ? ` · Weighted percentile points across ${Object.values(selectedBattery.overallRanking.weights).filter((w) => w > 0).length} tests`
                  : ''}
              </span>
            </div>
            <span>Competition ranking (1, 1, 3 on ties) · Imported results excluded</span>
          </div>

          <DataTable
            rows={rankingOut.rows}
            rowKey={(r) => r.athleteId}
            onRowClick={isAthlete ? undefined : (r) => openAthleteProfile(r.athleteId)}
            columns={[
              {
                key: 'rank',
                header: 'Rank',
                numeric: true,
                sortValue: (r) => r.position,
                render: (r) => (
                  <span className="inline-flex items-center gap-1 font-mono font-semibold tabular-nums">
                    {r.position <= 3 && <Award className="h-3.5 w-3.5 text-amber-500" />}
                    #{r.position}
                  </span>
                ),
              },
              {
                key: 'athlete',
                header: 'Athlete',
                sortValue: (r) => r.athleteName,
                render: (r) => {
                  const ath = athletes.find((a) => a.id === r.athleteId);
                  return (
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {r.athleteName}
                      </span>
                      {ath && (
                        <span className="text-[11px] text-slate-500">
                          {ath.mainSport} · {ath.gender} · {ath.age}y
                        </span>
                      )}
                      {r.isOwn && <StatusChip label="You" tone="indigo" />}
                    </div>
                  );
                },
              },
              {
                key: 'value',
                header: mode === 'single-test' ? 'Latest Value' : 'Overall Score',
                align: 'right',
                numeric: true,
                render: (r) => (
                  <span className="font-mono font-semibold tabular-nums text-indigo-700 dark:text-indigo-300">
                    {r.valueDisplay}
                  </span>
                ),
              },
              ...(mode === 'battery'
                ? [
                    {
                      key: 'breakdown',
                      header: 'Test Breakdown',
                      render: (r: (typeof rankingOut.rows)[number]) => (
                        <div className="flex flex-wrap gap-1.5">
                          {(r.countedTestPositions ?? []).map((tp) => (
                            <span
                              key={tp.testId}
                              className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-mono tabular-nums dark:border-slate-700 dark:bg-slate-800"
                            >
                              {tp.testName}: #{tp.position}/{tp.total} ({tp.valueDisplay})
                            </span>
                          ))}
                        </div>
                      ),
                    },
                  ]
                : []),
              {
                key: 'date',
                header: 'Date',
                sortValue: (r) => r.date,
                render: (r) => (
                  <span className="font-mono text-slate-500 tabular-nums">
                    {formatShortDate(r.date)}
                  </span>
                ),
              },
              ...(!isAthlete
                ? [
                    {
                      key: 'action',
                      header: '',
                      align: 'right' as const,
                      render: (r: (typeof rankingOut.rows)[number]) => (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 text-[11px]"
                          onClick={(e) => {
                            e.stopPropagation();
                            openAthleteProfile(r.athleteId);
                          }}
                        >
                          Profile
                        </Button>
                      ),
                    },
                  ]
                : []),
            ]}
            renderPhoneCard={(r) => ({
              title: `#${r.position} · ${r.athleteName}`,
              subtitle: formatShortDate(r.date),
              badge: <StatusChip label={r.valueDisplay} tone="indigo" />,
              facts:
                r.countedTestPositions?.slice(0, 4).map((tp) => ({
                  label: tp.testName,
                  value: `#${tp.position} (${tp.valueDisplay})`,
                })) ?? [
                  { label: 'Result', value: r.valueDisplay },
                  { label: 'Date', value: formatShortDate(r.date) },
                ],
            })}
          />
        </div>
      )}
    </div>
  );
}
