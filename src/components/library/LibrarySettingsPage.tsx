import { Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  canManageLibrarySettings,
  validateAgeGroups,
} from '../../lib/libraryRules';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { cn } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import {
  type LibraryAgeGroup,
  type LibraryTest,
  ROSTER_SPORTS,
  type RosterSport,
} from '../../types/ams';
import { Button } from '../ui/button';
import { AccessDeniedView } from '../ui/state-wrappers';
import {
  ConfirmDialog,
  ErrorSummary,
  PageHeader,
  StatusChip,
  WhatsThisPopover,
} from './LibraryPrimitives';

import { computeFinalValuesFromResult } from '../../lib/libraryRules';

type SettingsTab = 'built-in' | 'unusual' | 'typical' | 'age-groups' | 'restricted';

export function LibrarySettingsPage() {
  const {
    activeRole,
    athletes,
    libraryTests,
    librarySettings,
    testResults,
    libraryReturnTarget,
    setNav,
    toggleTestDisabled,
    updateTestSportTags,
    setTestUnusualLimit,
    setTestTypicalError,
    saveLibraryAgeGroups,
    restoreRestrictedResult,
  } = useAmsStore();

  const [tab, setTab] = useState<SettingsTab>('built-in');
  const [toggleTarget, setToggleTarget] = useState<LibraryTest | null>(null);
  const [restoreTargetId, setRestoreTargetId] = useState<string | null>(null);
  const [editingSportsId, setEditingSportsId] = useState<string | null>(null);
  const [draftSports, setDraftSports] = useState<RosterSport[]>([]);

  const [editingLimitId, setEditingLimitId] = useState<string | null>(null);
  const [minLimitInput, setMinLimitInput] = useState('');
  const [maxLimitInput, setMaxLimitInput] = useState('');
  const [maxDeltaInput, setMaxDeltaInput] = useState('');

  const [editingTeId, setEditingTeId] = useState<string | null>(null);
  const [teValueInput, setTeValueInput] = useState('');
  const [teUnitInput, setTeUnitInput] = useState('');
  const [teSourceInput, setTeSourceInput] = useState('');

  const [ageGroupsDraft, setAgeGroupsDraft] = useState<LibraryAgeGroup[]>(
    () => librarySettings.ageGroups
  );

  const builtInTests = useMemo(
    () => libraryTests.filter((t) => t.origin === 'Built-in'),
    [libraryTests]
  );

  const readyOrgTests = useMemo(
    () =>
      libraryTests.filter(
        (t) => t.origin !== 'Built-in' && !t.isTemplate && t.state === 'Ready'
      ),
    [libraryTests]
  );

  const ageErrors = useMemo(
    () => validateAgeGroups(ageGroupsDraft),
    [ageGroupsDraft]
  );

  const restrictedResults = useMemo(
    () => testResults.filter((r) => r.state === 'Removed'),
    [testResults]
  );

  if (!canManageLibrarySettings(activeRole)) {
    return <AccessDeniedView resourceName="Library Settings" requiredRoles="Admin" />;
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Library Settings"
        subtitle="Admin-only configuration for built-in tests, unusual-result limits, typical error, centre age groups, and restricted records."
        backLabel={libraryReturnTarget?.label}
        onBack={libraryReturnTarget ? () => setNav(libraryReturnTarget.nav) : undefined}
      />

      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2 dark:border-slate-800">
        {(
          [
            { id: 'built-in', label: `Built-in tests (${builtInTests.length})` },
            { id: 'unusual', label: 'Unusual-result limits' },
            { id: 'typical', label: 'Typical error' },
            { id: 'age-groups', label: `Age groups (${ageGroupsDraft.length})` },
            { id: 'restricted', label: `Restricted records (${restrictedResults.length})` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={cn(
              'rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer',
              tab === item.id
                ? 'bg-indigo-600 text-white dark:bg-indigo-500'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-800'
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* 1. BUILT-IN TESTS */}
      {tab === 'built-in' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto dark:border-slate-800 dark:bg-slate-900 text-xs">
          <table className="w-full text-left border-collapse">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-300">
              <tr>
                <th className="px-4 py-2.5">Built-in test</th>
                <th className="px-3 py-2.5">Domain</th>
                <th className="px-3 py-2.5">Sport tags</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {builtInTests.map((t) => {
                const editingSports = editingSportsId === t.id;
                return (
                  <tr key={t.id}>
                    <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                      <div>{t.name}</div>
                      <div className="text-[11px] font-normal text-slate-500">
                        {t.instructions}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">{t.domain}</td>
                    <td className="px-3 py-2.5">
                      {editingSports ? (
                        <div className="space-y-2">
                          <div className="flex flex-wrap gap-1">
                            {ROSTER_SPORTS.map((sp) => {
                              const checked = draftSports.includes(sp);
                              return (
                                <button
                                  key={sp}
                                  type="button"
                                  onClick={() =>
                                    setDraftSports((prev) =>
                                      checked ? prev.filter((x) => x !== sp) : [...prev, sp]
                                    )
                                  }
                                  className={cn(
                                    'rounded border px-2 py-0.5 text-[11px] cursor-pointer',
                                    checked
                                      ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200'
                                      : 'border-slate-200 text-slate-500 dark:border-slate-700'
                                  )}
                                >
                                  {sp}
                                </button>
                              );
                            })}
                          </div>
                          <div className="flex gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              className="h-7 text-[11px]"
                              onClick={() => {
                                const res = updateTestSportTags(t.id, draftSports);
                                if (!res.ok) {
                                  showErrorToast(res.error ?? 'Could not save sports');
                                  return;
                                }
                                setEditingSportsId(null);
                                showActionToast(`Updated sport tags for ${t.name}`);
                              }}
                            >
                              Save tags
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 text-[11px]"
                              onClick={() => setEditingSportsId(null)}
                            >
                              Cancel
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-slate-600 dark:text-slate-300">
                            {t.sports.length > 0 ? t.sports.join(', ') : 'All sports'}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSportsId(t.id);
                              setDraftSports(t.sports);
                            }}
                            className="text-[11px] text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
                          >
                            Edit
                          </button>
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusChip
                        label={t.enabled ? 'Enabled' : 'Disabled'}
                        tone={t.enabled ? 'emerald' : 'rose'}
                      />
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 text-[11px]"
                        onClick={() => setToggleTarget(t)}
                      >
                        {t.enabled ? 'Disable' : 'Enable'}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* 2. UNUSUAL-RESULT LIMITS */}
      {tab === 'unusual' && (
        <div className="space-y-3 text-xs">
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-slate-600 dark:text-slate-300">
              Admin unusual-result limits are required before a numeric test can be weighted in a battery&apos;s overall ranking.
            </div>
            <WhatsThisPopover term="unusual-limit" />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-left border-collapse">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-2.5">Organisation Ready test</th>
                  <th className="px-3 py-2.5">Unit</th>
                  <th className="px-3 py-2.5">Min limit</th>
                  <th className="px-3 py-2.5">Max limit</th>
                  <th className="px-3 py-2.5">Max change</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {readyOrgTests.map((t) => {
                  const limit = librarySettings.unusualLimits[t.id];
                  const isEditing = editingLimitId === t.id;
                  return (
                    <tr key={t.id}>
                      <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                        {t.name}
                      </td>
                      <td className="px-3 py-2.5 text-slate-500">{t.unit || 'scale'}</td>
                      <td className="px-3 py-2.5 font-mono tabular-nums">
                        {isEditing ? (
                          <input
                            type="number"
                            step="any"
                            value={minLimitInput}
                            onChange={(e) => setMinLimitInput(e.target.value)}
                            className="w-24 rounded border border-slate-200 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-800"
                          />
                        ) : limit?.minLimit !== undefined ? (
                          limit.minLimit
                        ) : (
                          <span className="text-slate-400 font-sans">Not set</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums">
                        {isEditing ? (
                          <input
                            type="number"
                            step="any"
                            value={maxLimitInput}
                            onChange={(e) => setMaxLimitInput(e.target.value)}
                            className="w-24 rounded border border-slate-200 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-800"
                          />
                        ) : limit?.maxLimit !== undefined ? (
                          limit.maxLimit
                        ) : (
                          <span className="text-slate-400 font-sans">Not set</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums">
                        {isEditing ? (
                          <input
                            type="number"
                            step="any"
                            placeholder="Optional"
                            value={maxDeltaInput}
                            onChange={(e) => setMaxDeltaInput(e.target.value)}
                            className="w-24 rounded border border-slate-200 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-800"
                          />
                        ) : limit?.maxDelta !== undefined ? (
                          `±${limit.maxDelta}`
                        ) : (
                          <span className="text-slate-400 font-sans">Not set</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {isEditing ? (
                          <div className="inline-flex gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              className="h-7 text-[11px]"
                              onClick={() => {
                                const minV = minLimitInput.trim() !== '' ? Number(minLimitInput) : undefined;
                                const maxV = maxLimitInput.trim() !== '' ? Number(maxLimitInput) : undefined;
                                const deltaV = maxDeltaInput.trim() !== '' ? Number(maxDeltaInput) : undefined;
                                const res = setTestUnusualLimit(t.id, minV, maxV, deltaV);
                                if (!res.ok) {
                                  showErrorToast(res.error ?? 'Invalid limit');
                                  return;
                                }
                                setEditingLimitId(null);
                                showActionToast(`Updated unusual-result limit for ${t.name}`);
                              }}
                            >
                              Save
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 text-[11px]"
                              onClick={() => setEditingLimitId(null)}
                            >
                              Cancel
                            </Button>
                          </div>
                        ) : (
                          <div className="inline-flex gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 text-[11px]"
                              onClick={() => {
                                setEditingLimitId(t.id);
                                setMinLimitInput(
                                  limit?.minLimit !== undefined ? String(limit.minLimit) : ''
                                );
                                setMaxLimitInput(
                                  limit?.maxLimit !== undefined ? String(limit.maxLimit) : ''
                                );
                                setMaxDeltaInput(
                                  limit?.maxDelta !== undefined ? String(limit.maxDelta) : ''
                                );
                              }}
                            >
                              {limit ? 'Edit' : 'Set limit'}
                            </Button>
                            {limit && (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-7 text-[11px] text-rose-600"
                                onClick={() => {
                                  setTestUnusualLimit(t.id, undefined, undefined, undefined);
                                  showActionToast(`Cleared unusual-result limit for ${t.name}`);
                                }}
                              >
                                Clear
                              </Button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. TYPICAL ERROR */}
      {tab === 'typical' && (
        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2">
              <span className="text-slate-600 dark:text-slate-300">
                Typical error records for Stage 1 are
              </span>
              <StatusChip label="stored, not used yet" tone="amber" />
            </div>
            <WhatsThisPopover term="typical-error" />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-left border-collapse">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-2.5">Organisation Ready test</th>
                  <th className="px-3 py-2.5">Value</th>
                  <th className="px-3 py-2.5">Unit</th>
                  <th className="px-3 py-2.5">Source</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {readyOrgTests.map((t) => {
                  const te = librarySettings.typicalErrors[t.id];
                  const isEditing = editingTeId === t.id;
                  return (
                    <tr key={t.id}>
                      <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                        {t.name}
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums">
                        {isEditing ? (
                          <input
                            type="number"
                            step="any"
                            value={teValueInput}
                            onChange={(e) => setTeValueInput(e.target.value)}
                            className="w-20 rounded border border-slate-200 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-800"
                          />
                        ) : te ? (
                          te.value
                        ) : (
                          <span className="text-slate-400 font-sans">Not set</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        {isEditing ? (
                          <input
                            value={teUnitInput}
                            onChange={(e) => setTeUnitInput(e.target.value)}
                            className="w-20 rounded border border-slate-200 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-800"
                          />
                        ) : (
                          te?.unit ?? (t.unit || 'Not specified')
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        {isEditing ? (
                          <input
                            value={teSourceInput}
                            onChange={(e) => setTeSourceInput(e.target.value)}
                            placeholder="Source required"
                            className="w-56 rounded border border-slate-200 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-800"
                          />
                        ) : (
                          te?.source ?? <span className="text-slate-400">Not set</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <StatusChip label="stored, not used yet" tone="neutral" />
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {isEditing ? (
                          <div className="inline-flex gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              className="h-7 text-[11px]"
                              onClick={() => {
                                const res = setTestTypicalError(
                                  t.id,
                                  Number(teValueInput),
                                  teUnitInput,
                                  teSourceInput
                                );
                                if (!res.ok) {
                                  showErrorToast(res.error ?? 'Could not save typical error');
                                  return;
                                }
                                setEditingTeId(null);
                                showActionToast(`Saved typical error for ${t.name}`);
                              }}
                            >
                              Save
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 text-[11px]"
                              onClick={() => setEditingTeId(null)}
                            >
                              Cancel
                            </Button>
                          </div>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 text-[11px]"
                            onClick={() => {
                              setEditingTeId(t.id);
                              setTeValueInput(te ? String(te.value) : '');
                              setTeUnitInput(te?.unit ?? t.unit);
                              setTeSourceInput(te?.source ?? '');
                            }}
                          >
                            {te ? 'Edit' : 'Set'}
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. AGE GROUPS */}
      {tab === 'age-groups' && (
        <div className="space-y-4 text-xs">
          <ErrorSummary errors={ageErrors} title="Age groups cannot overlap or share edges" />

          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-slate-600 dark:text-slate-300">
                Centre-wide age bands used across athletes, rosters, and benchmarks. Age ranges must not overlap or share an edge age.
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setAgeGroupsDraft((prev) => [
                    ...prev,
                    {
                      id: `ag-${Date.now()}`,
                      name: '',
                      ageMin: 36,
                      ageMax: 45,
                    },
                  ])
                }
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add age group</span>
              </Button>
            </div>

            <div className="space-y-2">
              {ageGroupsDraft.map((g, idx) => (
                <div
                  key={g.id}
                  id={`age-group-${idx}`}
                  className="grid grid-cols-12 gap-2 items-center rounded-lg border border-slate-200 p-2.5 dark:border-slate-800"
                >
                  <input
                    value={g.name}
                    onChange={(e) =>
                      setAgeGroupsDraft((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x))
                      )
                    }
                    placeholder="Group name (e.g., U18 Academy)"
                    className="col-span-6 rounded border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                  />
                  <input
                    type="number"
                    value={g.ageMin}
                    onChange={(e) =>
                      setAgeGroupsDraft((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, ageMin: Number(e.target.value) } : x
                        )
                      )
                    }
                    aria-label="Minimum age"
                    className="col-span-2 rounded border border-slate-200 bg-white px-2.5 py-1.5 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-800"
                  />
                  <input
                    type="number"
                    value={g.ageMax}
                    onChange={(e) =>
                      setAgeGroupsDraft((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, ageMax: Number(e.target.value) } : x
                        )
                      )
                    }
                    aria-label="Maximum age"
                    className="col-span-2 rounded border border-slate-200 bg-white px-2.5 py-1.5 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-800"
                  />
                  <div className="col-span-2 flex justify-end">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={ageGroupsDraft.length <= 1}
                      onClick={() =>
                        setAgeGroupsDraft((prev) => prev.filter((_, i) => i !== idx))
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                disabled={ageErrors.length > 0}
                onClick={() => {
                  const res = saveLibraryAgeGroups(ageGroupsDraft);
                  if (!res.ok) {
                    showErrorToast(res.error ?? 'Could not save age groups');
                    return;
                  }
                  showActionToast('Age groups saved');
                }}
              >
                Save age groups
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 5. RESTRICTED RECORDS */}
      {tab === 'restricted' && (
        <div className="space-y-3 text-xs">
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
            Records removed via &quot;Remove and restrict&quot; are hidden from normal views. Only an Admin can restore them with a logged reason.
          </div>
          {restrictedResults.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-8 text-center text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              No restricted records.
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto dark:border-slate-800 dark:bg-slate-900">
              <table className="w-full text-left border-collapse">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-300">
                  <tr>
                    <th className="px-4 py-2.5">Athlete</th>
                    <th className="px-3 py-2.5">Test</th>
                    <th className="px-3 py-2.5">Result</th>
                    <th className="px-3 py-2.5">Date</th>
                    <th className="px-3 py-2.5">Restricted by &amp; reason</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {restrictedResults.map((res) => {
                    const ath = athletes.find((a) => a.id === res.athleteId);
                    const test = libraryTests.find((t) => t.id === res.testId);
                    const vals = test
                      ? computeFinalValuesFromResult(
                          res.trials,
                          test,
                          res.ratingCriteriaValues,
                          res.ratingLevel
                        )
                      : {};
                    const valueLabel =
                      vals.finalValue !== undefined
                        ? `${vals.finalValue}${test?.unit ? ` ${test.unit}` : ''}`
                        : res.notTestedReason ?? '—';
                    return (
                      <tr key={res.id}>
                        <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                          {ath?.name ?? res.athleteId}
                        </td>
                        <td className="px-3 py-2.5">{test?.name ?? res.testId}</td>
                        <td className="px-3 py-2.5 font-mono tabular-nums">{valueLabel}</td>
                        <td className="px-3 py-2.5 font-mono tabular-nums">
                          {res.performedDate ?? res.recordedAt.split('T')[0]}
                        </td>
                        <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">
                          <div>{res.restrictedByName ?? 'Admin'}</div>
                          <div className="text-[11px] text-slate-500">{res.restrictedReason ?? 'Restricted'}</div>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 text-[11px]"
                            onClick={() => setRestoreTargetId(res.id)}
                          >
                            Restore
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        onOpenChange={(o) => {
          if (!o) setToggleTarget(null);
        }}
        title={`${toggleTarget?.enabled ? 'Disable' : 'Enable'} "${toggleTarget?.name ?? ''}"?`}
        description="Changing built-in test availability is logged in the audit trail."
        confirmLabel={toggleTarget?.enabled ? 'Disable test' : 'Enable test'}
        destructive={Boolean(toggleTarget?.enabled)}
        reasonRequired
        reasonLabel="Reason"
        onConfirm={(reason) => {
          if (!toggleTarget) return;
          const res = toggleTestDisabled(toggleTarget.id, !toggleTarget.enabled, reason);
          if (!res.ok) {
            showErrorToast(res.error ?? 'Could not update test');
            return;
          }
          showActionToast(
            `${toggleTarget.name} ${toggleTarget.enabled ? 'disabled' : 'enabled'}`
          );
          setToggleTarget(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(restoreTargetId)}
        onOpenChange={(o) => {
          if (!o) setRestoreTargetId(null);
        }}
        title="Restore restricted result?"
        description="Restoring returns this record to Published status and logs an audit entry."
        confirmLabel="Restore record"
        reasonRequired
        reasonLabel="Reason (required)"
        onConfirm={(reason) => {
          if (!restoreTargetId) return;
          const res = restoreRestrictedResult(restoreTargetId, reason);
          if (!res.ok) {
            showErrorToast(res.error ?? 'Could not restore record');
            return;
          }
          showActionToast('Restricted record restored');
          setRestoreTargetId(null);
        }}
      />
    </div>
  );
}
