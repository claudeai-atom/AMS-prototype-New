import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  History,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  canImportLibrary,
  generatePastResultsTemplateCsv,
  isTestUsableInRoundOrBattery,
  parsePastImportRows,
  readSpreadsheetToSheets,
  type PastImportParsedRow,
} from '../../lib/libraryRules';
import { cn, formatDate } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { Button } from '../ui/button';
import {
  ConfirmDialog,
  LibraryEmptyState,
  StatusChip,
  Stepper,
} from './LibraryPrimitives';

export function PastResultsImportWizard() {
  const activeRole = useAmsStore((s) => s.activeRole);
  const athletes = useAmsStore((s) => s.athletes);
  const libraryTests = useAmsStore((s) => s.libraryTests);
  const testResults = useAmsStore((s) => s.testResults);
  const librarySettings = useAmsStore((s) => s.librarySettings);
  const importBatches = useAmsStore((s) => s.importBatches);
  const publishImportedResultsBatch = useAmsStore((s) => s.publishImportedResultsBatch);
  const undoImportBatch = useAmsStore((s) => s.undoImportBatch);

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [fileName, setFileName] = useState('');
  const [rawRows, setRawRows] = useState<Array<Record<string, unknown>>>([]);
  const [uploadError, setUploadError] = useState('');
  const [testMapping, setTestMapping] = useState<Record<string, string>>({});
  const [excludedDuplicates, setExcludedDuplicates] = useState<Record<number, boolean>>({});
  const [lastBatchSummary, setLastBatchSummary] = useState<{ batchId: string; count: number } | null>(
    null
  );
  const [undoTargetBatchId, setUndoTargetBatchId] = useState<string | null>(null);

  const isAdmin = canImportLibrary(activeRole);
  const usableTests = useMemo(
    () => libraryTests.filter((t) => isTestUsableInRoundOrBattery(t)),
    [libraryTests]
  );

  const uniqueOldTestNames = useMemo(() => {
    const names = new Set<string>();
    rawRows.forEach((r) => {
      const n = String(r.old_test_name ?? '').trim();
      if (n) names.add(n);
    });
    return Array.from(names);
  }, [rawRows]);

  const parsedResult = useMemo(() => {
    if (rawRows.length === 0) return { parsed: [] as PastImportParsedRow[], templateError: undefined };
    return parsePastImportRows({
      rows: rawRows,
      testMapping,
      athletes,
      tests: usableTests,
      existingResults: testResults,
      settings: librarySettings,
    });
  }, [rawRows, testMapping, athletes, usableTests, testResults, librarySettings]);

  const rowsToPublish = useMemo(
    () =>
      parsedResult.parsed.filter(
        (r) =>
          r.status !== 'Skipped' &&
          !(r.status === 'Possible duplicate' && excludedDuplicates[r.rowNumber] !== false)
      ),
    [parsedResult.parsed, excludedDuplicates]
  );

  const counts = useMemo(() => {
    const map = { Ready: 0, 'Needs attention': 0, 'Possible duplicate': 0, Skipped: 0 };
    parsedResult.parsed.forEach((r) => {
      map[r.status]++;
    });
    return map;
  }, [parsedResult.parsed]);

  if (!isAdmin) {
    return (
      <LibraryEmptyState
        variant="not-available"
        title="Admin access required"
        description="Only an Admin can import past results or undo historical import batches."
      />
    );
  }

  const handleDownloadTemplate = () => {
    const csv = generatePastResultsTemplateCsv(athletes);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'past_results_template.csv';
    a.click();
    URL.revokeObjectURL(url);
    showActionToast('Downloaded past results CSV template');
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setUploadError('');
    const res = await readSpreadsheetToSheets(file);
    if (res.error) {
      setUploadError(res.error);
      return;
    }
    const rows = res.sheets[0]?.rows ?? [];
    if (rows.length === 0) {
      setUploadError('The uploaded file has no data rows.');
      return;
    }
    if (rows.length > 5000) {
      setUploadError('File exceeds the 5,000 row limit.');
      return;
    }
    const cols = Object.keys(rows[0] ?? {});
    if (!cols.includes('athlete_id') || !cols.includes('old_test_name') || !cols.includes('value')) {
      setUploadError(
        'Wrong template: expected athlete_id, old_test_name, performed_date, and value columns.'
      );
      return;
    }
    setFileName(file.name);
    setRawRows(rows);
    // Auto-match obvious old test names where possible
    const autoMap: Record<string, string> = {};
    const distinct = new Set(rows.map((r) => String(r.old_test_name ?? '').trim()).filter(Boolean));
    distinct.forEach((oldName) => {
      const lower = oldName.toLowerCase();
      const hit = usableTests.find(
        (t) =>
          t.name.toLowerCase() === lower ||
          (lower.includes('cmj') && t.id === 'test-org-cmj') ||
          (lower.includes('50m') && t.id === 'test-org-50m') ||
          (lower.includes('sit') && t.id === 'test-org-sit-reach')
      );
      if (hit) autoMap[oldName] = hit.id;
    });
    setTestMapping(autoMap);
    setExcludedDuplicates({});
    setStep(3);
  };

  const handlePublishImport = () => {
    const res = publishImportedResultsBatch(fileName || 'past_import.csv', rowsToPublish);
    if (!res.ok) {
      showErrorToast(res.error ?? 'Failed to import past results.');
      return;
    }
    setLastBatchSummary({ batchId: res.batchId ?? '', count: res.count ?? 0 });
    setStep(5);
    showActionToast(`Imported ${res.count} past result(s)`);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Import past results (Admin only)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Imported rows are published directly and tagged{' '}
              <span className="font-medium text-slate-700 dark:text-slate-300">Imported</span>.
            </p>
          </div>
          {step > 1 && step < 5 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setStep(1);
                setRawRows([]);
                setFileName('');
                setUploadError('');
              }}
            >
              Start over
            </Button>
          )}
        </div>

        <Stepper
          steps={[
            { number: 1, name: 'Template' },
            { number: 2, name: 'Upload & check' },
            { number: 3, name: 'Map tests' },
            { number: 4, name: 'Review' },
            { number: 5, name: 'Done' },
          ]}
          currentStep={step}
          onSelectStep={(n) => {
            if (n <= step && step < 5) setStep(n as 1 | 2 | 3 | 4 | 5);
          }}
        />

        {step === 1 && (
          <div className="space-y-3 text-xs">
            <p className="text-slate-600 dark:text-slate-300">
              Download the CSV template containing athlete IDs and required columns, fill your
              historical values, and upload in Step 2 (up to 5 MB and 5,000 rows).
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" onClick={handleDownloadTemplate}>
                <Download className="h-3.5 w-3.5" />
                <span>Download CSV template</span>
              </Button>
              <Button type="button" size="sm" onClick={() => setStep(2)}>
                Continue to upload
              </Button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3 text-xs">
            {uploadError && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-100">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{uploadError}</span>
              </div>
            )}
            <label className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/40 cursor-pointer">
              <Upload className="h-6 w-6 text-slate-400 mb-2" />
              <span className="font-medium text-slate-800 dark:text-slate-200">
                Choose CSV or XLSX file to upload
              </span>
              <span className="mt-1 text-[11px] text-slate-500">
                Max 5 MB · Max 5,000 rows
              </span>
              <input
                type="file"
                accept=".csv,.xlsx,.xls"
                className="hidden"
                onChange={(e) => {
                  void handleFileChange(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3 text-xs">
            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <FileSpreadsheet className="h-4 w-4" />
              <span>
                File: <strong>{fileName}</strong> ({rawRows.length} row(s))
              </span>
            </div>
            <div className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
              {uniqueOldTestNames.map((oldName) => (
                <div
                  key={oldName}
                  className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2 last:border-0 last:pb-0 dark:border-slate-800"
                >
                  <span className="font-medium text-slate-800 dark:text-slate-200">{oldName}</span>
                  <select
                    value={testMapping[oldName] ?? ''}
                    onChange={(e) =>
                      setTestMapping((prev) => ({ ...prev, [oldName]: e.target.value }))
                    }
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="">Skip (unmapped)</option>
                    {usableTests.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.unit})
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setStep(2)}>
                Back
              </Button>
              <Button type="button" size="sm" onClick={() => setStep(4)}>
                Review import rows
              </Button>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5 dark:border-emerald-800 dark:bg-emerald-950/40">
                <div className="font-mono tabular-nums text-base font-semibold text-emerald-800 dark:text-emerald-300">
                  {counts.Ready}
                </div>
                <div className="text-[11px] text-emerald-700 dark:text-emerald-400">Ready</div>
              </div>
              <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 dark:border-amber-800 dark:bg-amber-950/40">
                <div className="font-mono tabular-nums text-base font-semibold text-amber-800 dark:text-amber-300">
                  {counts['Needs attention']}
                </div>
                <div className="text-[11px] text-amber-700 dark:text-amber-400">Needs attention</div>
              </div>
              <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 p-2.5 dark:border-indigo-800 dark:bg-indigo-950/40">
                <div className="font-mono tabular-nums text-base font-semibold text-indigo-800 dark:text-indigo-300">
                  {counts['Possible duplicate']}
                </div>
                <div className="text-[11px] text-indigo-700 dark:text-indigo-400">
                  Possible duplicate
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800">
                <div className="font-mono tabular-nums text-base font-semibold text-slate-700 dark:text-slate-300">
                  {counts.Skipped}
                </div>
                <div className="text-[11px] text-slate-500">Skipped</div>
              </div>
            </div>

            <div className="max-h-64 overflow-auto rounded-lg border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-50 dark:bg-slate-800">
                  <tr>
                    <th className="px-2.5 py-2">Row</th>
                    <th className="px-2.5 py-2">Athlete</th>
                    <th className="px-2.5 py-2">Test</th>
                    <th className="px-2.5 py-2">Date</th>
                    <th className="px-2.5 py-2">Value</th>
                    <th className="px-2.5 py-2">Status</th>
                    <th className="px-2.5 py-2">Include</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {parsedResult.parsed.map((row) => {
                    const isDup = row.status === 'Possible duplicate';
                    const includeDup = excludedDuplicates[row.rowNumber] === false;
                    return (
                      <tr key={row.rowNumber}>
                        <td className="px-2.5 py-1.5 font-mono tabular-nums">{row.rowNumber}</td>
                        <td className="px-2.5 py-1.5">{row.athleteName}</td>
                        <td className="px-2.5 py-1.5">
                          {libraryTests.find((t) => t.id === row.mappedTestId)?.name ??
                            row.oldTestName}
                        </td>
                        <td className="px-2.5 py-1.5 font-mono tabular-nums">
                          {row.performedDate}
                        </td>
                        <td className="px-2.5 py-1.5 font-mono tabular-nums">
                          {row.value ?? '—'}
                        </td>
                        <td className="px-2.5 py-1.5">
                          <div className="space-y-0.5">
                            <StatusChip
                              label={row.status}
                              tone={
                                row.status === 'Ready'
                                  ? 'emerald'
                                  : row.status === 'Needs attention'
                                  ? 'amber'
                                  : row.status === 'Possible duplicate'
                                  ? 'indigo'
                                  : 'slate'
                              }
                            />
                            <div className="text-[10px] text-slate-500">{row.message}</div>
                          </div>
                        </td>
                        <td className="px-2.5 py-1.5">
                          {isDup ? (
                            <input
                              type="checkbox"
                              checked={includeDup}
                              onChange={(e) =>
                                setExcludedDuplicates((prev) => ({
                                  ...prev,
                                  [row.rowNumber]: !e.target.checked,
                                }))
                              }
                            />
                          ) : row.status === 'Skipped' ? (
                            '—'
                          ) : (
                            'Yes'
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setStep(3)}>
                Back
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={rowsToPublish.length === 0}
                onClick={handlePublishImport}
              >
                Import {rowsToPublish.length} result(s)
              </Button>
            </div>
          </div>
        )}

        {step === 5 && lastBatchSummary && (
          <div className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 text-xs dark:border-emerald-800 dark:bg-emerald-950/40">
            <div className="flex items-center gap-2 font-semibold text-emerald-900 dark:text-emerald-200">
              <CheckCircle2 className="h-4 w-4" />
              <span>
                Imported {lastBatchSummary.count} result(s) as Published (Imported)
              </span>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setStep(1);
                setRawRows([]);
                setFileName('');
              }}
            >
              Import another file
            </Button>
          </div>
        )}
      </div>

      {/* Import History */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-slate-500" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Import history
          </h3>
        </div>
        {importBatches.length === 0 ? (
          <p className="text-xs text-slate-500">No import batches recorded yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {importBatches.map((b) => (
              <div
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100">
                    <span>{b.fileName}</span>
                    <StatusChip
                      label={b.undone ? 'Undone' : 'Imported'}
                      tone={b.undone ? 'slate' : 'emerald'}
                    />
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {b.rowCount ?? b.resultIds.length} result(s) · By {b.importedByName} on{' '}
                    {formatDate(b.importedAt.slice(0, 10))}
                    {b.undone && b.undoneReason ? ` · Undone: ${b.undoneReason}` : ''}
                  </div>
                </div>
                {!b.undone && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setUndoTargetBatchId(b.id)}
                    className={cn('text-rose-700 border-rose-200 hover:bg-rose-50')}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Undo batch</span>
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(undoTargetBatchId)}
        onOpenChange={(o) => {
          if (!o) setUndoTargetBatchId(null);
        }}
        title="Undo import batch?"
        description="All results from this import batch will be voided. Existing non-imported results stay untouched."
        confirmLabel="Undo batch"
        destructive
        reasonRequired
        reasonLabel="Reason"
        onConfirm={(reason) => {
          if (!undoTargetBatchId) return;
          const res = undoImportBatch(undoTargetBatchId, reason);
          if (!res.ok) showErrorToast(res.error ?? 'Could not undo batch.');
          else showActionToast('Import batch undone');
        }}
      />
    </div>
  );
}
