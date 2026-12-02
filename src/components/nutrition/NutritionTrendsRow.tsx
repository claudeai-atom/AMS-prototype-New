import { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  formatResultValue,
  formatShortMonDate,
  getAnthropometryGroup,
  getAthletePublishedResults,
  getResultDate,
} from '../../lib/libraryRules';
import { getAthleteAvailabilityOnDate } from '../../lib/nutritionRules';
import { addDays, formatDateCompact } from '../../lib/utils';
import type {
  Athlete,
  AvailabilityStatus,
  HooperEntry,
  LibraryTest,
  MedicalCase,
  NutritionCheckup,
  TestResult,
  TrainingSession,
} from '../../types/ams';
import { ChartCard } from '../library/LibraryPrimitives';

export function NutritionTrendsRow({
  athlete,
  today,
  hooperEntries,
  publicSessions,
  cases,
  testResults,
  libraryTests,
  checkups,
}: {
  athlete: Athlete;
  today: string;
  hooperEntries: HooperEntry[];
  publicSessions: TrainingSession[];
  cases: MedicalCase[];
  testResults: TestResult[];
  libraryTests: LibraryTest[];
  checkups: NutritionCheckup[];
}) {
  // 1. Hooper trend (last 14 days, 3 lines <= 3 lines, >= 4 points required for LineChart)
  const hooperPoints = useMemo(() => {
    const cutoff = addDays(today, -13);
    return hooperEntries
      .filter((h) => h.athleteId === athlete.id && h.date >= cutoff && h.date <= today)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((h) => ({
        date: h.date,
        label: h.date.slice(5),
        Sleep: h.sleep,
        Fatigue: h.fatigue,
        Soreness: h.soreness,
        Stress: h.stress,
      }));
  }, [hooperEntries, athlete.id, today]);

  // 2. Session load trend ("Load, not calories", 1 line, >= 4 points required)
  const loadPoints = useMemo(() => {
    const cutoff = addDays(today, -27);
    const byDate = new Map<string, { totalLoad: number; count: number }>();
    publicSessions
      .filter(
        (s) =>
          s.date >= cutoff &&
          s.date <= today &&
          s.athleteIds.includes(athlete.id) &&
          !s.attendance[athlete.id]?.addedInError &&
          s.explicitState !== 'Cancelled' &&
          s.outcome !== 'Not Conducted'
      )
      .forEach((s) => {
        const rec = s.attendance[athlete.id];
        if (!rec || rec.status !== 'Present' || typeof rec.rpe !== 'number') return;
        const [sh, sm] = s.startTime.split(':').map(Number);
        const [eh, em] = s.endTime.split(':').map(Number);
        const defaultMins = Math.max(0, eh * 60 + em - (sh * 60 + sm));
        const mins = rec.minutesOverride ?? defaultMins;
        const load = Math.round(rec.rpe * mins);
        const cur = byDate.get(s.date) ?? { totalLoad: 0, count: 0 };
        byDate.set(s.date, { totalLoad: cur.totalLoad + load, count: cur.count + 1 });
      });

    return Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, info]) => ({
        date,
        label: date.slice(5),
        Load: info.totalLoad,
        sessions: info.count,
      }));
  }, [publicSessions, athlete.id, today]);

  // 3. Availability trend (last 10 days, 1 line, no clinical diagnosis)
  const availabilityPoints = useMemo(() => {
    const scoreOf = (status: AvailabilityStatus) =>
      status === 'Fit' ? 2 : status === 'Restricted' ? 1 : 0;

    return Array.from({ length: 10 }, (_, idx) => {
      const date = addDays(today, idx - 9);
      const st = getAthleteAvailabilityOnDate(athlete, cases, date);
      return {
        date,
        label: date.slice(5),
        status: st,
        Score: scoreOf(st),
      };
    });
  }, [athlete, cases, today]);

  // 4. Published anthropometry (from Sports Science Library, read-only)
  const anthroSeriesList = useMemo(() => {
    const published = getAthletePublishedResults(athlete.id, testResults);
    const byTest = new Map<string, TestResult[]>();
    published.forEach((r) => {
      const t = libraryTests.find((x) => x.id === r.testId);
      if (!t || !getAnthropometryGroup(t)) return;
      const arr = byTest.get(t.id) ?? [];
      arr.push(r);
      byTest.set(t.id, arr);
    });
    return Array.from(byTest.entries()).map(([testId, list]) => {
      const test = libraryTests.find((t) => t.id === testId)!;
      const sorted = [...list].sort((a, b) => getResultDate(a).localeCompare(getResultDate(b)));
      return {
        test,
        points: sorted.map((r) => ({
          id: r.id,
          date: getResultDate(r),
          label: formatShortMonDate(getResultDate(r)),
          value: typeof r.finalValue === 'number' ? r.finalValue : null,
          formatted: formatResultValue(r.finalValue, test),
          method: test.bodyMeasureMethod ?? r.method ?? test.methodBrief ?? 'Standard method',
        })),
      };
    });
  }, [athlete.id, testResults, libraryTests]);

  const [selectedAnthroId, setSelectedAnthroId] = useState<string>('');
  const activeAnthro =
    anthroSeriesList.find((s) => s.test.id === selectedAnthroId) ?? anthroSeriesList[0];

  // 5. Goals from Nutrition check-ups
  const latestCheckupWithGoals = useMemo(() => {
    return checkups
      .filter((c) => c.athleteId === athlete.id && c.output.goals.length > 0)
      .sort((a, b) => b.lastSavedAt.localeCompare(a.lastSavedAt))[0];
  }, [checkups, athlete.id]);

  const goalPoints = useMemo(() => {
    if (!latestCheckupWithGoals) return [];
    return latestCheckupWithGoals.output.goals.map((g, idx) => ({
      index: idx + 1,
      label: `G${idx + 1}`,
      description: g.description,
      measure: g.measure,
      targetDate: g.targetDate,
    }));
  }, [latestCheckupWithGoals]);

  const latestHooper = hooperPoints[hooperPoints.length - 1];
  const latestLoad = loadPoints[loadPoints.length - 1];
  const currentAvail = availabilityPoints[availabilityPoints.length - 1];
  const latestAnthroPoint = activeAnthro?.points[activeAnthro.points.length - 1];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Nutrition trends
        </h3>
        <span className="text-[11px] text-slate-500">
          Separate monitoring trends with source and date · No combined score
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* 1. Hooper trend */}
        <ChartCard
          title="Morning Check (Hooper)"
          subtitle={`Source: Morning Check${
            latestHooper ? ` · Latest ${formatDateCompact(latestHooper.date)}` : ''
          }`}
          summary={
            hooperPoints.length === 0
              ? 'No Morning Check entries in the last 14 days.'
              : `${hooperPoints.length} check-in days recorded (1–7 scale, higher = greater strain).`
          }
          chartSlot={
            hooperPoints.length < 4 ? (
              <div className="flex h-[200px] items-center justify-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-500 dark:border-slate-800">
                Not enough data (at least 4 entries needed for a trend line)
              </div>
            ) : (
              <div className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={hooperPoints}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                    <YAxis domain={[1, 7]} tick={{ fontSize: 10 }} />
                    <RechartsTooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Line type="monotone" dataKey="Sleep" stroke="#4f46e5" strokeWidth={2} />
                    <Line type="monotone" dataKey="Fatigue" stroke="#0284c7" strokeWidth={1.75} />
                    <Line type="monotone" dataKey="Soreness" stroke="#64748b" strokeWidth={1.75} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )
          }
          tableSlot={
            hooperPoints.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">Not enough data</div>
            ) : (
              <div className="max-h-[220px] overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-800">
                    <tr>
                      <th className="py-1.5 pr-3">Date</th>
                      <th className="py-1.5 px-2 text-right">Sleep</th>
                      <th className="py-1.5 px-2 text-right">Fatigue</th>
                      <th className="py-1.5 px-2 text-right">Soreness</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {[...hooperPoints].reverse().map((row) => (
                      <tr key={row.date}>
                        <td className="py-1.5 pr-3 font-mono tabular-nums">{row.date}</td>
                        <td className="py-1.5 px-2 text-right font-mono tabular-nums">
                          {row.Sleep}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono tabular-nums">
                          {row.Fatigue}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono tabular-nums">
                          {row.Soreness}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          }
        />

        {/* 2. Session load trend ("Load, not calories") */}
        <ChartCard
          title="Session load · Load, not calories"
          subtitle={`Source: Staff-rated Load (public sessions)${
            latestLoad ? ` · Latest ${formatDateCompact(latestLoad.date)}` : ` · ${today}`
          }`}
          summary={
            loadPoints.length === 0
              ? 'No rated public sessions recorded in the last 28 days.'
              : `${loadPoints.length} training days with staff-rated effort × minutes (AU). Load, not calories.`
          }
          chartSlot={
            loadPoints.length < 4 ? (
              <div className="flex h-[200px] items-center justify-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-500 dark:border-slate-800">
                Not enough data (at least 4 session days needed for a trend line)
              </div>
            ) : (
              <div className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={loadPoints}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <RechartsTooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Line
                      type="monotone"
                      dataKey="Load"
                      name="Load (AU)"
                      stroke="#4f46e5"
                      strokeWidth={2}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )
          }
          tableSlot={
            loadPoints.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">Not enough data</div>
            ) : (
              <div className="max-h-[220px] overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-800">
                    <tr>
                      <th className="py-1.5 pr-3">Date</th>
                      <th className="py-1.5 px-2 text-right">Sessions</th>
                      <th className="py-1.5 pl-2 text-right">Load (AU)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {[...loadPoints].reverse().map((row) => (
                      <tr key={row.date}>
                        <td className="py-1.5 pr-3 font-mono tabular-nums">{row.date}</td>
                        <td className="py-1.5 px-2 text-right font-mono tabular-nums">
                          {row.sessions}
                        </td>
                        <td className="py-1.5 pl-2 text-right font-mono tabular-nums">
                          {row.Load} AU
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          }
        />

        {/* 3. Availability trend */}
        <ChartCard
          title="Training availability"
          subtitle={`Source: Availability · ${formatDateCompact(today)}`}
          summary={`Current status: ${currentAvail?.status ?? 'Fit'} (2 = Fit, 1 = Restricted, 0 = Unfit).`}
          chartSlot={
            availabilityPoints.length < 4 ? (
              <div className="flex h-[200px] items-center justify-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-500 dark:border-slate-800">
                Not enough data
              </div>
            ) : (
              <div className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={availabilityPoints}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                    <YAxis
                      domain={[0, 2]}
                      ticks={[0, 1, 2]}
                      tickFormatter={(v) => (v === 2 ? 'Fit' : v === 1 ? 'Restr' : 'Unfit')}
                      tick={{ fontSize: 10 }}
                    />
                    <RechartsTooltip
                      formatter={(val) =>
                        Number(val) === 2
                          ? 'Fit'
                          : Number(val) === 1
                          ? 'Restricted'
                          : 'Unfit'
                      }
                    />
                    <Line
                      type="stepAfter"
                      dataKey="Score"
                      name="Availability"
                      stroke="#475569"
                      strokeWidth={2}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )
          }
          tableSlot={
            <div className="max-h-[220px] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-800">
                  <tr>
                    <th className="py-1.5 pr-3">Date</th>
                    <th className="py-1.5 pl-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {[...availabilityPoints].reverse().map((row) => (
                    <tr key={row.date}>
                      <td className="py-1.5 pr-3 font-mono tabular-nums">{row.date}</td>
                      <td className="py-1.5 pl-2">{row.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          }
        />

        {/* 4. Published Anthropometry */}
        <ChartCard
          title="Published anthropometry"
          subtitle={`Source: Sports Science Library${
            latestAnthroPoint ? ` · Latest ${latestAnthroPoint.label}` : ''
          }`}
          headerExtra={
            anthroSeriesList.length > 1 ? (
              <select
                aria-label="Select anthropometry measure"
                value={activeAnthro?.test.id ?? ''}
                onChange={(e) => setSelectedAnthroId(e.target.value)}
                className="h-7 rounded-lg border border-slate-200 bg-white px-2 text-[11px] dark:border-slate-700 dark:bg-slate-800"
              >
                {anthroSeriesList.map((s) => (
                  <option key={s.test.id} value={s.test.id}>
                    {s.test.name}
                  </option>
                ))}
              </select>
            ) : null
          }
          summary={
            !activeAnthro
              ? 'Not published — no published body measures in Sports Science Library.'
              : `Latest: ${latestAnthroPoint?.formatted ?? '—'} on ${latestAnthroPoint?.label} (${latestAnthroPoint?.method}).`
          }
          chartSlot={
            !activeAnthro ? (
              <div className="flex h-[200px] items-center justify-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-500 dark:border-slate-800">
                Not published
              </div>
            ) : activeAnthro.points.length < 4 ? (
              <div className="flex h-[200px] flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-slate-200 px-4 text-center text-xs text-slate-500 dark:border-slate-800">
                <span>
                  Not enough data for line chart ({activeAnthro.points.length} published result
                  {activeAnthro.points.length === 1 ? '' : 's'}; 4 needed)
                </span>
                <span className="text-[11px] text-slate-400">
                  Switch to Table view to see all published values, dates, and methods.
                </span>
              </div>
            ) : (
              <div className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={activeAnthro.points}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <RechartsTooltip />
                    <Line
                      type="monotone"
                      dataKey="value"
                      name={`${activeAnthro.test.name} (${activeAnthro.test.unit})`}
                      stroke="#4f46e5"
                      strokeWidth={2}
                      connectNulls
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )
          }
          tableSlot={
            !activeAnthro ? (
              <div className="py-6 text-center text-xs text-slate-500">Not published</div>
            ) : (
              <div className="max-h-[220px] overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-800">
                    <tr>
                      <th className="py-1.5 pr-3">Date</th>
                      <th className="py-1.5 px-2">Value</th>
                      <th className="py-1.5 pl-2">Method</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {[...activeAnthro.points].reverse().map((pt) => (
                      <tr key={pt.id}>
                        <td className="py-1.5 pr-3 font-mono tabular-nums">{pt.date}</td>
                        <td className="py-1.5 px-2 font-mono font-semibold tabular-nums">
                          {pt.formatted}
                        </td>
                        <td className="py-1.5 pl-2 text-slate-500">{pt.method}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          }
        />
      </div>

      {/* 5. Nutrition check-up goals */}
      <ChartCard
        title="Nutrition check-up goals"
        subtitle={`Source: Nutrition check-up${
          latestCheckupWithGoals?.submittedAt
            ? ` · ${formatDateCompact(latestCheckupWithGoals.submittedAt.slice(0, 10))}`
            : ''
        }`}
        summary={
          goalPoints.length === 0
            ? 'No nutrition check-up goals set yet.'
            : `${goalPoints.length} active goal${goalPoints.length === 1 ? '' : 's'} with measure and target date.`
        }
        minHeightClass="min-h-[140px]"
        chartSlot={
          goalPoints.length >= 4 ? (
            <div className="h-[180px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={goalPoints}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <RechartsTooltip />
                  <Line type="monotone" dataKey="index" name="Goal" stroke="#4f46e5" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="space-y-2">
              {goalPoints.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500">Not enough data</div>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {goalPoints.map((g) => (
                    <div
                      key={g.label}
                      className="rounded-lg border border-slate-200 p-2.5 text-xs dark:border-slate-800"
                    >
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {g.description}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-500">
                        Measure: {g.measure || '—'} · Target date:{' '}
                        <span className="font-mono tabular-nums">{g.targetDate || '—'}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        }
        tableSlot={
          goalPoints.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500">Not enough data</div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-1.5 pr-3">Goal</th>
                  <th className="py-1.5 px-2">Measure</th>
                  <th className="py-1.5 pl-2">Target date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {goalPoints.map((g) => (
                  <tr key={g.label}>
                    <td className="py-1.5 pr-3 font-medium">{g.description}</td>
                    <td className="py-1.5 px-2 text-slate-600 dark:text-slate-300">{g.measure}</td>
                    <td className="py-1.5 pl-2 font-mono tabular-nums">{g.targetDate}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        }
      />
    </div>
  );
}
