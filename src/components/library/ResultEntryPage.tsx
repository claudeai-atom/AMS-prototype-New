import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Ban,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileSpreadsheet,
  RefreshCw,
  SlidersHorizontal,
  Upload,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildSessionExportCsv,
  buildSessionExportWorkbookBlob,
  canRecordTestResult,
  computeFinalValuesFromResult,
  getEffectiveSessionTestRoundId,
  getSessionRecordingWindowEndDate,
  isResultCompleteForSubmission,
  isSessionTooEarlyToRecord,
  isValidPerformedTimeInSession,
  isWithinRecordingWindow,
  parseMinSecToSeconds,
  parseSessionUploadRows,
  readSpreadsheetToSheets,
  splitSecondsToMinSec,
  validateValueAgainstTestBounds,
  type SessionUploadRowResult,
} from '../../lib/libraryRules';
import { cn, formatDate } from '../../lib/utils';
import { useAmsStore } from '../../store/useAmsStore';
import {
  NOT_TESTED_REASONS,
  type LibraryTest,
  type NotTestedReason,
  type ResultTrial,
  type TestResult,
} from '../../types/ams';
import { showActionToast, showErrorToast } from '../../lib/toast';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import {
  ConfirmDialog,
  DetailSheet,
  LibraryEmptyState,
  SaveIndicator,
  StatusChip,
} from './LibraryPrimitives';

interface RowDraftBuffer {
  trials: Array<{
    trialIndex: number;
    rawValue?: string;
    rawMin?: string;
    rawSec?: string;
    rawLeft?: string;
    rawRight?: string;
    invalid?: boolean;
    invalidReason?: string;
  }>;
  ratingLevel?: number;
  ratingCriteriaValues?: Record<string, number>;
  method?: string;
  conditionsNotes?: string;
  endedEarly?: boolean;
  atMaximum?: boolean;
  performedTime?: string;
  comment?: string;
  notTestedReason?: NotTestedReason;
  dirty?: boolean;
  saveFailed?: boolean;
  fieldErrors: Record<string, string>;
}

function buildBufferFromResult(
  test: LibraryTest,
  sessionStartTime: string,
  res?: TestResult
): RowDraftBuffer {
  const trials: RowDraftBuffer['trials'] = [];
  for (let i = 1; i <= test.attempts; i++) {
    const tr = res?.trials.find((t) => t.trialIndex === i);
    const ms = splitSecondsToMinSec(tr?.value);
    trials.push({
      trialIndex: i,
      rawValue: tr?.value !== undefined ? String(tr.value) : '',
      rawMin: ms.min,
      rawSec: ms.sec,
      rawLeft: tr?.leftValue !== undefined ? String(tr.leftValue) : '',
      rawRight: tr?.rightValue !== undefined ? String(tr.rightValue) : '',
      invalid: tr?.invalid,
      invalidReason: tr?.invalidReason,
    });
  }
  return {
    trials,
    ratingLevel: res?.ratingLevel,
    ratingCriteriaValues: res?.ratingCriteriaValues ? { ...res.ratingCriteriaValues } : undefined,
    method: res?.method ?? (test.type === 'Body measure' ? test.bodyMeasureMethod ?? '' : ''),
    conditionsNotes: res?.conditions?.notes ?? test.conditions ?? '',
    endedEarly: res?.endedEarly,
    atMaximum: res?.atMaximum,
    performedTime: res?.performedTime ?? sessionStartTime,
    comment: res?.comment ?? '',
    notTestedReason: res?.notTestedReason,
    dirty: false,
    saveFailed: false,
    fieldErrors: {},
  };
}

