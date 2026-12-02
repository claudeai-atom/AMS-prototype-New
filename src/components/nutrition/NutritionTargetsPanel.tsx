import { Edit3, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  isTargetAllowedForAthlete,
  isUnder18OnDate,
  NUTRITION_AUTHORITY_ORDER,
} from '../../lib/nutritionRules';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { addDays, parseClock } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import {
  NUTRITION_TARGET_NAMES,
  type Athlete,
  type NutritionReferenceRow,
  type NutritionTarget,
  type NutritionTargetName,
} from '../../types/ams';
import { ConfirmDialog, StatusChip } from '../library/LibraryPrimitives';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';

export function NutritionTargetsPanel({ athlete }: { athlete: Athlete }) {
  const {
    demoClock,
    nutritionTargets,
    nutritionReferenceValues,
    saveNutritionTarget,
    deleteNutritionTarget,
    updateNutritionReferenceValues,
  } = useAmsStore();

  const { date: today } = parseClock(demoClock);
  const under18 = isUnder18OnDate(athlete, today);

  const athleteTargets = useMemo(
    () =>
      nutritionTargets
        .filter((t) => t.athleteId === athlete.id)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [nutritionTargets, athlete.id]
  );

  // Target Editor State (zero defaults/suggestions)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState<NutritionTargetName>('Carbohydrate');
  const [customName, setCustomName] = useState('');
  const [valueOrRange, setValueOrRange] = useState('');
  const [unit, setUnit] = useState('');
  const [source, setSource] = useState('');
  const [reason, setReason] = useState('');
  const [date, setDate] = useState(today);
  const [reviewDate, setReviewDate] = useState(addDays(today, 21));
  const [isWeightLossTarget, setIsWeightLossTarget] = useState(false);

  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  // Reference values editing (18+ only)
  const [editingRefs, setEditingRefs] = useState(false);
  const [refVersion, setRefVersion] = useState(nutritionReferenceValues.version);
  const [refSourceLine, setRefSourceLine] = useState(nutritionReferenceValues.sourceLine);
  const [refRows, setRefRows] = useState<NutritionReferenceRow[]>(nutritionReferenceValues.rows);

  const openNewForm = () => {
    setEditingId(null);
    setName('Carbohydrate');
    setCustomName('');
    setValueOrRange('');
    setUnit('');
    setSource('');
    setReason('');
    setDate(today);
    setReviewDate(addDays(today, 21));
    setIsWeightLossTarget(false);
    setShowForm(true);
  };

  const openEditForm = (t: NutritionTarget) => {
    setEditingId(t.id);
    setName(t.name);
    setCustomName(t.customName ?? '');
    setValueOrRange(t.valueOrRange);
    setUnit(t.unit);
    setSource(t.source);
    setReason(t.reason);
    setDate(t.date);
    setReviewDate(t.reviewDate);
    setIsWeightLossTarget(Boolean(t.isWeightLossTarget));
    setShowForm(true);
  };

  const liveGuard = isTargetAllowedForAthlete(
    { name, customName, valueOrRange, unit, reason, isWeightLossTarget },
    athlete,
    today
  );

  const handleSaveTarget = () => {
    const res = saveNutritionTarget(
      athlete.id,
      {
        name,
        customName: name === 'Other' ? customName.trim() : undefined,
        valueOrRange: valueOrRange.trim(),
        unit: unit.trim(),
        source: source.trim(),
        reason: reason.trim(),
        isWeightLossTarget,
        date,
        reviewDate,
      },
      editingId ?? undefined
    );
    if (!res.ok) {
      showErrorToast(res.error ?? 'Could not save target.');
      return;
    }
    showActionToast(editingId ? 'Target updated.' : 'Target saved.');
    setShowForm(false);
    setEditingId(null);
  };

  const handleSaveRefs = () => {
    const res = updateNutritionReferenceValues({
      version: refVersion,
      sourceLine: refSourceLine,
      rows: refRows,
    });
    if (!res.ok) {
      showErrorToast(res.error ?? 'Could not update reference values.');
      return;
    }
    showActionToast('Reference values updated.');
    setEditingRefs(false);
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Athlete Targets List & Entry */}
      <Card>
        <CardHeader className="border-b border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm">Targets with reasons</CardTitle>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Every value or range is entered by the Nutritionist with a required reason. No automatic calculations or suggested numbers.
              </p>
            </div>
            {!showForm && (
              <Button type="button" size="sm" onClick={openNewForm}>
                <Plus className="h-3.5 w-3.5" />
                <span>Add target</span>
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="pt-4 space-y-4">
          {showForm && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                {editingId ? 'Edit target' : 'New nutrition target'}
              </div>

              {!liveGuard.allowed && (
                <div className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-slate-600" />
                  <span>{liveGuard.message}</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <label className="font-medium block">Target *</label>
                  <select
                    value={name}
                    onChange={(e) => setName(e.target.value as NutritionTargetName)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-900"
                  >
                    {NUTRITION_TARGET_NAMES.map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>

                {name === 'Other' && (
                  <div className="space-y-1">
                    <label className="font-medium block">Custom name *</label>
                    <input
                      value={customName}
                      onChange={(e) => setCustomName(e.target.value)}
                      placeholder="e.g., Iron-rich food pairing"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <label className="font-medium block">Value or range *</label>
                  <input
                    value={valueOrRange}
                    onChange={(e) => setValueOrRange(e.target.value)}
                    placeholder="Type value or range"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-medium block">Unit</label>
                  <input
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="e.g., g/kg/day or serving"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-medium block">Source</label>
                  <input
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                    placeholder="e.g., Position paper or check-up notes"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-medium block">Date</label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-medium block">Review date</label>
                  <input
                    type="date"
                    value={reviewDate}
                    onChange={(e) => setReviewDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-medium block">Reason (required) *</label>
                <textarea
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Why this target applies to this athlete right now..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                />
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isWeightLossTarget}
                  onChange={(e) => setIsWeightLossTarget(e.target.checked)}
                />
                <span>Weight-loss target</span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setShowForm(false);
                    setEditingId(null);
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={!liveGuard.allowed}
                  onClick={handleSaveTarget}
                >
                  Save target
                </Button>
              </div>
            </div>
          )}

          {athleteTargets.length === 0 ? (
            <div className="py-6 text-center text-slate-500">
              No targets set yet for {athlete.name}.
            </div>
          ) : (
            <div className="space-y-2.5">
              {athleteTargets.map((t) => (
                <div
                  key={t.id}
                  className="rounded-xl border border-slate-200 p-3.5 space-y-1.5 dark:border-slate-800"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {t.name === 'Other' && t.customName ? t.customName : t.name}
                        </span>
                        <StatusChip
                          label={`${t.valueOrRange}${t.unit ? ` ${t.unit}` : ''}`}
                          tone="indigo"
                        />
                      </div>
                      <div className="mt-1 text-slate-700 dark:text-slate-300">
                        <span className="text-slate-500">Reason:</span> {t.reason}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 text-[11px]"
                        onClick={() => openEditForm(t)}
                      >
                        <Edit3 className="h-3 w-3" />
                        <span>Edit</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 text-[11px]"
                        onClick={() => setDeleteConfirmId(t.id)}
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Delete</span>
                      </Button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-4 text-[11px] text-slate-500">
                    <span>Source: {t.source || '—'}</span>
                    <span>Set by {t.setByName}</span>
                    <span className="font-mono tabular-nums">Date: {t.date}</span>
                    <span className="font-mono tabular-nums">
                      Review: {t.reviewDate || 'Not set'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Reference Values Panel (Adult 18+ only; hidden for Under 18) */}
      <Card>
        <CardHeader className="border-b border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm">Reference values</CardTitle>
              {!under18 && (
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {nutritionReferenceValues.sourceLine} · Version {nutritionReferenceValues.version}
                </p>
              )}
            </div>
            {!under18 && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  if (!editingRefs) {
                    setRefVersion(nutritionReferenceValues.version);
                    setRefSourceLine(nutritionReferenceValues.sourceLine);
                    setRefRows(nutritionReferenceValues.rows);
                  }
                  setEditingRefs((v) => !v);
                }}
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>{editingRefs ? 'Cancel edit' : 'Edit reference values'}</span>
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="pt-4">
          {under18 ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
              Reference ranges are not shown for athletes under 18. Use your own qualified judgement.
            </div>
          ) : editingRefs ? (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="font-medium block">Version</label>
                  <input
                    value={refVersion}
                    onChange={(e) => setRefVersion(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-medium block">Source line</label>
                  <input
                    value={refSourceLine}
                    onChange={(e) => setRefSourceLine(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>
              <div className="space-y-2">
                {refRows.map((row) => (
                  <div
                    key={row.id}
                    className="grid grid-cols-1 gap-2 sm:grid-cols-3 rounded-lg border border-slate-200 p-2 dark:border-slate-800"
                  >
                    <input
                      value={row.nutrient}
                      onChange={(e) =>
                        setRefRows((prev) =>
                          prev.map((r) =>
                            r.id === row.id ? { ...r, nutrient: e.target.value } : r
                          )
                        )
                      }
                      className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                    <input
                      value={row.rangeText}
                      onChange={(e) =>
                        setRefRows((prev) =>
                          prev.map((r) =>
                            r.id === row.id ? { ...r, rangeText: e.target.value } : r
                          )
                        )
                      }
                      className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                    <input
                      value={row.notes}
                      onChange={(e) =>
                        setRefRows((prev) =>
                          prev.map((r) =>
                            r.id === row.id ? { ...r, notes: e.target.value } : r
                          )
                        )
                      }
                      className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                ))}
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" size="sm" onClick={handleSaveRefs}>
                  Save reference values
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-800">
                  <tr>
                    <th className="py-1.5 pr-3">Nutrient / Timing</th>
                    <th className="py-1.5 px-2">Adult reference range</th>
                    <th className="py-1.5 pl-2">Context</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {nutritionReferenceValues.rows.map((row) => (
                    <tr key={row.id}>
                      <td className="py-2 pr-3 font-medium">{row.nutrient}</td>
                      <td className="py-2 px-2 font-mono tabular-nums">{row.rangeText}</td>
                      <td className="py-2 pl-2 text-slate-500">{row.notes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="text-[11px] text-slate-400">
                Last updated by {nutritionReferenceValues.updatedByName} (
                {nutritionReferenceValues.updatedAt.replace('T', ' ')})
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Order of authority short help list */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-xs">Order of authority</CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-4 text-xs text-slate-700 dark:text-slate-300">
            {NUTRITION_AUTHORITY_ORDER.map((item, idx) => (
              <li
                key={item}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 dark:border-slate-800"
              >
                <span className="font-mono font-semibold text-slate-500 mr-1.5">
                  {idx + 1}.
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(deleteConfirmId)}
        onOpenChange={(o) => {
          if (!o) setDeleteConfirmId(null);
        }}
        title="Delete nutrition target?"
        description="This removes the target from future draft plans. Earlier published plan snapshots keep their target records."
        confirmLabel="Delete target"
        destructive
        onConfirm={() => {
          if (!deleteConfirmId) return;
          const res = deleteNutritionTarget(deleteConfirmId);
          if (res.ok) showActionToast('Target removed.');
          setDeleteConfirmId(null);
        }}
      />
    </div>
  );
}