export function ResultEntryPage({
  sessionId,
  initialTestId,
  onBack,
  onGoToReview,
}: {
  sessionId: string;
  initialTestId?: string;
  onBack: () => void;
  onGoToReview: (sessionId: string, testId: string) => void;
}) {
  const activeRole = useAmsStore((s) => s.activeRole);
  const demoClock = useAmsStore((s) => s.demoClock);
  const sessions = useAmsStore((s) => s.sessions);
  const athletes = useAmsStore((s) => s.athletes);
  const libraryTests = useAmsStore((s) => s.libraryTests);
  const testingRounds = useAmsStore((s) => s.testingRounds);
  const testResults = useAmsStore((s) => s.testResults);
  const lateEntryRequests = useAmsStore((s) => s.lateEntryRequests);
  const librarySettings = useAmsStore((s) => s.librarySettings);
  const librarySaveStatus = useAmsStore((s) => s.librarySaveStatus);
  const saveTestResultDraft = useAmsStore((s) => s.saveTestResultDraft);
  const markAbsentAthletesNotTested = useAmsStore((s) => s.markAbsentAthletesNotTested);
  const saveSessionUploadDrafts = useAmsStore((s) => s.saveSessionUploadDrafts);
  const submitSessionResults = useAmsStore((s) => s.submitSessionResults);
  const resolveUnusualResult = useAmsStore((s) => s.resolveUnusualResult);
  const requestLateEntry = useAmsStore((s) => s.requestLateEntry);

  const session = useMemo(
    () => sessions.find((s) => s.id === sessionId),
    [sessions, sessionId]
  );

  const attachedTests = useMemo(() => {
    if (!session?.sessionTests) return [];
    return [...session.sessionTests]
      .sort((a, b) => a.order - b.order)
      .map((st) => ({
        cfg: st,
        test: libraryTests.find((t) => t.id === st.testId),
      }))
      .filter((x): x is { cfg: NonNullable<typeof x.cfg>; test: LibraryTest } => Boolean(x.test));
  }, [session, libraryTests]);

  const [activeTestId, setActiveTestId] = useState<string>(
    () => initialTestId ?? attachedTests[0]?.test.id ?? ''
  );

  useEffect(() => {
    if (
      (!activeTestId || !attachedTests.some((a) => a.test.id === activeTestId)) &&
      attachedTests[0]
    ) {
      setActiveTestId(attachedTests[0].test.id);
    }
  }, [activeTestId, attachedTests]);

  const activeTestEntry = attachedTests.find((a) => a.test.id === activeTestId) ?? attachedTests[0];
  const activeTest = activeTestEntry?.test;

  const [entryPerspective, setEntryPerspective] = useState<'by-test' | 'by-athlete'>('by-test');
  const [filterChip, setFilterChip] = useState<
    'all' | 'todo' | 'attention' | 'unusual' | 'not-tested'
  >('all');
  const [timeInputMode, setTimeInputMode] = useState<'sec' | 'minsec'>(() =>
    activeTest?.minSecEntry ? 'minsec' : 'sec'
  );
  useEffect(() => {
    setTimeInputMode(activeTest?.minSecEntry ? 'minsec' : 'sec');
  }, [activeTest?.id, activeTest?.minSecEntry]);
  const [unsavedBuffers, setUnsavedBuffers] = useState<Record<string, RowDraftBuffer>>({});
  const [detailsAthleteId, setDetailsAthleteId] = useState<string | null>(null);
  const [markAbsentConfirmOpen, setMarkAbsentConfirmOpen] = useState(false);

  // Phone one-handed state
  const [phoneAthleteId, setPhoneAthleteId] = useState<string>('');
  const [phoneAthletePickerOpen, setPhoneAthletePickerOpen] = useState(false);
  const [phoneAthleteSearch, setPhoneAthleteSearch] = useState('');
  const [phoneNotTestedOpen, setPhoneNotTestedOpen] = useState(false);
  const [phoneLastFocusedTrial, setPhoneLastFocusedTrial] = useState<number>(1);
  const [phoneLastFocusedSide, setPhoneLastFocusedSide] = useState<'L' | 'R' | 'M'>('M');

  // Late entry dialog
  const [lateEntryOpen, setLateEntryOpen] = useState(false);
  const [lateReason, setLateReason] = useState('');

  // Session file dialog
  const [fileModalOpen, setFileModalOpen] = useState(false);
  const [fileStep, setFileStep] = useState<'download' | 'upload-review' | 'done'>('download');
  const [uploadError, setUploadError] = useState('');
  const [uploadedRows, setUploadedRows] = useState<SessionUploadRowResult[]>([]);
  const [replaceConfirmed, setReplaceConfirmed] = useState<Record<string, boolean>>({});
  const [uploadSavedCount, setUploadSavedCount] = useState(0);

  const cellInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const sessionAthletes = useMemo(() => {
    if (!session) return [];
    return session.athleteIds
      .map((id) => athletes.find((a) => a.id === id))
      .filter((a): a is NonNullable<typeof a> => Boolean(a));
  }, [session, athletes]);

  const resultMapForSession = useMemo(() => {
    const map = new Map<string, TestResult>();
    if (!session) return map;
    for (const r of testResults) {
      if (
        r.sessionId === session.id &&
        r.state !== 'Void' &&
        r.state !== 'Removed' &&
        !r.supersededById
      ) {
        map.set(`${r.testId}::${r.athleteId}`, r);
      }
    }
    return map;
  }, [session, testResults]);

  const testCompletionCounts = useMemo(() => {
    const counts = new Map<string, { done: number; total: number }>();
    if (!session) return counts;
    const total = session.athleteIds.length;
    for (const { test } of attachedTests) {
      let done = 0;
      for (const aid of session.athleteIds) {
        const res = resultMapForSession.get(`${test.id}::${aid}`);
        if (isResultCompleteForSubmission(res, test)) done++;
      }
      counts.set(test.id, { done, total });
    }
    return counts;
  }, [session, attachedTests, resultMapForSession]);

  // Initialize first incomplete phone athlete when switching test
  useEffect(() => {
    if (!session || !activeTest) return;
    const firstIncomplete =
      session.athleteIds.find((aid) => {
        const res = resultMapForSession.get(`${activeTest.id}::${aid}`);
        return !isResultCompleteForSubmission(res, activeTest);
      }) ?? session.athleteIds[0];
    if (firstIncomplete) {
      setPhoneAthleteId((prev) =>
        prev && session.athleteIds.includes(prev) ? prev : firstIncomplete
      );
    }
  }, [session, activeTest, resultMapForSession]);

  const unsavedEntriesCount = useMemo(
    () => Object.values(unsavedBuffers).filter((b) => b.dirty || b.saveFailed).length,
    [unsavedBuffers]
  );

  if (!session || !activeTest) {
    return (
      <LibraryEmptyState
        variant="not-available"
        title="No tests attached to this session"
        description="Attach Ready tests to this session before recording results."
        ctaLabel="Back to Results"
        onCta={onBack}
      />
    );
  }

  const canRecord = canRecordTestResult(activeRole);
  const tooEarly = isSessionTooEarlyToRecord(session, demoClock);
  const windowOpen = isWithinRecordingWindow(
    session,
    demoClock,
    lateEntryRequests,
    activeTest.id
  );
  const windowEndDate = getSessionRecordingWindowEndDate(session);
  const editable = canRecord && windowOpen;
  const activeCount = testCompletionCounts.get(activeTest.id) ?? {
    done: 0,
    total: session.athleteIds.length,
  };
  const roundIdForActiveTest = activeTestEntry
    ? getEffectiveSessionTestRoundId(activeTestEntry.cfg, session, activeTest, testingRounds)
    : undefined;
  const linkedRound = roundIdForActiveTest
    ? testingRounds.find((r) => r.id === roundIdForActiveTest)
    : undefined;

  const getRowKey = (testId: string, athleteId: string) => `${testId}::${athleteId}`;

  const getRowBuffer = (test: LibraryTest, athleteId: string): RowDraftBuffer => {
    const key = getRowKey(test.id, athleteId);
    if (unsavedBuffers[key]) return unsavedBuffers[key];
    const res = resultMapForSession.get(key);
    return buildBufferFromResult(test, session.startTime, res);
  };

  const setRowBuffer = (
    test: LibraryTest,
    athleteId: string,
    updater: (prev: RowDraftBuffer) => RowDraftBuffer
  ) => {
    const key = getRowKey(test.id, athleteId);
    setUnsavedBuffers((prev) => {
      const base =
        prev[key] ?? buildBufferFromResult(test, session.startTime, resultMapForSession.get(key));
      return { ...prev, [key]: updater(base) };
    });
  };

  const clearRowBuffer = (testId: string, athleteId: string) => {
    const key = getRowKey(testId, athleteId);
    setUnsavedBuffers((prev) => {
      if (!prev[key]) return prev;
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
  };

  const saveBufferToStore = (
    test: LibraryTest,
    athleteId: string,
    bufOverride?: RowDraftBuffer,
    options?: { silentToast?: boolean; unusualKeepConfirmed?: boolean; submitImmediately?: boolean }
  ): boolean => {
    if (!editable) return false;
    const key = getRowKey(test.id, athleteId);
    const buf = bufOverride ?? getRowBuffer(test, athleteId);
    const existing = resultMapForSession.get(key);
    if (existing?.state === 'Published') return true;

    const fieldErrors: Record<string, string> = {};
    const parsedTrials: ResultTrial[] = [];

    if (!buf.notTestedReason) {
      for (const tr of buf.trials) {
        if (test.sides === 'Left & Right') {
          const rawL = (tr.rawLeft ?? '').trim();
          const rawR = (tr.rawRight ?? '').trim();
          const lNum = rawL === '' ? undefined : Number(rawL);
          const rNum = rawR === '' ? undefined : Number(rawR);
          if (rawL !== '') {
            const errL = validateValueAgainstTestBounds(lNum, test);
            if (errL) fieldErrors[`t${tr.trialIndex}_L`] = errL;
          }
          if (rawR !== '') {
            const errR = validateValueAgainstTestBounds(rNum, test);
            if (errR) fieldErrors[`t${tr.trialIndex}_R`] = errR;
          }
          if (lNum !== undefined || rNum !== undefined || tr.invalid) {
            parsedTrials.push({
              trialIndex: tr.trialIndex,
              leftValue: lNum,
              rightValue: rNum,
              invalid: tr.invalid,
              invalidReason: tr.invalidReason,
            });
          }
        } else if (test.type !== 'Rating') {
          let numVal: number | undefined;
          if (test.type === 'Time' && timeInputMode === 'minsec') {
            if ((tr.rawMin ?? '').trim() !== '' || (tr.rawSec ?? '').trim() !== '') {
              numVal = parseMinSecToSeconds(tr.rawMin ?? '', tr.rawSec ?? '');
              if (numVal === undefined) {
                fieldErrors[`t${tr.trialIndex}`] = 'Enter valid min & sec (sec < 60)';
              }
            }
          } else {
            const raw = (tr.rawValue ?? '').trim();
            if (raw !== '') {
              numVal = Number(raw);
            }
          }
          if (numVal !== undefined || ((tr.rawValue ?? '').trim() !== '' && test.type !== 'Time')) {
            const err = validateValueAgainstTestBounds(numVal, test);
            if (err) fieldErrors[`t${tr.trialIndex}`] = err;
          }
          if (numVal !== undefined || tr.invalid) {
            parsedTrials.push({
              trialIndex: tr.trialIndex,
              value: numVal,
              invalid: tr.invalid,
              invalidReason: tr.invalidReason,
            });
          }
        }
      }

      if (buf.performedTime && !isValidPerformedTimeInSession(buf.performedTime, session)) {
        fieldErrors.performedTime = `Must be ${session.startTime}–${session.endTime}`;
      }
    }

    if (Object.keys(fieldErrors).length > 0) {
      setUnsavedBuffers((prev) => ({
        ...prev,
        [key]: { ...buf, dirty: true, fieldErrors },
      }));
      return false;
    }

    // Check if there is anything to save
    const hasRating =
      test.type === 'Rating' &&
      (buf.ratingLevel !== undefined ||
        (buf.ratingCriteriaValues && Object.keys(buf.ratingCriteriaValues).length > 0));
    const hasContent =
      Boolean(buf.notTestedReason) ||
      parsedTrials.length > 0 ||
      hasRating ||
      Boolean(existing);
    if (!hasContent) {
      clearRowBuffer(test.id, athleteId);
      return true;
    }

    const res = saveTestResultDraft({
      sessionId: session.id,
      testId: test.id,
      athleteId,
      trials: parsedTrials,
      ratingLevel: buf.ratingLevel,
      ratingCriteriaValues: buf.ratingCriteriaValues,
      method: buf.method,
      conditions: buf.conditionsNotes ? { notes: buf.conditionsNotes } : undefined,
      endedEarly: buf.endedEarly,
      atMaximum: buf.atMaximum,
      performedTime: buf.performedTime,
      comment: buf.comment,
      notTestedReason: buf.notTestedReason,
      submitImmediately: options?.submitImmediately,
      unusualKeepConfirmed: options?.unusualKeepConfirmed,
    });

    if (!res.ok) {
      // Failed save MUST stay visibly unsaved and preserve everything typed
      setUnsavedBuffers((prev) => ({
        ...prev,
        [key]: {
          ...buf,
          dirty: true,
          saveFailed: true,
          fieldErrors: {},
        },
      }));
      if (!options?.silentToast) {
        showErrorToast(res.error ?? 'Save failed. Your typed value is kept safely in Unsaved.');
      }
      return false;
    }

    clearRowBuffer(test.id, athleteId);
    if (!options?.silentToast) {
      const athName = athletes.find((a) => a.id === athleteId)?.name ?? 'Athlete';
      const valText = res.result?.notTestedReason
        ? res.result.notTestedReason
        : res.result?.finalValue !== undefined
        ? `${res.result.finalValue} ${test.unit}`
        : 'Draft saved';
      showActionToast(`${athName}: ${valText}`);
    }
    return true;
  };

  const handleRetryAllUnsaved = () => {
    const entries = Object.entries(unsavedBuffers).filter(
      ([, b]) => b.dirty || b.saveFailed
    );
    let okCount = 0;
    let failCount = 0;
    for (const [key, buf] of entries) {
      const [tid, aid] = key.split('::');
      const t = libraryTests.find((x) => x.id === tid);
      if (!t) continue;
      if (saveBufferToStore(t, aid, buf, { silentToast: true })) okCount++;
      else failCount++;
    }
    if (okCount > 0) showActionToast(`Saved ${okCount} unsaved entry(s)`);
    if (failCount > 0) showErrorToast(`${failCount} entry(s) still need attention or retry.`);
  };

  const filteredAthletes = useMemo(() => {
    return sessionAthletes.filter((ath) => {
      const key = getRowKey(activeTest.id, ath.id);
      const res = resultMapForSession.get(key);
      const buf = unsavedBuffers[key];
      const complete = isResultCompleteForSubmission(res, activeTest);
      const hasErr = buf && Object.keys(buf.fieldErrors).length > 0;

      if (filterChip === 'todo') return !complete && !res?.notTestedReason;
      if (filterChip === 'attention') return Boolean(res?.isHeld || buf?.saveFailed || hasErr);
      if (filterChip === 'unusual') return Boolean(res?.unusualFlagged);
      if (filterChip === 'not-tested') return Boolean(res?.notTestedReason);
      return true;
    });
  }, [sessionAthletes, activeTest, resultMapForSession, unsavedBuffers, filterChip]);

  const jumpToNextIncomplete = () => {
    const idx = sessionAthletes.findIndex((ath) => {
      const res = resultMapForSession.get(getRowKey(activeTest.id, ath.id));
      return !isResultCompleteForSubmission(res, activeTest);
    });
    if (idx === -1) {
      showActionToast('All athletes have completed entries for this test');
      return;
    }
    const targetAth = sessionAthletes[idx];
    setPhoneAthleteId(targetAth.id);
    const firstKey =
      activeTest.sides === 'Left & Right'
        ? `${targetAth.id}::t1L`
        : `${targetAth.id}::t1`;
    const el = cellInputRefs.current[firstKey];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.focus();
    }
  };

  // Finish strip counts for active test
  const stripCounts = useMemo(() => {
    let ready = 0;
    let held = 0;
    let notTested = 0;
    let incomplete = 0;
    for (const ath of sessionAthletes) {
      const res = resultMapForSession.get(getRowKey(activeTest.id, ath.id));
      if (!res || !isResultCompleteForSubmission(res, activeTest)) {
        incomplete++;
      } else if (res.notTestedReason) {
        notTested++;
      } else if (res.isHeld) {
        held++;
      } else {
        ready++;
      }
    }
    return { ready, held, notTested, incomplete };
  }, [sessionAthletes, resultMapForSession, activeTest]);

  // Phone current athlete index & buffer
  const phoneIndex = Math.max(
    0,
    sessionAthletes.findIndex((a) => a.id === phoneAthleteId)
  );
  const phoneAthlete = sessionAthletes[phoneIndex] ?? sessionAthletes[0];
  const phoneBuf = phoneAthlete ? getRowBuffer(activeTest, phoneAthlete.id) : null;
  const phoneExisting = phoneAthlete
    ? resultMapForSession.get(getRowKey(activeTest.id, phoneAthlete.id))
    : undefined;

  const canUseNegativeToggle =
    activeTest.validMin === undefined || activeTest.validMin < 0;

  const toggleNegativeSignForPhone = () => {
    if (!phoneAthlete || !editable || phoneExisting?.state === 'Published') return;
    setRowBuffer(activeTest, phoneAthlete.id, (prev) => ({
      ...prev,
      dirty: true,
      trials: prev.trials.map((tr) => {
        if (tr.trialIndex !== phoneLastFocusedTrial) return tr;
        if (phoneLastFocusedSide === 'L') {
          const cur = (tr.rawLeft ?? '').trim();
          const next = cur.startsWith('-') ? cur.slice(1) : cur ? `-${cur}` : '-';
          return { ...tr, rawLeft: next };
        }
        if (phoneLastFocusedSide === 'R') {
          const cur = (tr.rawRight ?? '').trim();
          const next = cur.startsWith('-') ? cur.slice(1) : cur ? `-${cur}` : '-';
          return { ...tr, rawRight: next };
        }
        const cur = (tr.rawValue ?? '').trim();
        const next = cur.startsWith('-') ? cur.slice(1) : cur ? `-${cur}` : '-';
        return { ...tr, rawValue: next };
      }),
    }));
  };

  // File download / upload handlers
  const handleDownloadXlsx = () => {
    const blob = buildSessionExportWorkbookBlob({
      session,
      tests: attachedTests.map((x) => x.test),
      athletes,
      existingResults: testResults,
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${session.title.replace(/\s+/g, '_').toLowerCase()}_results.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
    showActionToast('Downloaded session XLSX workbook');
  };

  const handleDownloadCsv = () => {
    const csv = buildSessionExportCsv({
      session,
      test: activeTest,
      athletes,
      existingResults: testResults,
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeTest.name.replace(/\s+/g, '_').toLowerCase()}_session.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showActionToast(`Downloaded CSV for ${activeTest.name}`);
  };

  const handleSessionFileUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadError('');
    const readRes = await readSpreadsheetToSheets(file);
    if (readRes.error) {
      setUploadError(readRes.error);
      return;
    }
    const parsed = parseSessionUploadRows({
      rawRowsBySheet: readRes.sheets.map((s) => ({
        sheetName: s.sheetName,
        testId: readRes.sheets.length === 1 ? activeTest.id : undefined,
        rows: s.rows,
      })),
      session,
      tests: attachedTests.map((x) => x.test),
      athletes,
      existingResults: testResults,
      settings: librarySettings,
    });
    if (parsed.templateError) {
      setUploadError(parsed.templateError);
      return;
    }
    setUploadedRows(parsed.parsed);
    setReplaceConfirmed({});
    setFileStep('upload-review');
  };

  const handleDownloadUploadErrorCsv = () => {
    const errRows = uploadedRows.filter((r) => r.status === 'Error');
    const lines = [
      'sheet,row,athlete_id,athlete_name,message',
      ...errRows.map((r) =>
        [r.sheetName, r.rowNumber, r.athleteId, r.athleteName, `"${r.message}"`].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'session_upload_errors.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveUploadedDrafts = () => {
    const eligible = uploadedRows.filter((r) => {
      if (r.status === 'Error') return false;
      if (r.status === 'Will replace') {
        const key = `${r.testId}::${r.athleteId}::${r.rowNumber}`;
        return Boolean(replaceConfirmed[key]);
      }
      return true;
    });
    const res = saveSessionUploadDrafts(session.id, eligible);
    if (!res.ok) {
      showErrorToast(res.error ?? 'Could not save uploaded drafts.');
      return;
    }
    setUploadSavedCount(res.savedCount ?? 0);
    setFileStep('done');
    showActionToast(`Saved ${res.savedCount} draft(s) from file`);
  };

  // Focus movement in desktop grid
  const focusGridCell = (rowIdx: number, colId: string) => {
    const targetAth = filteredAthletes[rowIdx];
    if (!targetAth) return;
    const el = cellInputRefs.current[`${targetAth.id}::${colId}`];
    if (el) {
      el.focus();
      el.select();
    }
  };

  const detailsAthlete = detailsAthleteId
    ? athletes.find((a) => a.id === detailsAthleteId)
    : undefined;
  const detailsBuf = detailsAthlete ? getRowBuffer(activeTest, detailsAthlete.id) : null;

  return (
    <div className="space-y-4 w-full max-w-full overflow-x-hidden">
      {/* Top Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
        <div className="min-w-0 space-y-1">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Results</span>
          </button>
          <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 truncate">
            {session.title}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums">
              {formatDate(session.date)} · {session.startTime}–{session.endTime}
            </span>
            {linkedRound && (
              <StatusChip label={`Counts towards: ${linkedRound.name}`} tone="indigo" />
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {unsavedEntriesCount > 0 && (
            <div className="inline-flex items-center gap-2 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
              <span>Unsaved ({unsavedEntriesCount})</span>
              <button
                type="button"
                onClick={handleRetryAllUnsaved}
                className="inline-flex items-center gap-1 underline cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Retry all</span>
              </button>
            </div>
          )}
          <SaveIndicator status={librarySaveStatus} onRetry={handleRetryAllUnsaved} />
        </div>
      </div>

      {/* Notices & Recording Window */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2">
          <StatusChip label="Availability is not checked" tone="neutral" />
          {tooEarly ? (
            <StatusChip label={`Opens at session start (${session.startTime})`} tone="amber" />
          ) : windowOpen ? (
            <StatusChip
              label={`Recording window open until ${formatDate(windowEndDate)}`}
              tone="emerald"
            />
          ) : (
            <StatusChip
              label={`Recording window closed (${formatDate(windowEndDate)})`}
              tone="rose"
            />
          )}
        </div>
        {!windowOpen && !tooEarly && canRecord && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setLateReason('');
              setLateEntryOpen(true);
            }}
          >
            <Clock className="h-3.5 w-3.5" />
            <span>Request late entry</span>
          </Button>
        )}
      </div>

      {/* Test Switcher Tabs (with "14 of 24 done") */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {attachedTests.map(({ test }) => {
            const c = testCompletionCounts.get(test.id) ?? { done: 0, total: 0 };
            const isSel = test.id === activeTest.id;
            return (
              <button
                key={test.id}
                type="button"
                onClick={() => setActiveTestId(test.id)}
                className={cn(
                  'inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  isSel
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                )}
              >
                <span>{test.name}</span>
                <span className="font-mono tabular-nums text-[11px] opacity-80">
                  {c.done} of {c.total} done
                </span>
              </button>
            );
          })}
        </div>

        {/* Desktop controls: By test / By athlete + File */}
        <div className="hidden md:flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setEntryPerspective('by-test')}
              className={cn(
                'rounded-md px-2.5 py-1 font-medium cursor-pointer',
                entryPerspective === 'by-test'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 dark:text-slate-400'
              )}
            >
              By test
            </button>
            <button
              type="button"
              onClick={() => setEntryPerspective('by-athlete')}
              className={cn(
                'rounded-md px-2.5 py-1 font-medium cursor-pointer',
                entryPerspective === 'by-athlete'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 dark:text-slate-400'
              )}
            >
              By athlete
            </button>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setFileStep('download');
              setUploadError('');
              setFileModalOpen(true);
            }}
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Session file (XLSX / CSV)</span>
          </Button>
        </div>
      </div>

      {/* Active test progress + action strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mr-1">
            {activeCount.done} of {activeCount.total} done
          </span>
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'todo', label: 'To do' },
              { id: 'attention', label: 'Needs attention' },
              { id: 'unusual', label: 'Unusual' },
              { id: 'not-tested', label: 'Not tested' },
            ] as const
          ).map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setFilterChip(chip.id)}
              className={cn(
                'rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer',
                filterChip === chip.id
                  ? 'border-indigo-600 bg-indigo-50 text-indigo-800 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-200'
                  : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              )}
            >
              {chip.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeTest.type === 'Time' && (
            <button
              type="button"
              onClick={() =>
                setTimeInputMode((m) => (m === 'sec' ? 'minsec' : 'sec'))
              }
              className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
            >
              Time: {timeInputMode === 'sec' ? 'Seconds' : 'Min + Sec'}
            </button>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={jumpToNextIncomplete}
          >
            <span>Next incomplete</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
          {editable && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setMarkAbsentConfirmOpen(true)}
            >
              <Ban className="h-3.5 w-3.5" />
              <span>Mark absent athletes</span>
            </Button>
          )}
        </div>
      </div>

      {/* =================================================== */}
      {/* DESKTOP ENTRY GRID (hidden on phones < 768px)      */}
      {/* =================================================== */}
      <div className="hidden md:block space-y-3">
        {entryPerspective === 'by-athlete' ? (
          <div className="space-y-3">
            {filteredAthletes.map((ath) => (
              <div
                key={ath.id}
                className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {ath.name}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {ath.mainSport} · Attendance:{' '}
                      {session.attendance[ath.id]?.status ?? 'Not Marked'}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
                  {attachedTests.map(({ test }) => {
                    const buf = getRowBuffer(test, ath.id);
                    const res = resultMapForSession.get(getRowKey(test.id, ath.id));
                    const locked = !editable || res?.state === 'Published';
                    return (
                      <div
                        key={test.id}
                        className="rounded-lg border border-slate-200 p-3 space-y-2 text-xs dark:border-slate-800"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-medium">{test.name}</span>
                          <span className="font-mono tabular-nums text-slate-500">
                            {res?.finalValue !== undefined
                              ? `${res.finalValue} ${test.unit}`
                              : res?.notTestedReason ?? 'Empty'}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {test.type === 'Rating' ? (
                            Array.from(
                              { length: test.ratingConfig?.levels ?? 5 },
                              (_, i) => i + 1
                            ).map((lvl) => (
                              <button
                                key={lvl}
                                type="button"
                                disabled={locked}
                                onClick={() => {
                                  const nextBuf: RowDraftBuffer = {
                                    ...buf,
                                    ratingLevel: lvl,
                                    notTestedReason: undefined,
                                    dirty: true,
                                  };
                                  saveBufferToStore(test, ath.id, nextBuf);
                                }}
                                className={cn(
                                  'h-8 w-8 rounded border font-mono text-xs cursor-pointer',
                                  buf.ratingLevel === lvl
                                    ? 'border-indigo-600 bg-indigo-600 text-white'
                                    : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800'
                                )}
                              >
                                {lvl}
                              </button>
                            ))
                          ) : (
                            buf.trials.map((tr) => (
                              <input
                                key={tr.trialIndex}
                                type="text"
                                inputMode="decimal"
                                disabled={locked || Boolean(buf.notTestedReason)}
                                value={tr.rawValue ?? ''}
                                placeholder={`T${tr.trialIndex} (${test.unit})`}
                                onChange={(e) =>
                                  setRowBuffer(test, ath.id, (prev) => ({
                                    ...prev,
                                    dirty: true,
                                    trials: prev.trials.map((x) =>
                                      x.trialIndex === tr.trialIndex
                                        ? { ...x, rawValue: e.target.value }
                                        : x
                                    ),
                                  }))
                                }
                                onBlur={() => saveBufferToStore(test, ath.id)}
                                className="w-24 rounded border border-slate-200 px-2 py-1 font-mono tabular-nums text-xs dark:border-slate-700 dark:bg-slate-800"
                              />
                            ))
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                <tr>
                  <th className="px-3 py-2.5">Athlete</th>
                  <th className="px-2.5 py-2.5">Att.</th>
                  {activeTest.type === 'Rating' ? (
                    <>
                      <th className="px-2.5 py-2.5">
                        <div className="flex items-center gap-1">
                          <span>Rating level</span>
                          <Popover>
                            <PopoverTrigger asChild>
                              <button
                                type="button"
                                aria-label="View rating criteria"
                                className="text-indigo-600 cursor-pointer"
                              >
                                <BookOpen className="h-3.5 w-3.5" />
                              </button>
                            </PopoverTrigger>
                            <PopoverContent className="w-72 p-3 text-xs space-y-1.5">
                              <div className="font-semibold">Criteria</div>
                              {(activeTest.ratingConfig?.criteria ?? []).map((c) => (
                                <div key={c.id} className="text-slate-600 dark:text-slate-300">
                                  <strong>{c.name}</strong>: {c.lowestDesc} →{' '}
                                  {c.highestDesc}
                                </div>
                              ))}
                            </PopoverContent>
                          </Popover>
                        </div>
                      </th>
                      {(activeTest.ratingConfig?.criteria ?? []).map((c) => (
                        <th key={c.id} className="px-2.5 py-2.5 whitespace-nowrap">
                          {c.name}
                        </th>
                      ))}
                    </>
                  ) : (
                    Array.from({ length: activeTest.attempts }, (_, i) => i + 1).map((tIdx) =>
                      activeTest.sides === 'Left & Right' ? (
                        <th key={tIdx} className="px-2 py-2.5 whitespace-nowrap">
                          T{tIdx} (L / R)
                        </th>
                      ) : (
                        <th key={tIdx} className="px-2 py-2.5 whitespace-nowrap">
                          Trial {tIdx} ({activeTest.unit})
                        </th>
                      )
                    )
                  )}
                  <th className="px-2.5 py-2.5 text-right">Final</th>
                  <th className="px-2.5 py-2.5">Status / Check</th>
                  <th className="px-2.5 py-2.5 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredAthletes.map((ath, rowIdx) => {
                  const key = getRowKey(activeTest.id, ath.id);
                  const res = resultMapForSession.get(key);
                  const buf = getRowBuffer(activeTest, ath.id);
                  const att = session.attendance[ath.id]?.status ?? 'Not Marked';
                  const locked = !editable || res?.state === 'Published';
                  const previewComputed = buf.notTestedReason
                    ? {}
                    : computeFinalValuesFromResult(
                        buf.trials.map((t) => ({
                          trialIndex: t.trialIndex,
                          value:
                            activeTest.type === 'Time' && timeInputMode === 'minsec'
                              ? parseMinSecToSeconds(t.rawMin ?? '', t.rawSec ?? '')
                              : (t.rawValue ?? '').trim() !== ''
                              ? Number(t.rawValue)
                              : undefined,
                          leftValue:
                            (t.rawLeft ?? '').trim() !== '' ? Number(t.rawLeft) : undefined,
                          rightValue:
                            (t.rawRight ?? '').trim() !== '' ? Number(t.rawRight) : undefined,
                          invalid: t.invalid,
                        })),
                        activeTest,
                        buf.ratingCriteriaValues,
                        buf.ratingLevel
                      );
                  const shownFinal =
                    buf.notTestedReason ??
                    res?.notTestedReason ??
                    (previewComputed.finalValue !== undefined
                      ? `${previewComputed.finalValue} ${activeTest.unit}`
                      : res?.finalValue !== undefined
                      ? `${res.finalValue} ${activeTest.unit}`
                      : '—');

                  return (
                    <tr
                      key={ath.id}
                      className={cn(
                        buf.saveFailed && 'bg-rose-50/40 dark:bg-rose-950/20',
                        res?.isHeld && 'bg-amber-50/40 dark:bg-amber-950/20'
                      )}
                    >
                      <td className="px-3 py-2 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {ath.name}
                      </td>
                      <td className="px-2.5 py-2 text-[11px] text-slate-500 whitespace-nowrap">
                        {att}
                      </td>

                      {activeTest.type === 'Rating' ? (
                        <>
                          <td className="px-2.5 py-2">
                            <div className="flex items-center gap-1">
                              {Array.from(
                                { length: activeTest.ratingConfig?.levels ?? 5 },
                                (_, i) => i + 1
                              ).map((lvl) => (
                                <button
                                  key={lvl}
                                  type="button"
                                  disabled={locked || Boolean(buf.notTestedReason)}
                                  onClick={() => {
                                    const nextBuf: RowDraftBuffer = {
                                      ...buf,
                                      ratingLevel: lvl,
                                      notTestedReason: undefined,
                                      dirty: true,
                                    };
                                    saveBufferToStore(activeTest, ath.id, nextBuf);
                                  }}
                                  className={cn(
                                    'h-7 w-7 rounded border font-mono text-[11px] cursor-pointer',
                                    buf.ratingLevel === lvl
                                      ? 'border-indigo-600 bg-indigo-600 text-white'
                                      : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800'
                                  )}
                                >
                                  {lvl}
                                </button>
                              ))}
                            </div>
                          </td>
                          {(activeTest.ratingConfig?.criteria ?? []).map((c) => (
                            <td key={c.id} className="px-2.5 py-2">
                              <input
                                type="number"
                                min={1}
                                max={activeTest.ratingConfig?.levels ?? 5}
                                disabled={locked || Boolean(buf.notTestedReason)}
                                value={buf.ratingCriteriaValues?.[c.id] ?? ''}
                                onChange={(e) => {
                                  const v =
                                    e.target.value === '' ? undefined : Number(e.target.value);
                                  setRowBuffer(activeTest, ath.id, (prev) => {
                                    const nextCrit = { ...(prev.ratingCriteriaValues ?? {}) };
                                    if (v === undefined) delete nextCrit[c.id];
                                    else nextCrit[c.id] = v;
                                    return {
                                      ...prev,
                                      dirty: true,
                                      ratingCriteriaValues: nextCrit,
                                    };
                                  });
                                }}
                                onBlur={() => saveBufferToStore(activeTest, ath.id)}
                                className="w-16 rounded border border-slate-200 px-2 py-1 font-mono tabular-nums text-xs dark:border-slate-700 dark:bg-slate-800"
                              />
                            </td>
                          ))}
                        </>
                      ) : (
                        buf.trials.map((tr) => {
                          if (activeTest.sides === 'Left & Right') {
                            const errL = buf.fieldErrors[`t${tr.trialIndex}_L`];
                            const errR = buf.fieldErrors[`t${tr.trialIndex}_R`];
                            return (
                              <td key={tr.trialIndex} className="px-2 py-2 align-top">
                                <div className="flex items-center gap-1">
                                  <input
                                    ref={(el) => {
                                      cellInputRefs.current[
                                        `${ath.id}::t${tr.trialIndex}L`
                                      ] = el;
                                    }}
                                    type="text"
                                    inputMode="decimal"
                                    disabled={locked || Boolean(buf.notTestedReason)}
                                    value={tr.rawLeft ?? ''}
                                    placeholder="L"
                                    aria-label={`${ath.name} trial ${tr.trialIndex} left`}
                                    onChange={(e) =>
                                      setRowBuffer(activeTest, ath.id, (prev) => ({
                                        ...prev,
                                        dirty: true,
                                        fieldErrors: {
                                          ...prev.fieldErrors,
                                          [`t${tr.trialIndex}_L`]: '',
                                        },
                                        trials: prev.trials.map((x) =>
                                          x.trialIndex === tr.trialIndex
                                            ? { ...x, rawLeft: e.target.value }
                                            : x
                                        ),
                                      }))
                                    }
                                    onBlur={() => saveBufferToStore(activeTest, ath.id)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        saveBufferToStore(activeTest, ath.id);
                                        focusGridCell(rowIdx + 1, `t${tr.trialIndex}L`);
                                      } else if (e.key === 'ArrowDown') {
                                        e.preventDefault();
                                        focusGridCell(rowIdx + 1, `t${tr.trialIndex}L`);
                                      } else if (e.key === 'ArrowUp') {
                                        e.preventDefault();
                                        focusGridCell(rowIdx - 1, `t${tr.trialIndex}L`);
                                      } else if (e.key === 'Escape') {
                                        clearRowBuffer(activeTest.id, ath.id);
                                      }
                                    }}
                                    className={cn(
                                      'w-16 rounded border px-1.5 py-1 font-mono tabular-nums text-xs dark:bg-slate-800',
                                      errL
                                        ? 'border-rose-500'
                                        : 'border-slate-200 dark:border-slate-700'
                                    )}
                                  />
                                  <input
                                    ref={(el) => {
                                      cellInputRefs.current[
                                        `${ath.id}::t${tr.trialIndex}R`
                                      ] = el;
                                    }}
                                    type="text"
                                    inputMode="decimal"
                                    disabled={locked || Boolean(buf.notTestedReason)}
                                    value={tr.rawRight ?? ''}
                                    placeholder="R"
                                    aria-label={`${ath.name} trial ${tr.trialIndex} right`}
                                    onChange={(e) =>
                                      setRowBuffer(activeTest, ath.id, (prev) => ({
                                        ...prev,
                                        dirty: true,
                                        fieldErrors: {
                                          ...prev.fieldErrors,
                                          [`t${tr.trialIndex}_R`]: '',
                                        },
                                        trials: prev.trials.map((x) =>
                                          x.trialIndex === tr.trialIndex
                                            ? { ...x, rawRight: e.target.value }
                                            : x
                                        ),
                                      }))
                                    }
                                    onBlur={() => saveBufferToStore(activeTest, ath.id)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        saveBufferToStore(activeTest, ath.id);
                                        focusGridCell(rowIdx + 1, `t${tr.trialIndex}R`);
                                      } else if (e.key === 'ArrowDown') {
                                        e.preventDefault();
                                        focusGridCell(rowIdx + 1, `t${tr.trialIndex}R`);
                                      } else if (e.key === 'ArrowUp') {
                                        e.preventDefault();
                                        focusGridCell(rowIdx - 1, `t${tr.trialIndex}R`);
                                      } else if (e.key === 'Escape') {
                                        clearRowBuffer(activeTest.id, ath.id);
                                      }
                                    }}
                                    className={cn(
                                      'w-16 rounded border px-1.5 py-1 font-mono tabular-nums text-xs dark:bg-slate-800',
                                      errR
                                        ? 'border-rose-500'
                                        : 'border-slate-200 dark:border-slate-700'
                                    )}
                                  />
                                </div>
                                {(errL || errR) && (
                                  <div className="mt-0.5 text-[10px] text-rose-600 dark:text-rose-400">
                                    {errL || errR}
                                  </div>
                                )}
                              </td>
                            );
                          }

                          const cellErr = buf.fieldErrors[`t${tr.trialIndex}`];
                          return (
                            <td key={tr.trialIndex} className="px-2 py-2 align-top">
                              {activeTest.type === 'Time' && timeInputMode === 'minsec' ? (
                                <div className="flex items-center gap-1">
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    disabled={locked || Boolean(buf.notTestedReason)}
                                    value={tr.rawMin ?? ''}
                                    placeholder="m"
                                    onChange={(e) =>
                                      setRowBuffer(activeTest, ath.id, (prev) => ({
                                        ...prev,
                                        dirty: true,
                                        trials: prev.trials.map((x) =>
                                          x.trialIndex === tr.trialIndex
                                            ? { ...x, rawMin: e.target.value }
                                            : x
                                        ),
                                      }))
                                    }
                                    onBlur={() => saveBufferToStore(activeTest, ath.id)}
                                    className="w-12 rounded border border-slate-200 px-1.5 py-1 font-mono tabular-nums text-xs dark:border-slate-700 dark:bg-slate-800"
                                  />
                                  <span>:</span>
                                  <input
                                    type="text"
                                    inputMode="decimal"
                                    disabled={locked || Boolean(buf.notTestedReason)}
                                    value={tr.rawSec ?? ''}
                                    placeholder="s"
                                    onChange={(e) =>
                                      setRowBuffer(activeTest, ath.id, (prev) => ({
                                        ...prev,
                                        dirty: true,
                                        trials: prev.trials.map((x) =>
                                          x.trialIndex === tr.trialIndex
                                            ? { ...x, rawSec: e.target.value }
                                            : x
                                        ),
                                      }))
                                    }
                                    onBlur={() => saveBufferToStore(activeTest, ath.id)}
                                    className="w-14 rounded border border-slate-200 px-1.5 py-1 font-mono tabular-nums text-xs dark:border-slate-700 dark:bg-slate-800"
                                  />
                                </div>
                              ) : (
                                <input
                                  ref={(el) => {
                                    cellInputRefs.current[
                                      `${ath.id}::t${tr.trialIndex}`
                                    ] = el;
                                  }}
                                  type="text"
                                  inputMode="decimal"
                                  disabled={locked || Boolean(buf.notTestedReason)}
                                  value={tr.rawValue ?? ''}
                                  placeholder="—"
                                  aria-label={`${ath.name} trial ${tr.trialIndex}`}
                                  onChange={(e) =>
                                    setRowBuffer(activeTest, ath.id, (prev) => {
                                      const nextErr = { ...prev.fieldErrors };
                                      delete nextErr[`t${tr.trialIndex}`];
                                      return {
                                        ...prev,
                                        dirty: true,
                                        fieldErrors: nextErr,
                                        trials: prev.trials.map((x) =>
                                          x.trialIndex === tr.trialIndex
                                            ? { ...x, rawValue: e.target.value }
                                            : x
                                        ),
                                      };
                                    })
                                  }
                                  onBlur={() => saveBufferToStore(activeTest, ath.id)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      saveBufferToStore(activeTest, ath.id);
                                      focusGridCell(rowIdx + 1, `t${tr.trialIndex}`);
                                    } else if (e.key === 'ArrowDown') {
                                      e.preventDefault();
                                      focusGridCell(rowIdx + 1, `t${tr.trialIndex}`);
                                    } else if (e.key === 'ArrowUp') {
                                      e.preventDefault();
                                      focusGridCell(rowIdx - 1, `t${tr.trialIndex}`);
                                    } else if (e.key === 'Escape') {
                                      clearRowBuffer(activeTest.id, ath.id);
                                    }
                                  }}
                                  className={cn(
                                    'w-20 rounded border px-2 py-1 font-mono tabular-nums text-xs dark:bg-slate-800',
                                    tr.invalid && 'line-through opacity-60',
                                    cellErr
                                      ? 'border-rose-500'
                                      : 'border-slate-200 dark:border-slate-700'
                                  )}
                                />
                              )}
                              {cellErr && (
                                <div className="mt-0.5 text-[10px] text-rose-600 dark:text-rose-400 whitespace-nowrap">
                                  {cellErr}
                                </div>
                              )}
                            </td>
                          );
                        })
                      )}

                      <td className="px-2.5 py-2 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {shownFinal}
                      </td>

                      <td className="px-2.5 py-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1">
                            {buf.saveFailed ? (
                              <button
                                type="button"
                                onClick={() => saveBufferToStore(activeTest, ath.id)}
                                className="inline-flex items-center gap-1 rounded border border-rose-300 bg-rose-50 px-1.5 py-0.5 text-[11px] font-medium text-rose-800 cursor-pointer"
                              >
                                Not saved, Retry
                              </button>
                            ) : buf.dirty ? (
                              <StatusChip label="Unsaved" tone="amber" />
                            ) : res ? (
                              <StatusChip
                                label={
                                  res.notTestedReason
                                    ? `Not tested: ${res.notTestedReason}`
                                    : res.isHeld
                                    ? 'Held'
                                    : res.state
                                }
                                tone={
                                  res.state === 'Published'
                                    ? 'emerald'
                                    : res.isHeld
                                    ? 'amber'
                                    : res.notTestedReason
                                    ? 'slate'
                                    : 'indigo'
                                }
                              />
                            ) : (
                              <span className="text-[11px] text-slate-400">To do</span>
                            )}
                          </div>
                          {res?.unusualFlagged && res.isHeld && (
                            <div className="rounded border border-amber-300 bg-amber-50 p-1.5 text-[11px] text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                              <div>
                                This result is unusual for this athlete. Please check it.
                              </div>
                              <div className="mt-1 flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const out = resolveUnusualResult(res.id, 'Keep value');
                                    if (!out.ok) showErrorToast(out.error ?? 'Failed');
                                    else showActionToast('Kept unusual value');
                                  }}
                                  className="rounded bg-amber-900 px-1.5 py-0.5 text-[10px] font-medium text-white cursor-pointer"
                                >
                                  Keep value
                                </button>
                                <button
                                  type="button"
                                  onClick={() => focusGridCell(rowIdx, 't1')}
                                  className="underline text-[10px] cursor-pointer"
                                >
                                  Correct
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </td>

                      <td className="px-2.5 py-2 text-right">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setDetailsAthleteId(ath.id)}
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" />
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

      {/* =================================================== */}
      {/* 360px PHONE ONE-HANDED ENTRY FLOW (< 768px)         */}
      {/* Zero prior results, zero limits, zero horizontal scroll */}
      {/* =================================================== */}
      {phoneAthlete && phoneBuf && (
        <div className="md:hidden space-y-3 pb-24 w-full max-w-full overflow-x-hidden">
          {/* Top athlete drawer trigger */}
          <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setPhoneAthletePickerOpen(true)}
              className="flex min-w-0 flex-1 items-center justify-between gap-2 min-h-[44px] text-left cursor-pointer"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs text-slate-500">
                  <Users className="h-3.5 w-3.5 shrink-0" />
                  <span className="font-mono tabular-nums">
                    Athletes ({activeCount.done}/{activeCount.total}) · {phoneIndex + 1}/
                    {sessionAthletes.length}
                  </span>
                </div>
                <div className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {phoneAthlete.name}
                </div>
              </div>
              <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
            </button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="min-h-[44px] shrink-0"
              onClick={() => setPhoneNotTestedOpen(true)}
            >
              Not tested
            </Button>
          </div>

          {/* Current session trials ONLY (no prior results, no benchmark badges) */}
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                {activeTest.name} ({activeTest.unit})
              </div>
              {canUseNegativeToggle && activeTest.type !== 'Rating' && (
                <button
                  type="button"
                  onClick={toggleNegativeSignForPhone}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-slate-300 bg-slate-50 px-3 text-base font-semibold text-slate-900 active:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 cursor-pointer"
                  aria-label="Toggle negative sign"
                >
                  ±
                </button>
              )}
            </div>

            {phoneBuf.notTestedReason ? (
              <div className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs dark:border-amber-800 dark:bg-amber-950/40">
                <span>
                  Marked Not tested: <strong>{phoneBuf.notTestedReason}</strong>
                </span>
                {editable && phoneExisting?.state !== 'Published' && (
                  <button
                    type="button"
                    onClick={() =>
                      setRowBuffer(activeTest, phoneAthlete.id, (prev) => ({
                        ...prev,
                        notTestedReason: undefined,
                        dirty: true,
                      }))
                    }
                    className="underline font-medium min-h-[44px] px-2 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            ) : activeTest.type === 'Rating' ? (
              <div className="space-y-3">
                <div className="grid grid-cols-5 gap-2">
                  {Array.from(
                    { length: activeTest.ratingConfig?.levels ?? 5 },
                    (_, i) => i + 1
                  ).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      disabled={!editable || phoneExisting?.state === 'Published'}
                      onClick={() =>
                        setRowBuffer(activeTest, phoneAthlete.id, (prev) => ({
                          ...prev,
                          ratingLevel: lvl,
                          dirty: true,
                        }))
                      }
                      className={cn(
                        'min-h-[48px] rounded-lg border text-sm font-semibold font-mono cursor-pointer',
                        phoneBuf.ratingLevel === lvl
                          ? 'border-indigo-600 bg-indigo-600 text-white'
                          : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800'
                      )}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {phoneBuf.trials.map((tr) => {
                  const locked = !editable || phoneExisting?.state === 'Published';
                  if (activeTest.sides === 'Left & Right') {
                    const errL = phoneBuf.fieldErrors[`t${tr.trialIndex}_L`];
                    const errR = phoneBuf.fieldErrors[`t${tr.trialIndex}_R`];
                    return (
                      <div key={tr.trialIndex} className="space-y-1">
                        <div className="text-[11px] font-medium text-slate-500">
                          Trial {tr.trialIndex} (Left & Right)
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            inputMode="decimal"
                            disabled={locked}
                            value={tr.rawLeft ?? ''}
                            placeholder={`L (${activeTest.unit})`}
                            onFocus={() => {
                              setPhoneLastFocusedTrial(tr.trialIndex);
                              setPhoneLastFocusedSide('L');
                            }}
                            onChange={(e) =>
                              setRowBuffer(activeTest, phoneAthlete.id, (prev) => ({
                                ...prev,
                                dirty: true,
                                fieldErrors: {
                                  ...prev.fieldErrors,
                                  [`t${tr.trialIndex}_L`]: '',
                                },
                                trials: prev.trials.map((x) =>
                                  x.trialIndex === tr.trialIndex
                                    ? { ...x, rawLeft: e.target.value }
                                    : x
                                ),
                              }))
                            }
                            className="w-full min-h-[48px] rounded-lg border border-slate-200 px-3 font-mono tabular-nums text-base dark:border-slate-700 dark:bg-slate-800"
                          />
                          <input
                            type="text"
                            inputMode="decimal"
                            disabled={locked}
                            value={tr.rawRight ?? ''}
                            placeholder={`R (${activeTest.unit})`}
                            onFocus={() => {
                              setPhoneLastFocusedTrial(tr.trialIndex);
                              setPhoneLastFocusedSide('R');
                            }}
                            onChange={(e) =>
                              setRowBuffer(activeTest, phoneAthlete.id, (prev) => ({
                                ...prev,
                                dirty: true,
                                fieldErrors: {
                                  ...prev.fieldErrors,
                                  [`t${tr.trialIndex}_R`]: '',
                                },
                                trials: prev.trials.map((x) =>
                                  x.trialIndex === tr.trialIndex
                                    ? { ...x, rawRight: e.target.value }
                                    : x
                                ),
                              }))
                            }
                            className="w-full min-h-[48px] rounded-lg border border-slate-200 px-3 font-mono tabular-nums text-base dark:border-slate-700 dark:bg-slate-800"
                          />
                        </div>
                        {(errL || errR) && (
                          <div className="text-xs text-rose-600 dark:text-rose-400">
                            {errL || errR}
                          </div>
                        )}
                      </div>
                    );
                  }

                  const cellErr = phoneBuf.fieldErrors[`t${tr.trialIndex}`];
                  return (
                    <div key={tr.trialIndex} className="space-y-1">
                      <label className="block text-[11px] font-medium text-slate-500">
                        Trial {tr.trialIndex} ({activeTest.unit})
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        disabled={locked}
                        value={tr.rawValue ?? ''}
                        placeholder={`Enter ${activeTest.unit}`}
                        onFocus={() => {
                          setPhoneLastFocusedTrial(tr.trialIndex);
                          setPhoneLastFocusedSide('M');
                        }}
                        onChange={(e) =>
                          setRowBuffer(activeTest, phoneAthlete.id, (prev) => {
                            const nextErr = { ...prev.fieldErrors };
                            delete nextErr[`t${tr.trialIndex}`];
                            return {
                              ...prev,
                              dirty: true,
                              fieldErrors: nextErr,
                              trials: prev.trials.map((x) =>
                                x.trialIndex === tr.trialIndex
                                  ? { ...x, rawValue: e.target.value }
                                  : x
                              ),
                            };
                          })
                        }
                        className={cn(
                          'w-full min-h-[48px] rounded-lg border px-3 font-mono tabular-nums text-base dark:bg-slate-800',
                          cellErr
                            ? 'border-rose-500'
                            : 'border-slate-200 dark:border-slate-700'
                        )}
                      />
                      {cellErr && (
                        <div className="text-xs text-rose-600 dark:text-rose-400">
                          {cellErr}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Unusual check on phone — NO prior value or limit shown */}
            {phoneExisting?.unusualFlagged && phoneExisting.isHeld && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 space-y-2 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                <div className="font-medium">
                  This result is unusual for this athlete. Please check it.
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    className="min-h-[44px]"
                    onClick={() => {
                      const out = resolveUnusualResult(phoneExisting.id, 'Keep value');
                      if (!out.ok) showErrorToast(out.error ?? 'Failed');
                      else showActionToast('Value confirmed');
                    }}
                  >
                    Keep value
                  </Button>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-[44px]"
                onClick={() => setDetailsAthleteId(phoneAthlete.id)}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Details</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-[44px]"
                onClick={() => {
                  setFileStep('download');
                  setFileModalOpen(true);
                }}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>File</span>
              </Button>
            </div>
          </div>

          {/* Sticky thumb-zone action bar */}
          <div className="fixed bottom-14 left-0 right-0 z-30 border-t border-slate-200 bg-white/95 px-3 py-2 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                className="min-h-[48px] px-3"
                disabled={phoneIndex <= 0}
                onClick={() => {
                  const prevAth = sessionAthletes[phoneIndex - 1];
                  if (prevAth) setPhoneAthleteId(prevAth.id);
                }}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                className="flex-1 min-h-[48px] text-sm font-semibold"
                disabled={!editable || phoneExisting?.state === 'Published'}
                onClick={() => {
                  const ok = saveBufferToStore(activeTest, phoneAthlete.id);
                  if (ok) {
                    const nextAth =
                      sessionAthletes.find(
                        (a, idx) =>
                          idx > phoneIndex &&
                          !isResultCompleteForSubmission(
                            resultMapForSession.get(getRowKey(activeTest.id, a.id)),
                            activeTest
                          )
                      ) ?? sessionAthletes[phoneIndex + 1];
                    if (nextAth) setPhoneAthleteId(nextAth.id);
                  }
                }}
              >
                Save and next
              </Button>
              <Button
                type="button"
                variant="outline"
                className="min-h-[48px] px-3"
                disabled={phoneIndex >= sessionAthletes.length - 1}
                onClick={() => {
                  const nextAth = sessionAthletes[phoneIndex + 1];
                  if (nextAth) setPhoneAthleteId(nextAth.id);
                }}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Finish Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
          <span className="text-emerald-700 dark:text-emerald-400">
            Ready: {stripCounts.ready}
          </span>
          <span className="text-amber-700 dark:text-amber-400">
            Held: {stripCounts.held}
          </span>
          <span className="text-slate-600 dark:text-slate-400">
            Not tested: {stripCounts.notTested}
          </span>
          <span className="text-slate-500">Incomplete: {stripCounts.incomplete}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {editable && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                const res = submitSessionResults(session.id, activeTest.id);
                if (!res.ok) showErrorToast(res.error ?? 'Could not submit.');
                else showActionToast(`Submitted ${res.submittedCount} result(s)`);
              }}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Submit ready</span>
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            onClick={() => {
              if (editable) submitSessionResults(session.id, activeTest.id);
              onGoToReview(session.id, activeTest.id);
            }}
          >
            <span>Submit and review</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Row Details Sheet */}
      <DetailSheet
        open={Boolean(detailsAthlete && detailsBuf)}
        onClose={() => setDetailsAthleteId(null)}
        title={detailsAthlete ? `${detailsAthlete.name} · Details` : 'Details'}
        subtitle={`${activeTest.name} · ${session.title}`}
        footer={
          detailsAthlete && detailsBuf ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setDetailsAthleteId(null)}
              >
                Close
              </Button>
              {editable && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    const ok = saveBufferToStore(activeTest, detailsAthlete.id);
                    if (ok) setDetailsAthleteId(null);
                  }}
                >
                  Save details
                </Button>
              )}
            </>
          ) : undefined
        }
      >
        {detailsAthlete && detailsBuf && (
          <div className="space-y-4 text-xs">
            <div className="space-y-1">
              <label className="font-medium">Not tested reason</label>
              <select
                disabled={!editable}
                value={detailsBuf.notTestedReason ?? ''}
                onChange={(e) =>
                  setRowBuffer(activeTest, detailsAthlete.id, (prev) => ({
                    ...prev,
                    dirty: true,
                    notTestedReason: (e.target.value || undefined) as NotTestedReason | undefined,
                  }))
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">Tested (enter trials)</option>
                {NOT_TESTED_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            {activeTest.type !== 'Rating' && !detailsBuf.notTestedReason && (
              <div className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                <div className="font-medium">Invalid trials</div>
                {detailsBuf.trials.map((tr) => (
                  <div key={tr.trialIndex} className="flex items-center gap-2">
                    <label className="flex items-center gap-1.5 whitespace-nowrap">
                      <input
                        type="checkbox"
                        disabled={!editable}
                        checked={Boolean(tr.invalid)}
                        onChange={(e) =>
                          setRowBuffer(activeTest, detailsAthlete.id, (prev) => ({
                            ...prev,
                            dirty: true,
                            trials: prev.trials.map((x) =>
                              x.trialIndex === tr.trialIndex
                                ? { ...x, invalid: e.target.checked }
                                : x
                            ),
                          }))
                        }
                      />
                      <span>Trial {tr.trialIndex} invalid</span>
                    </label>
                    {tr.invalid && (
                      <input
                        value={tr.invalidReason ?? ''}
                        disabled={!editable}
                        placeholder="Reason (e.g. Slip / foul)"
                        onChange={(e) =>
                          setRowBuffer(activeTest, detailsAthlete.id, (prev) => ({
                            ...prev,
                            dirty: true,
                            trials: prev.trials.map((x) =>
                              x.trialIndex === tr.trialIndex
                                ? { ...x, invalidReason: e.target.value }
                                : x
                            ),
                          }))
                        }
                        className="flex-1 rounded border border-slate-200 px-2 py-1 dark:border-slate-700 dark:bg-slate-800"
                      />
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-medium">Performed time</label>
                <input
                  type="time"
                  disabled={!editable}
                  value={detailsBuf.performedTime ?? session.startTime}
                  onChange={(e) =>
                    setRowBuffer(activeTest, detailsAthlete.id, (prev) => {
                      const nextErr = { ...prev.fieldErrors };
                      delete nextErr.performedTime;
                      return {
                        ...prev,
                        dirty: true,
                        fieldErrors: nextErr,
                        performedTime: e.target.value,
                      };
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
                />
                {detailsBuf.fieldErrors.performedTime && (
                  <div className="text-rose-600">{detailsBuf.fieldErrors.performedTime}</div>
                )}
              </div>
              <div className="space-y-1">
                <label className="font-medium">Method</label>
                <input
                  disabled={!editable}
                  value={detailsBuf.method ?? ''}
                  onChange={(e) =>
                    setRowBuffer(activeTest, detailsAthlete.id, (prev) => ({
                      ...prev,
                      dirty: true,
                      method: e.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-medium">Conditions</label>
              <input
                disabled={!editable}
                value={detailsBuf.conditionsNotes ?? ''}
                onChange={(e) =>
                  setRowBuffer(activeTest, detailsAthlete.id, (prev) => ({
                    ...prev,
                    dirty: true,
                    conditionsNotes: e.target.value,
                  }))
                }
                placeholder="Surface, wind, footwear, indoor temp…"
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  disabled={!editable}
                  checked={Boolean(detailsBuf.endedEarly)}
                  onChange={(e) =>
                    setRowBuffer(activeTest, detailsAthlete.id, (prev) => ({
                      ...prev,
                      dirty: true,
                      endedEarly: e.target.checked,
                    }))
                  }
                />
                <span>Ended early</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  disabled={!editable}
                  checked={Boolean(detailsBuf.atMaximum)}
                  onChange={(e) =>
                    setRowBuffer(activeTest, detailsAthlete.id, (prev) => ({
                      ...prev,
                      dirty: true,
                      atMaximum: e.target.checked,
                    }))
                  }
                />
                <span>At maximum</span>
              </label>
            </div>

            <div className="space-y-1">
              <label className="font-medium">Comment</label>
              <textarea
                rows={2}
                disabled={!editable}
                value={detailsBuf.comment ?? ''}
                onChange={(e) =>
                  setRowBuffer(activeTest, detailsAthlete.id, (prev) => ({
                    ...prev,
                    dirty: true,
                    comment: e.target.value,
                  }))
                }
                placeholder="Don't enter medical details"
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>
        )}
      </DetailSheet>

      {/* Phone Athlete Picker Sheet */}
      <DetailSheet
        open={phoneAthletePickerOpen}
        onClose={() => setPhoneAthletePickerOpen(false)}
        title={`Athletes (${activeCount.done}/${activeCount.total})`}
      >
        <div className="space-y-3">
          <input
            value={phoneAthleteSearch}
            onChange={(e) => setPhoneAthleteSearch(e.target.value)}
            placeholder="Search athlete…"
            className="w-full min-h-[44px] rounded-lg border border-slate-200 px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {sessionAthletes
              .filter(
                (a) =>
                  !phoneAthleteSearch.trim() ||
                  a.name.toLowerCase().includes(phoneAthleteSearch.trim().toLowerCase())
              )
              .map((a) => {
                const res = resultMapForSession.get(getRowKey(activeTest.id, a.id));
                const done = isResultCompleteForSubmission(res, activeTest);
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => {
                      setPhoneAthleteId(a.id);
                      setPhoneAthletePickerOpen(false);
                    }}
                    className="flex w-full min-h-[44px] items-center justify-between py-2 text-left text-xs cursor-pointer"
                  >
                    <span className="font-medium">{a.name}</span>
                    <StatusChip
                      label={
                        res?.notTestedReason
                          ? res.notTestedReason
                          : done
                          ? `${res?.finalValue ?? ''} ${activeTest.unit}`
                          : 'To do'
                      }
                      tone={done ? 'emerald' : 'neutral'}
                    />
                  </button>
                );
              })}
          </div>
        </div>
      </DetailSheet>

      {/* Phone Not Tested Bottom Sheet */}
      <DetailSheet
        open={phoneNotTestedOpen}
        onClose={() => setPhoneNotTestedOpen(false)}
        title="Not tested reason"
        subtitle={phoneAthlete?.name}
      >
        <div className="space-y-2">
          {NOT_TESTED_REASONS.map((reason) => (
            <button
              key={reason}
              type="button"
              disabled={!editable || phoneExisting?.state === 'Published'}
              onClick={() => {
                if (!phoneAthlete) return;
                const nextBuf: RowDraftBuffer = {
                  ...(phoneBuf ?? buildBufferFromResult(activeTest, session.startTime)),
                  notTestedReason: reason,
                  dirty: true,
                };
                const ok = saveBufferToStore(activeTest, phoneAthlete.id, nextBuf);
                if (ok) {
                  setPhoneNotTestedOpen(false);
                  const nextAth = sessionAthletes[phoneIndex + 1];
                  if (nextAth) setPhoneAthleteId(nextAth.id);
                }
              }}
              className="w-full min-h-[48px] rounded-lg border border-slate-200 px-3 text-left text-sm font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800 cursor-pointer"
            >
              {reason}
            </button>
          ))}
        </div>
      </DetailSheet>

      {/* Mark absent athletes confirm */}
      <ConfirmDialog
        open={markAbsentConfirmOpen}
        onOpenChange={setMarkAbsentConfirmOpen}
        title="Mark absent athletes as Not tested?"
        description="Athletes marked Absent, Leave, Approved Leave, or Unfit in session attendance who do not yet have a result will be marked Not tested."
        confirmLabel="Mark absent athletes"
        onConfirm={() => {
          const res = markAbsentAthletesNotTested(session.id, activeTest.id);
          if (!res.ok) showErrorToast(res.error ?? 'Failed.');
          else showActionToast(`Marked ${res.count ?? 0} athlete(s) as Not tested`);
        }}
      />

      {/* Late entry request modal */}
      <Dialog open={lateEntryOpen} onOpenChange={setLateEntryOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Request late entry</DialogTitle>
            <DialogDescription>
              The 7-day recording window ended on {formatDate(windowEndDate)}. Ask an Admin to
              reopen entry for {activeTest.name}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <div className="space-y-1">
              <label className="font-medium">Reason *</label>
              <textarea
                rows={3}
                value={lateReason}
                onChange={(e) => setLateReason(e.target.value)}
                placeholder="Explain why results are being entered after the 7-day window"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setLateEntryOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  const res = requestLateEntry(session.id, activeTest.id, lateReason);
                  if (!res.ok) {
                    showErrorToast(res.error ?? 'Could not submit request.');
                    return;
                  }
                  setLateEntryOpen(false);
                  showActionToast('Late entry request sent to Admin');
                }}
              >
                Request late entry
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Session file download & upload modal */}
      <Dialog open={fileModalOpen} onOpenChange={setFileModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Session file (XLSX / CSV)</DialogTitle>
            <DialogDescription>
              Download a template for this session or upload completed trials. Uploads always save
              as Drafts and never replace Published results.
            </DialogDescription>
          </DialogHeader>

          {fileStep === 'download' && (
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" onClick={handleDownloadXlsx}>
                  <Download className="h-3.5 w-3.5" />
                  <span>Download XLSX (all tests)</span>
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={handleDownloadCsv}>
                  <Download className="h-3.5 w-3.5" />
                  <span>Download CSV ({activeTest.name})</span>
                </Button>
              </div>

              {uploadError && (
                <div className="flex items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-100">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{uploadError}</span>
                </div>
              )}

              {editable ? (
                <label className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/40 cursor-pointer">
                  <Upload className="h-6 w-6 text-slate-400 mb-2" />
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    Upload filled XLSX or CSV
                  </span>
                  <span className="mt-1 text-[11px] text-slate-500">
                    Max 5 MB · Max 5,000 rows
                  </span>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={(e) => {
                      void handleSessionFileUpload(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
              ) : (
                <div className="rounded-lg border border-slate-200 p-3 text-slate-500">
                  Upload is disabled because the recording window is closed or your role is view-only.
                </div>
              )}
            </div>
          )}

          {fileStep === 'upload-review' && (
            <div className="space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  <StatusChip
                    label={`Ready: ${uploadedRows.filter((r) => r.status === 'Ready').length}`}
                    tone="emerald"
                  />
                  <StatusChip
                    label={`Needs attention: ${
                      uploadedRows.filter((r) => r.status === 'Needs attention').length
                    }`}
                    tone="amber"
                  />
                  <StatusChip
                    label={`Will replace: ${
                      uploadedRows.filter((r) => r.status === 'Will replace').length
                    }`}
                    tone="indigo"
                  />
                  <StatusChip
                    label={`Error: ${uploadedRows.filter((r) => r.status === 'Error').length}`}
                    tone="rose"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  {uploadedRows.some((r) => r.status === 'Error') && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleDownloadUploadErrorCsv}
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download error CSV</span>
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setFileStep('download')}
                  >
                    Upload corrected file
                  </Button>
                </div>
              </div>

              <div className="max-h-64 overflow-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-50 dark:bg-slate-800">
                    <tr>
                      <th className="px-2 py-2">Row</th>
                      <th className="px-2 py-2">Athlete</th>
                      <th className="px-2 py-2">Test</th>
                      <th className="px-2 py-2">Final</th>
                      <th className="px-2 py-2">Status</th>
                      <th className="px-2 py-2">Replace?</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {uploadedRows.map((row) => {
                      const rKey = `${row.testId}::${row.athleteId}::${row.rowNumber}`;
                      return (
                        <tr key={rKey}>
                          <td className="px-2 py-1.5 font-mono">{row.rowNumber}</td>
                          <td className="px-2 py-1.5">{row.athleteName}</td>
                          <td className="px-2 py-1.5">{row.testName}</td>
                          <td className="px-2 py-1.5 font-mono tabular-nums">
                            {row.notTestedReason ?? row.finalValue ?? '—'}
                          </td>
                          <td className="px-2 py-1.5">
                            <StatusChip
                              label={row.status}
                              tone={
                                row.status === 'Ready'
                                  ? 'emerald'
                                  : row.status === 'Needs attention'
                                  ? 'amber'
                                  : row.status === 'Will replace'
                                  ? 'indigo'
                                  : 'rose'
                              }
                            />
                            <div className="text-[10px] text-slate-500 mt-0.5">
                              {row.message}
                            </div>
                          </td>
                          <td className="px-2 py-1.5">
                            {row.status === 'Will replace' ? (
                              <input
                                type="checkbox"
                                checked={Boolean(replaceConfirmed[rKey])}
                                onChange={(e) =>
                                  setReplaceConfirmed((prev) => ({
                                    ...prev,
                                    [rKey]: e.target.checked,
                                  }))
                                }
                              />
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setFileModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="button" size="sm" onClick={handleSaveUploadedDrafts}>
                  Save drafts
                </Button>
              </div>
            </div>
          )}

          {fileStep === 'done' && (
            <div className="space-y-3 text-xs">
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
                <CheckCircle2 className="h-4 w-4" />
                <span>Saved {uploadSavedCount} result(s) as Drafts.</span>
              </div>
              <div className="flex justify-end">
                <Button type="button" size="sm" onClick={() => setFileModalOpen(false)}>
                  Done
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
