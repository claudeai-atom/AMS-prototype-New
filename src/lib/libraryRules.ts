import * as XLSX from 'xlsx';
import type {
  Athlete,
  BenchmarkBand,
  BenchmarkForm,
  BenchmarkRow,
  LateEntryRequest,
  LibraryAgeGroup,
  LibraryBattery,
  LibraryBenchmark,
  LibraryCountingRule,
  LibrarySettings,
  LibraryTest,
  LibraryTestDirection,
  LibraryTestDomain,
  LibraryTestType,
  NotTestedReason,
  ResultTrial,
  Role,
  Roster,
  RosterSport,
  SessionTestConfig,
  TestingRound,
  TestResult,
  TrainingSession,
} from '../types/ams';
import { NOT_TESTED_REASONS, ROSTER_SPORTS } from '../types/ams';
import { isRehabSession, isSessionPrivate } from './privacy';
import { addDays, parseClock, timeToMinutes } from './utils';

// ==========================================
// Permission helpers (Stages 1 - 3)
// ==========================================

export function canViewLibrary(role: Role): boolean {
  return role !== 'Athlete';
}

export function canCreateLibraryAssets(role: Role): boolean {
  return (
    role === 'Admin' ||
    role === 'Coach' ||
    role === 'S&C Coach' ||
    role === 'Performance Analyst' ||
    role === 'Biomechanist' ||
    role === 'Nutritionist' ||
    role === 'Medic' ||
    role === 'Physiotherapist' ||
    role === 'Psychologist'
  );
}

export function canApproveBenchmarks(role: Role): boolean {
  return role === 'Admin';
}

export function canManageLibrarySettings(role: Role): boolean {
  return role === 'Admin';
}

// Stage 2 & 3 permission helpers (defined early so access rules are consistent)
export function canManageRounds(role: Role): boolean {
  return role !== 'Athlete';
}

export function canRecordTestResult(role: Role): boolean {
  return role !== 'Athlete' && role !== 'Team Manager';
}

export function canPublishRound(role: Role): boolean {
  return (
    role === 'Admin' ||
    role === 'Coach' ||
    role === 'S&C Coach' ||
    role === 'Performance Analyst' ||
    role === 'Biomechanist' ||
    role === 'Nutritionist'
  );
}

export function canImportLibrary(role: Role): boolean {
  return role === 'Admin';
}

export function canExportLibraryCsv(role: Role): boolean {
  return role !== 'Athlete';
}

export function canViewFullDob(
  role: Role,
  viewerAthleteId?: string,
  targetAthleteId?: string
): boolean {
  if (role === 'Admin') return true;
  if (role === 'Athlete' && viewerAthleteId && targetAthleteId && viewerAthleteId === targetAthleteId) {
    return true;
  }
  return false;
}

export function canEditTest(test: LibraryTest, userId: string, role: Role): boolean {
  if (role === 'Athlete') return false;
  if (test.origin === 'Built-in' || test.isTemplate) return false;
  if (role === 'Admin') return true;
  return test.createdById === userId || test.collaboratorIds.includes(userId);
}

export function canValidateTest(test: LibraryTest, userId: string, role: Role): boolean {
  if (role === 'Athlete') return false;
  if (test.origin === 'Built-in' || test.isTemplate) return false;
  if (!test.enabled) return false;
  if (role === 'Admin') return true;
  if (test.validatorId) {
    return test.validatorId === userId || test.createdById === userId;
  }
  return canCreateLibraryAssets(role);
}

export function isTestUsableInRoundOrBattery(test: LibraryTest): boolean {
  return !test.isTemplate && test.enabled && test.state === 'Ready';
}

// ==========================================
// Test type starting defaults
// ==========================================

export interface TestTypeDefaults {
  unit: string;
  direction: LibraryTestDirection;
  decimals: 0 | 1 | 2 | 3;
  attempts: number;
  countingRule: LibraryCountingRule;
  domain: LibraryTestDomain;
}

export const TEST_TYPE_DEFAULTS: Record<LibraryTestType, TestTypeDefaults> = {
  Time: {
    unit: 's',
    direction: 'Lower is better',
    decimals: 2,
    attempts: 2,
    countingRule: 'Best',
    domain: 'Speed & Agility',
  },
  'Distance or height': {
    unit: 'cm',
    direction: 'Higher is better',
    decimals: 1,
    attempts: 3,
    countingRule: 'Best',
    domain: 'Strength & Power',
  },
  Count: {
    unit: 'reps',
    direction: 'Higher is better',
    decimals: 0,
    attempts: 1,
    countingRule: 'Best',
    domain: 'Endurance',
  },
  Load: {
    unit: 'kg',
    direction: 'Higher is better',
    decimals: 1,
    attempts: 3,
    countingRule: 'Best',
    domain: 'Strength & Power',
  },
  Score: {
    unit: 'pts',
    direction: 'Higher is better',
    decimals: 1,
    attempts: 1,
    countingRule: 'Last',
    domain: 'Sport-specific skill',
  },
  Rating: {
    unit: 'scale',
    direction: 'Higher is better',
    decimals: 0,
    attempts: 1,
    countingRule: 'Last',
    domain: 'Sport-specific skill',
  },
  'Body measure': {
    unit: 'mm',
    direction: 'No direction',
    decimals: 1,
    attempts: 2,
    countingRule: 'Average',
    domain: 'Body composition',
  },
};

// ==========================================
// "What's this?" plain-language definitions
// ==========================================

export const WHATS_THIS_GLOSSARY: Record<
  | 'typical-error'
  | 'unusual-limit'
  | 'comparable'
  | 'main-vs-reference'
  | 'baseline'
  | 'testing-round',
  { title: string; body: string }
> = {
  'typical-error': {
    title: 'Typical error',
    body: 'The expected day-to-day measurement noise of a test with the same equipment and protocol. Stored in Stage 1 ("stored, not used yet") for future change interpretation.',
  },
  'unusual-limit': {
    title: 'Unusual-result limit',
    body: 'Low and high sanity bounds set by an Admin to flag typo or impossible scores before they affect averages or overall battery rankings.',
  },
  comparable: {
    title: 'Comparable',
    body: 'Whether results from a new test version can be compared directly on the same trend line as the previous version. Changing units, direction, or protocol usually makes versions non-comparable.',
  },
  'main-vs-reference': {
    title: 'Main vs reference benchmark',
    body: 'One approved benchmark per test measure can be marked Main as the default standard for comparisons. Other approved benchmarks stay as references.',
  },
  baseline: {
    title: 'Baseline',
    body: 'An athlete’s initial or reference measurement used as the starting anchor for tracking future progress.',
  },
  'testing-round': {
    title: 'Testing round',
    body: 'A scheduled group or individual testing event where staff record results against Ready tests or batteries (coming in Stage 2).',
  },
};

// ==========================================
// Validation helpers
// ==========================================

export interface FieldValidationError {
  field: string;
  label: string;
  message: string;
  rowIndex?: number;
}

export function validateTestDraft(
  draft: Partial<LibraryTest>,
  existingTests: LibraryTest[],
  editingId?: string
): FieldValidationError[] {
  const errors: FieldValidationError[] = [];
  const name = (draft.name ?? '').trim();

  if (name.length < 2 || name.length > 100) {
    errors.push({
      field: 'test-name',
      label: 'Test name',
      message: 'Test name must be between 2 and 100 characters.',
    });
  } else {
    const duplicate = existingTests.find(
      (t) => t.id !== editingId && t.name.trim().toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      errors.push({
        field: 'test-name',
        label: 'Test name',
        message: `A test named "${duplicate.name}" already exists.`,
      });
    }
  }

  if (!draft.type) {
    errors.push({ field: 'test-type', label: 'Test type', message: 'Select a test type.' });
  }

  if (!(draft.quality ?? '').trim()) {
    errors.push({
      field: 'test-quality',
      label: 'Quality measured',
      message: 'Enter the physical or performance quality being measured.',
    });
  }

  if (draft.type !== 'Rating' && !(draft.unit ?? '').trim()) {
    errors.push({
      field: 'test-unit',
      label: 'Unit',
      message: 'Unit is required for numeric tests.',
    });
  }

  const attempts = Number(draft.attempts ?? 0);
  if (!Number.isInteger(attempts) || attempts < 1 || attempts > 20) {
    errors.push({
      field: 'test-attempts',
      label: 'Attempts',
      message: 'Attempts must be a whole number from 1 to 20.',
    });
  }

  const decimals = Number(draft.decimals ?? 0);
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 3) {
    errors.push({
      field: 'test-decimals',
      label: 'Decimal places',
      message: 'Decimals must be 0, 1, 2, or 3.',
    });
  }

  if (
    draft.validMin !== undefined &&
    draft.validMax !== undefined &&
    draft.validMin !== null &&
    draft.validMax !== null &&
    Number(draft.validMin) >= Number(draft.validMax)
  ) {
    errors.push({
      field: 'test-valid-min',
      label: 'Valid range',
      message: 'Minimum valid value must be strictly less than maximum valid value.',
    });
  }

  if (
    draft.ageMin !== undefined &&
    draft.ageMax !== undefined &&
    Number(draft.ageMin) > Number(draft.ageMax)
  ) {
    errors.push({
      field: 'test-age-min',
      label: 'Age range',
      message: 'Minimum age must be less than or equal to maximum age.',
    });
  }

  if (draft.domain === 'Body composition' && !draft.bodyMeasureMethod) {
    errors.push({
      field: 'test-body-method',
      label: 'Body composition method',
      message: 'Body composition tests require a measurement method.',
    });
  }

  if (draft.type === 'Rating') {
    const levels = Number(draft.ratingConfig?.levels ?? 0);
    if (!Number.isInteger(levels) || levels < 3 || levels > 10) {
      errors.push({
        field: 'test-rating-levels',
        label: 'Rating scale levels',
        message: 'Rating scale levels must be a whole number from 3 to 10.',
      });
    }
    const criteria = draft.ratingConfig?.criteria ?? [];
    if (criteria.length < 1 || criteria.length > 20) {
      errors.push({
        field: 'test-rating-criteria',
        label: 'Rating criteria',
        message: 'Add between 1 and 20 rating criteria.',
      });
    } else {
      criteria.forEach((c, idx) => {
        if (!c.name.trim() || !c.lowestDesc.trim() || !c.middleDesc.trim() || !c.highestDesc.trim()) {
          errors.push({
            field: `test-rating-criterion-${idx}`,
            label: `Criterion ${idx + 1}`,
            message: `Criterion ${idx + 1} requires a name and lowest, middle, and highest level descriptions.`,
          });
        }
      });
    }
  }

  for (let i = 0; i < (draft.extraMeasures ?? []).length; i++) {
    const em = draft.extraMeasures![i];
    if (!em.name.trim() || !em.unit.trim()) {
      errors.push({
        field: `extra-measure-${i}`,
        label: `Extra measure ${i + 1}`,
        message: `Extra measure ${i + 1} needs both a name and a unit.`,
      });
    }
    if (em.validMin !== undefined && em.validMax !== undefined && em.validMin >= em.validMax) {
      errors.push({
        field: `extra-measure-${i}`,
        label: `Extra measure ${i + 1}`,
        message: `Extra measure "${em.name || i + 1}" minimum must be less than maximum.`,
      });
    }
  }

  return errors;
}

export function validateBatteryDraft(
  draft: Partial<LibraryBattery>,
  allTests: LibraryTest[],
  existingBatteries: LibraryBattery[],
  settings: LibrarySettings,
  editingId?: string
): FieldValidationError[] {
  const errors: FieldValidationError[] = [];
  const name = (draft.name ?? '').trim();
  if (name.length < 2 || name.length > 100) {
    errors.push({
      field: 'battery-name',
      label: 'Battery name',
      message: 'Battery name must be between 2 and 100 characters.',
    });
  } else {
    const dup = existingBatteries.find(
      (b) => b.id !== editingId && b.name.trim().toLowerCase() === name.toLowerCase()
    );
    if (dup) {
      errors.push({
        field: 'battery-name',
        label: 'Battery name',
        message: `A battery named "${dup.name}" already exists.`,
      });
    }
  }

  const items = draft.tests ?? [];
  if (items.length === 0) {
    errors.push({
      field: 'battery-tests',
      label: 'Tests',
      message: 'Add at least one Ready test to the battery.',
    });
  }

  const seen = new Set<string>();
  items.forEach((item) => {
    if (seen.has(item.testId)) {
      errors.push({
        field: 'battery-tests',
        label: 'Duplicate test',
        message: 'Each test can appear only once in a battery.',
      });
    }
    seen.add(item.testId);
    const t = allTests.find((x) => x.id === item.testId);
    if (!t || !isTestUsableInRoundOrBattery(t)) {
      errors.push({
        field: 'battery-tests',
        label: 'Test readiness',
        message: `${t?.name ?? item.testId} is not Ready and cannot be included in a battery.`,
      });
    }
  });

  // Variant gender + age non-overlap
  const variants = draft.variants ?? [];
  for (let i = 0; i < variants.length; i++) {
    const v = variants[i];
    if (v.ageMin > v.ageMax) {
      errors.push({
        field: `battery-variant-${i}`,
        label: `Variant ${i + 1}`,
        message: `Variant "${v.label || i + 1}" has minimum age greater than maximum age.`,
      });
    }
    for (let j = i + 1; j < variants.length; j++) {
      const other = variants[j];
      const genderOverlap =
        v.gender === 'Any' || other.gender === 'Any' || v.gender === other.gender;
      const ageOverlap = v.ageMin <= other.ageMax && other.ageMin <= v.ageMax;
      if (genderOverlap && ageOverlap) {
        errors.push({
          field: `battery-variant-${j}`,
          label: `Variant overlap`,
          message: `Variant "${v.label}" (${v.gender}, ${v.ageMin}–${v.ageMax}) overlaps or shares an age edge with "${other.label}" (${other.gender}, ${other.ageMin}–${other.ageMax}).`,
        });
      }
    }
  }

  // Overall ranking validation
  if (draft.overallRanking?.enabled) {
    const weights = draft.overallRanking.weights ?? {};
    const includedTests = items
      .map((i) => allTests.find((t) => t.id === i.testId))
      .filter((t): t is LibraryTest => Boolean(t));

    if (includedTests.length < 2) {
      errors.push({
        field: 'battery-ranking',
        label: 'Overall ranking',
        message: 'Overall ranking requires at least 2 tests in the battery.',
      });
    }

    let totalWeight = 0;
    for (const t of includedTests) {
      const w = Number(weights[t.id] ?? 0);
      totalWeight += w;
      if (t.type === 'Rating' || t.type === 'Body measure') {
        errors.push({
          field: 'battery-ranking',
          label: 'Overall ranking test type',
          message: `"${t.name}" (${t.type}) cannot be included in overall ranking.`,
        });
      }
      if (!settings.unusualLimits[t.id]) {
        errors.push({
          field: 'battery-ranking',
          label: 'Unusual-result limit required',
          message: `"${t.name}" needs an Admin unusual-result limit before it can be included in overall ranking.`,
        });
      }
    }

    if (Math.abs(totalWeight - 100) > 0.01) {
      errors.push({
        field: 'battery-ranking',
        label: 'Ranking weights',
        message: `Overall ranking weights must total 100% (currently ${totalWeight}%).`,
      });
    }
  }

  return errors;
}

export function validateBenchmarkDraft(
  draft: Partial<LibraryBenchmark>,
  existingBenchmarks: LibraryBenchmark[],
  todayDate: string,
  editingId?: string
): { errors: FieldValidationError[]; warnings: string[] } {
  const errors: FieldValidationError[] = [];
  const warnings: string[] = [];

  if (!(draft.source ?? '').trim()) {
    errors.push({
      field: 'benchmark-source',
      label: 'Source',
      message: 'Benchmark source is required before continuing or submitting.',
    });
  }

  const name = (draft.name ?? '').trim();
  if (name.length < 2 || name.length > 100) {
    errors.push({
      field: 'benchmark-name',
      label: 'Benchmark name',
      message: 'Benchmark name must be between 2 and 100 characters.',
    });
  } else {
    const dup = existingBenchmarks.find(
      (b) => b.id !== editingId && b.name.trim().toLowerCase() === name.toLowerCase()
    );
    if (dup) {
      errors.push({
        field: 'benchmark-name',
        label: 'Benchmark name',
        message: `A benchmark named "${dup.name}" already exists.`,
      });
    }
  }

  if (!draft.testId) {
    errors.push({
      field: 'benchmark-test',
      label: 'Test',
      message: 'Select a test for this benchmark.',
    });
  }

  const rows = draft.rows ?? [];
  if (rows.length === 0) {
    errors.push({
      field: 'benchmark-rows',
      label: 'Benchmark rows',
      message: 'Add at least one benchmark row.',
    });
  }

  rows.forEach((row, idx) => {
    const rowNum = idx + 1;
    if (!Number.isFinite(row.ageMin) || !Number.isFinite(row.ageMax) || row.ageMin > row.ageMax) {
      errors.push({
        field: `benchmark-row-${idx}`,
        label: `Row ${rowNum}`,
        rowIndex: idx,
        message: `Row ${rowNum}: minimum age (${row.ageMin}) must be less than or equal to maximum age (${row.ageMax}).`,
      });
    }

    if (draft.form === 'Cut-off') {
      if (row.cutoffValue === undefined || !Number.isFinite(row.cutoffValue)) {
        errors.push({
          field: `benchmark-row-${idx}`,
          label: `Row ${rowNum}`,
          rowIndex: idx,
          message: `Row ${rowNum}: enter a numeric cut-off value.`,
        });
      }
    } else if (draft.form === 'Target range') {
      if (
        row.targetMin === undefined ||
        row.targetMax === undefined ||
        !Number.isFinite(row.targetMin) ||
        !Number.isFinite(row.targetMax) ||
        row.targetMin >= row.targetMax
      ) {
        errors.push({
          field: `benchmark-row-${idx}`,
          label: `Row ${rowNum}`,
          rowIndex: idx,
          message: `Row ${rowNum}: target minimum must be less than target maximum.`,
        });
      }
    } else if (draft.form === 'Bands') {
      const bands = row.bands ?? [];
      if (bands.length < 2) {
        errors.push({
          field: `benchmark-row-${idx}`,
          label: `Row ${rowNum}`,
          rowIndex: idx,
          message: `Row ${rowNum}: define at least 2 bands.`,
        });
      } else {
        bands.forEach((b, bIdx) => {
          if (!b.label.trim()) {
            errors.push({
              field: `benchmark-row-${idx}`,
              label: `Row ${rowNum}`,
              rowIndex: idx,
              message: `Row ${rowNum}: band ${bIdx + 1} needs a label.`,
            });
          }
          if (b.min !== undefined && b.max !== undefined && b.min > b.max) {
            errors.push({
              field: `benchmark-row-${idx}`,
              label: `Row ${rowNum}`,
              rowIndex: idx,
              message: `Row ${rowNum}: band "${b.label || bIdx + 1}" minimum (${b.min}) exceeds maximum (${b.max}).`,
            });
          }
        });
        // Check adjacent bands for value gaps or overlaps when finite min/max are given
        for (let bIdx = 0; bIdx < bands.length - 1; bIdx++) {
          const cur = bands[bIdx];
          const nxt = bands[bIdx + 1];
          if (cur.max !== undefined && nxt.min !== undefined) {
            if (cur.max > nxt.min) {
              errors.push({
                field: `benchmark-row-${idx}`,
                label: `Row ${rowNum}`,
                rowIndex: idx,
                message: `Row ${rowNum}: band "${cur.label}" max (${cur.max}) overlaps band "${nxt.label}" min (${nxt.min}).`,
              });
            } else if (Number((nxt.min - cur.max).toFixed(3)) > 0.1) {
              errors.push({
                field: `benchmark-row-${idx}`,
                label: `Row ${rowNum}`,
                rowIndex: idx,
                message: `Row ${rowNum}: gap between band "${cur.label}" max (${cur.max}) and "${nxt.label}" min (${nxt.min}).`,
              });
            }
          }
        }
      }
    }
  });

  // Cross-row age gap, overlap, and shared-edge detection within same (sport, event, gender, weightClass, level)
  const bucketMap = new Map<string, Array<{ row: BenchmarkRow; idx: number }>>();
  rows.forEach((row, idx) => {
    const key = [
      row.sport,
      (row.event ?? '').trim().toLowerCase(),
      row.gender,
      (row.weightClass ?? '').trim().toLowerCase(),
      (row.level ?? '').trim().toLowerCase(),
    ].join('|');
    const arr = bucketMap.get(key) ?? [];
    arr.push({ row, idx });
    bucketMap.set(key, arr);
  });

  bucketMap.forEach((group) => {
    if (group.length < 2) return;
    const sorted = [...group].sort((a, b) => a.row.ageMin - b.row.ageMin || a.row.ageMax - b.row.ageMax);
    for (let i = 0; i < sorted.length - 1; i++) {
      const a = sorted[i];
      const b = sorted[i + 1];
      if (b.row.ageMin === a.row.ageMax) {
        errors.push({
          field: `benchmark-row-${b.idx}`,
          label: `Row ${b.idx + 1}`,
          rowIndex: b.idx,
          message: `Row ${b.idx + 1} (${b.row.gender}, ${b.row.ageMin}–${b.row.ageMax}) shares edge age ${a.row.ageMax} with Row ${a.idx + 1} (${a.row.ageMin}–${a.row.ageMax}).`,
        });
      } else if (b.row.ageMin < a.row.ageMax) {
        errors.push({
          field: `benchmark-row-${b.idx}`,
          label: `Row ${b.idx + 1}`,
          rowIndex: b.idx,
          message: `Row ${b.idx + 1} (${b.row.gender}, ${b.row.ageMin}–${b.row.ageMax}) overlaps Row ${a.idx + 1} (${a.row.ageMin}–${a.row.ageMax}).`,
        });
      } else if (b.row.ageMin > a.row.ageMax + 1) {
        errors.push({
          field: `benchmark-row-${b.idx}`,
          label: `Row ${b.idx + 1}`,
          rowIndex: b.idx,
          message: `Row ${b.idx + 1} leaves an age gap after Row ${a.idx + 1} (ages ${a.row.ageMax + 1}–${b.row.ageMin - 1} uncovered).`,
        });
      }
    }
  });

  if (draft.effectiveFrom && draft.effectiveFrom < todayDate) {
    warnings.push(
      `Start date (${draft.effectiveFrom}) is in the past relative to ${todayDate}. Historical comparisons will apply from that date.`
    );
  }

  return { errors, warnings };
}

export function validateAgeGroups(groups: LibraryAgeGroup[]): FieldValidationError[] {
  const errors: FieldValidationError[] = [];
  const names = new Set<string>();
  const sorted = [...groups].sort((a, b) => a.ageMin - b.ageMin);

  groups.forEach((g, idx) => {
    const n = g.name.trim().toLowerCase();
    if (!n) {
      errors.push({
        field: `age-group-${idx}`,
        label: `Age group ${idx + 1}`,
        message: `Age group ${idx + 1} requires a name.`,
      });
    } else if (names.has(n)) {
      errors.push({
        field: `age-group-${idx}`,
        label: g.name,
        message: `Duplicate age group name "${g.name}".`,
      });
    }
    names.add(n);
    if (g.ageMin > g.ageMax) {
      errors.push({
        field: `age-group-${idx}`,
        label: g.name || `Group ${idx + 1}`,
        message: `"${g.name}" minimum age (${g.ageMin}) cannot exceed maximum age (${g.ageMax}).`,
      });
    }
  });

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (b.ageMin <= a.ageMax) {
      errors.push({
        field: `age-group-overlap-${i}`,
        label: `${a.name} / ${b.name}`,
        message: `Age groups "${a.name}" (${a.ageMin}–${a.ageMax}) and "${b.name}" (${b.ageMin}–${b.ageMax}) overlap or share an edge.`,
      });
    }
  }

  return errors;
}

// ==========================================
// CSV template & upload preview for Benchmarks
// ==========================================

export function generateBenchmarkCsvTemplate(form: BenchmarkForm): string {
  if (form === 'Cut-off') {
    return [
      'sport,event,gender,ageMin,ageMax,weightClass,level,cutoffValue',
      'Athletics,100m Sprint,Male,18,24,,Senior,11.20',
      'Athletics,100m Sprint,Female,18,24,,Senior,12.40',
    ].join('\n');
  }
  if (form === 'Target range') {
    return [
      'sport,event,gender,ageMin,ageMax,weightClass,level,targetMin,targetMax',
      'Weightlifting,,Male,18,25,73 kg,National,12.0,16.5',
    ].join('\n');
  }
  return [
    'sport,event,gender,ageMin,ageMax,weightClass,level,band1Label,band1Min,band1Max,band2Label,band2Min,band2Max,band3Label,band3Min,band3Max',
    'Football,,Male,16,18,,Academy,Developing,0,34.9,Proficient,35.0,44.9,Elite,45.0,80.0',
    'Football,,Male,19,24,,Senior,Developing,0,38.0,Proficient,38.1,48.0,Elite,48.1,85.0',
  ].join('\n');
}

export function parseBenchmarkCsv(
  rawText: string,
  form: BenchmarkForm
): { rows: BenchmarkRow[]; parseErrors: string[] } {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return { rows: [], parseErrors: ['Include a header row and at least one data row.'] };
  }

  const delimiter = lines[0].includes('\t') ? '\t' : ',';
  const rows: BenchmarkRow[] = [];
  const parseErrors: string[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(delimiter).map((c) => c.trim());
    if (cols.length < 5) {
      parseErrors.push(`Line ${i + 1}: expected at least 5 columns.`);
      continue;
    }
    const rawSport = cols[0] || 'All sports';
    const sport =
      rawSport === 'All sports' || (ROSTER_SPORTS as readonly string[]).includes(rawSport)
        ? (rawSport as RosterSport | 'All sports')
        : null;
    if (!sport) {
      parseErrors.push(`Line ${i + 1}: unknown sport "${rawSport}".`);
      continue;
    }
    const genderRaw = cols[2];
    const gender =
      genderRaw === 'Male' || genderRaw === 'Female' || genderRaw === 'Any' ? genderRaw : null;
    if (!gender) {
      parseErrors.push(`Line ${i + 1}: gender must be Male, Female, or Any.`);
      continue;
    }
    const ageMin = Number(cols[3]);
    const ageMax = Number(cols[4]);
    if (!Number.isFinite(ageMin) || !Number.isFinite(ageMax)) {
      parseErrors.push(`Line ${i + 1}: ageMin and ageMax must be numbers.`);
      continue;
    }

    const base: BenchmarkRow = {
      id: `csv-row-${i}-${Date.now()}`,
      sport,
      event: cols[1] || undefined,
      gender,
      ageMin,
      ageMax,
      weightClass: cols[5] || undefined,
      level: cols[6] || undefined,
    };

    if (form === 'Cut-off') {
      const val = Number(cols[7]);
      if (!Number.isFinite(val)) {
        parseErrors.push(`Line ${i + 1}: cutoffValue must be a number.`);
        continue;
      }
      base.cutoffValue = val;
    } else if (form === 'Target range') {
      const tMin = Number(cols[7]);
      const tMax = Number(cols[8]);
      if (!Number.isFinite(tMin) || !Number.isFinite(tMax)) {
        parseErrors.push(`Line ${i + 1}: targetMin and targetMax must be numbers.`);
        continue;
      }
      base.targetMin = tMin;
      base.targetMax = tMax;
    } else {
      const bands: BenchmarkBand[] = [];
      for (let b = 7; b + 2 < cols.length; b += 3) {
        const label = cols[b];
        if (!label) continue;
        const min = cols[b + 1] !== '' ? Number(cols[b + 1]) : undefined;
        const max = cols[b + 2] !== '' ? Number(cols[b + 2]) : undefined;
        bands.push({
          label,
          min: min !== undefined && Number.isFinite(min) ? min : undefined,
          max: max !== undefined && Number.isFinite(max) ? max : undefined,
        });
      }
      base.bands = bands;
    }

    rows.push(base);
  }

  return { rows, parseErrors };
}

export function formatCsvCell(val: unknown): string {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

// ==========================================
// Stage 2: Session tests, recording window, round linking & results
// ==========================================

export function canSessionHaveTests(session: TrainingSession): boolean {
  if (isSessionPrivate(session) || session.type === 'Psychology') return false;
  if (isRehabSession(session)) return false;
  return true;
}

export function getSessionRecordingWindowEndDate(session: TrainingSession): string {
  return addDays(session.date, 7);
}

export function isWithinRecordingWindow(
  session: TrainingSession,
  demoClock: string,
  lateRequests: LateEntryRequest[] = [],
  testId?: string
): boolean {
  if (hasApprovedLateEntry(session.id, testId, lateRequests)) return true;
  const { date: today, time: nowTime } = parseClock(demoClock);
  const startKey = `${session.date}T${session.startTime}`;
  const nowKey = `${today}T${nowTime}`;
  const endDate = getSessionRecordingWindowEndDate(session);
  const closeKey = `${endDate}T23:59`;
  return nowKey >= startKey && nowKey <= closeKey;
}

export function isSessionTooEarlyToRecord(session: TrainingSession, demoClock: string): boolean {
  const { date: today, time: nowTime } = parseClock(demoClock);
  return `${today}T${nowTime}` < `${session.date}T${session.startTime}`;
}

export function isValidPerformedTimeInSession(
  timeStr: string,
  session: TrainingSession
): boolean {
  if (!/^\d{2}:\d{2}$/.test(timeStr)) return false;
  const t = timeToMinutes(timeStr);
  const start = timeToMinutes(session.startTime);
  const end = timeToMinutes(session.endTime);
  return t >= start && t <= end;
}

export function hasApprovedLateEntry(
  sessionId: string,
  testId: string | undefined,
  lateRequests: LateEntryRequest[]
): boolean {
  return lateRequests.some(
    (r) =>
      r.sessionId === sessionId &&
      r.status === 'Approved' &&
      (!testId || r.testId === testId || r.testId === 'ALL')
  );
}

export function isResultWithinEditWindow(
  result: TestResult,
  sessions: TrainingSession[],
  demoClock: string,
  lateRequests: LateEntryRequest[] = []
): boolean {
  if (result.origin === 'Imported') return false;
  if (!result.sessionId) return false;
  const sess = sessions.find((s) => s.id === result.sessionId);
  if (!sess) return false;
  return isWithinRecordingWindow(sess, demoClock, lateRequests, result.testId);
}

export function findMatchingRoundsForSessionTest(
  session: TrainingSession,
  test: LibraryTest,
  testingRounds: TestingRound[]
): TestingRound[] {
  const sessionAthSet = new Set(session.athleteIds);
  return testingRounds.filter((r) => {
    if (r.state === 'Closed') return false;
    if (session.date < r.startDate || session.date > r.endDate) return false;
    if (!r.testIds.includes(test.id)) return false;
    // Matches if athlete overlap exists
    return r.athleteIds.some((aid) => sessionAthSet.has(aid));
  });
}

export function resolveAutoRoundLink(
  session: TrainingSession,
  test: LibraryTest,
  testingRounds: TestingRound[],
  existingLink?: SessionTestConfig['roundLink']
): SessionTestConfig['roundLink'] | undefined {
  if (existingLink?.removed) return existingLink;
  if (existingLink?.roundId) {
    const stillValid = testingRounds.find(
      (r) => r.id === existingLink.roundId && r.state !== 'Closed'
    );
    if (stillValid) return existingLink;
  }
  const matches = findMatchingRoundsForSessionTest(session, test, testingRounds);
  if (matches.length === 1) {
    return { roundId: matches[0].id };
  }
  return existingLink;
}

export function getEffectiveSessionTestRoundId(
  cfg: SessionTestConfig,
  session: TrainingSession,
  test: LibraryTest | undefined,
  testingRounds: TestingRound[]
): string | undefined {
  if (cfg.roundLink?.removed) return undefined;
  if (cfg.roundLink?.roundId) return cfg.roundLink.roundId;
  if (!test) return undefined;
  const matches = findMatchingRoundsForSessionTest(session, test, testingRounds);
  return matches.length === 1 ? matches[0].id : undefined;
}

export type RoundCellProgressState =
  | 'Not scheduled'
  | 'Scheduled'
  | 'Submitted'
  | 'Published'
  | 'Not tested'
  | 'Excused';

export function computeRoundProgressCell(params: {
  round: TestingRound;
  athleteId: string;
  testId: string;
  sessions: TrainingSession[];
  testResults: TestResult[];
}): { state: RoundCellProgressState; reason?: string; result?: TestResult } {
  const { round, athleteId, testId, sessions, testResults } = params;
  const excusedKey = `${athleteId}::${testId}`;
  const excusedReason = round.excused[excusedKey];
  if (excusedReason) {
    return { state: 'Excused', reason: excusedReason };
  }

  // Active non-void/non-removed results linked to this round (or in a session linked to this round)
  const matchingResults = testResults.filter(
    (r) =>
      r.athleteId === athleteId &&
      r.testId === testId &&
      r.roundId === round.id &&
      r.state !== 'Void' &&
      r.state !== 'Removed' &&
      !r.supersededById
  );

  const published = matchingResults
    .filter((r) => r.state === 'Published')
    .sort((a, b) => (b.publishedAt ?? b.recordedAt).localeCompare(a.publishedAt ?? a.recordedAt));

  if (published.length > 0) {
    const latest = published[0];
    if (latest.notTestedReason) {
      return { state: 'Not tested', reason: latest.notTestedReason, result: latest };
    }
    return { state: 'Published', result: latest };
  }

  const submitted = matchingResults.filter((r) => r.state === 'Submitted');
  if (submitted.length > 0) {
    const latest = submitted[0];
    if (latest.notTestedReason) {
      return { state: 'Not tested', reason: latest.notTestedReason, result: latest };
    }
    return { state: 'Submitted', result: latest };
  }

  const drafts = matchingResults.filter((r) => r.state === 'Draft');
  if (drafts.length > 0 && drafts[0].notTestedReason) {
    return { state: 'Not tested', reason: drafts[0].notTestedReason, result: drafts[0] };
  }

  const scheduledInRound = sessions.some((s) => {
    if (s.explicitState === 'Cancelled' || s.outcome === 'Not Conducted') return false;
    if (!s.athleteIds.includes(athleteId)) return false;
    return (s.sessionTests ?? []).some(
      (st) => st.testId === testId && !st.roundLink?.removed && st.roundLink?.roundId === round.id
    );
  });

  return { state: scheduledInRound ? 'Scheduled' : 'Not scheduled' };
}

// ==========================================
// Numeric, Time, Counting & Validation Helpers
// ==========================================

export function parseMinSecToSeconds(minVal: string | number, secVal: string | number): number | undefined {
  const mStr = String(minVal ?? '').trim();
  const sStr = String(secVal ?? '').trim();
  if (mStr === '' && sStr === '') return undefined;
  const mins = mStr === '' ? 0 : Number(mStr);
  const secs = sStr === '' ? 0 : Number(sStr);
  if (!Number.isFinite(mins) || !Number.isFinite(secs) || mins < 0 || secs < 0 || secs >= 60) {
    return undefined;
  }
  return Number((mins * 60 + secs).toFixed(3));
}

export function splitSecondsToMinSec(totalSec: number | undefined): { min: string; sec: string } {
  if (totalSec === undefined || !Number.isFinite(totalSec)) return { min: '', sec: '' };
  const mins = Math.floor(totalSec / 60);
  const secs = Number((totalSec - mins * 60).toFixed(2));
  return { min: String(mins), sec: String(secs) };
}

export function validateValueAgainstTestBounds(
  value: number | undefined,
  test: LibraryTest
): string | null {
  if (value === undefined) return null;
  if (!Number.isFinite(value)) {
    if (test.validMin !== undefined && test.validMax !== undefined) {
      return `Must be ${test.validMin}-${test.validMax} ${test.unit}`;
    }
    return 'Enter a valid number';
  }
  if (test.validMin !== undefined && value < test.validMin) {
    if (test.validMax !== undefined) {
      return `Must be ${test.validMin}-${test.validMax} ${test.unit}`;
    }
    return `Must be at least ${test.validMin} ${test.unit}`;
  }
  if (test.validMax !== undefined && value > test.validMax) {
    if (test.validMin !== undefined) {
      return `Must be ${test.validMin}-${test.validMax} ${test.unit}`;
    }
    return `Must be at most ${test.validMax} ${test.unit}`;
  }
  return null;
}

export function pickCountedNumber(
  values: number[],
  rule: LibraryCountingRule,
  direction: LibraryTestDirection,
  decimals: number
): number | undefined {
  if (values.length === 0) return undefined;
  let raw: number;
  if (rule === 'Last') {
    raw = values[values.length - 1];
  } else if (rule === 'Average') {
    raw = values.reduce((a, b) => a + b, 0) / values.length;
  } else {
    // Best
    raw = direction === 'Lower is better' ? Math.min(...values) : Math.max(...values);
  }
  return Number(raw.toFixed(decimals));
}

export function computeFinalValuesFromResult(
  trials: ResultTrial[],
  test: LibraryTest,
  ratingCriteriaValues?: Record<string, number>,
  ratingLevel?: number
): { finalValue?: number; leftFinal?: number; rightFinal?: number } {
  if (test.type === 'Rating') {
    if (ratingCriteriaValues && Object.keys(ratingCriteriaValues).length > 0) {
      const vals = Object.values(ratingCriteriaValues).filter((v) => Number.isFinite(v));
      if (vals.length > 0) {
        const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
        return { finalValue: Number(avg.toFixed(1)) };
      }
    }
    if (ratingLevel !== undefined && Number.isFinite(ratingLevel)) {
      return { finalValue: ratingLevel };
    }
    return {};
  }

  const validTrials = trials.filter((t) => !t.invalid);
  if (test.sides === 'Left & Right') {
    const leftVals = validTrials
      .map((t) => t.leftValue)
      .filter((v): v is number => v !== undefined && Number.isFinite(v));
    const rightVals = validTrials
      .map((t) => t.rightValue)
      .filter((v): v is number => v !== undefined && Number.isFinite(v));
    const leftFinal = pickCountedNumber(leftVals, test.countingRule, test.direction, test.decimals);
    const rightFinal = pickCountedNumber(rightVals, test.countingRule, test.direction, test.decimals);
    const combined = [leftFinal, rightFinal].filter((v): v is number => v !== undefined);
    const finalValue =
      combined.length === 2
        ? pickCountedNumber(combined, test.countingRule, test.direction, test.decimals)
        : combined[0];
    return { finalValue, leftFinal, rightFinal };
  }

  const vals = validTrials
    .map((t) => t.value)
    .filter((v): v is number => v !== undefined && Number.isFinite(v));
  const finalValue = pickCountedNumber(vals, test.countingRule, test.direction, test.decimals);
  return { finalValue };
}

export function getLastPublishedResultForAthlete(
  athleteId: string,
  testId: string,
  testResults: TestResult[],
  excludeResultId?: string
): TestResult | undefined {
  return testResults
    .filter(
      (r) =>
        r.athleteId === athleteId &&
        r.testId === testId &&
        r.id !== excludeResultId &&
        r.state === 'Published' &&
        !r.supersededById &&
        !r.notTestedReason &&
        r.finalValue !== undefined
    )
    .sort((a, b) => (b.performedDate ?? b.recordedAt).localeCompare(a.performedDate ?? a.recordedAt))[0];
}

/**
 * Checks whether a numeric value is unusual without returning the earlier value or limit to entry UI.
 */
export function checkResultUnusual(params: {
  value: number | undefined;
  athleteId: string;
  testId: string;
  settings: LibrarySettings;
  testResults: TestResult[];
  excludeResultId?: string;
}): { isUnusual: boolean } {
  const { value, athleteId, testId, settings, testResults, excludeResultId } = params;
  if (value === undefined || !Number.isFinite(value)) return { isUnusual: false };
  const limit = settings.unusualLimits[testId];
  if (!limit) return { isUnusual: false };

  if (limit.minLimit !== undefined && value < limit.minLimit) {
    return { isUnusual: true };
  }
  if (limit.maxLimit !== undefined && value > limit.maxLimit) {
    return { isUnusual: true };
  }
  if (limit.maxDelta !== undefined) {
    const prev = getLastPublishedResultForAthlete(athleteId, testId, testResults, excludeResultId);
    if (prev?.finalValue !== undefined && Math.abs(value - prev.finalValue) > limit.maxDelta) {
      return { isUnusual: true };
    }
  }
  return { isUnusual: false };
}

export function resolveAthleteSportForResult(
  athlete: Athlete,
  session?: TrainingSession,
  rosters: Roster[] = []
): RosterSport {
  const athleteSports = athlete.sportDetails?.map((s) => s.sport) ?? [athlete.mainSport];
  if (session) {
    const sessRoster = rosters.find((r) => r.id === session.rosterId);
    if (sessRoster && athleteSports.includes(sessRoster.sport)) {
      return sessRoster.sport;
    }
  }
  if (athleteSports.length === 1) return athleteSports[0];
  return athlete.mainSport || athlete.sport;
}

export function computeBodyMassSnapshot(params: {
  athleteId: string;
  referenceDate: string; // YYYY-MM-DD
  testResults: TestResult[];
  libraryTests: LibraryTest[];
}): { kg: number | null; note: string } {
  const { athleteId, referenceDate, testResults, libraryTests } = params;
  const bodyMassTestIds = new Set(
    libraryTests
      .filter(
        (t) =>
          t.id === 'bi-bmi' ||
          t.id === 'test-org-bodymass' ||
          t.name.toLowerCase().includes('body mass') ||
          (t.type === 'Body measure' && t.unit === 'kg')
      )
      .map((t) => t.id)
  );

  const candidates = testResults
    .filter(
      (r) =>
        r.athleteId === athleteId &&
        bodyMassTestIds.has(r.testId) &&
        r.state === 'Published' &&
        !r.supersededById &&
        !r.notTestedReason &&
        r.finalValue !== undefined
    )
    .map((r) => ({
      r,
      date: r.performedDate ?? r.publishedAt?.slice(0, 10) ?? r.recordedAt.slice(0, 10),
    }))
    .filter(({ date }) => {
      const refMs = new Date(`${referenceDate}T00:00:00Z`).getTime();
      const dMs = new Date(`${date}T00:00:00Z`).getTime();
      const diff = (refMs - dMs) / (1000 * 60 * 60 * 24);
      return diff >= 0 && diff <= 30;
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  if (candidates.length === 0) {
    return { kg: null, note: 'Cannot calculate' };
  }
  const latest = candidates[0].r;
  // For bi-bmi if unit is kg/m2, only treat kg tests as mass, otherwise use finalValue
  const bmTest = libraryTests.find((t) => t.id === latest.testId);
  if (bmTest && bmTest.unit !== 'kg' && latest.extraMeasureValues?.mass !== undefined) {
    return {
      kg: latest.extraMeasureValues.mass,
      note: `${latest.extraMeasureValues.mass} kg (${candidates[0].date})`,
    };
  }
  return {
    kg: latest.finalValue ?? null,
    note: latest.finalValue !== undefined ? `${latest.finalValue} kg (${candidates[0].date})` : 'Cannot calculate',
  };
}

export function getBenchmarksForTest(
  testId: string,
  benchmarks: LibraryBenchmark[]
): LibraryBenchmark[] {
  return benchmarks.filter(
    (b) => b.testId === testId && b.state === 'Approved' && b.measureKey === 'main'
  );
}

export function getDefaultBenchmarkForTest(
  testId: string,
  benchmarks: LibraryBenchmark[]
): LibraryBenchmark | undefined {
  const approved = getBenchmarksForTest(testId, benchmarks);
  return approved.find((b) => b.isMain) ?? approved[0];
}

export function evaluateResultAgainstBenchmark(params: {
  finalValue: number | undefined;
  athlete: Athlete;
  sport: RosterSport;
  benchmark?: LibraryBenchmark;
  test?: LibraryTest;
}): { level: string; benchmarkIdUsed?: string } {
  const { finalValue, athlete, sport, benchmark, test } = params;
  if (finalValue === undefined || !Number.isFinite(finalValue) || !benchmark) {
    return { level: 'No benchmark', benchmarkIdUsed: benchmark?.id };
  }

  const athDetail = athlete.sportDetails?.find((d) => d.sport === sport);
  const matchingRow = benchmark.rows.find((row) => {
    const sportOk = row.sport === 'All sports' || row.sport === sport;
    const genderOk = row.gender === 'Any' || row.gender === athlete.gender;
    const ageOk = athlete.age >= row.ageMin && athlete.age <= row.ageMax;
    const weightOk =
      !row.weightClass ||
      (athDetail?.weightClass &&
        athDetail.weightClass.toLowerCase() === row.weightClass.toLowerCase());
    return sportOk && genderOk && ageOk && weightOk;
  });

  if (!matchingRow) {
    return { level: 'No matching row', benchmarkIdUsed: benchmark.id };
  }

  if (benchmark.form === 'Cut-off' && matchingRow.cutoffValue !== undefined) {
    const dir =
      benchmark.cutoffDirection ??
      (test?.direction === 'Lower is better' ? 'At most' : 'At least');
    const met =
      dir === 'At most'
        ? finalValue <= matchingRow.cutoffValue
        : finalValue >= matchingRow.cutoffValue;
    return {
      level: met
        ? matchingRow.level
          ? `Met (${matchingRow.level})`
          : 'Met cut-off'
        : 'Below cut-off',
      benchmarkIdUsed: benchmark.id,
    };
  }

  if (
    benchmark.form === 'Target range' &&
    matchingRow.targetMin !== undefined &&
    matchingRow.targetMax !== undefined
  ) {
    const inRange = finalValue >= matchingRow.targetMin && finalValue <= matchingRow.targetMax;
    return {
      level: inRange ? 'In target range' : finalValue < matchingRow.targetMin ? 'Below range' : 'Above range',
      benchmarkIdUsed: benchmark.id,
    };
  }

  if (benchmark.form === 'Bands' && matchingRow.bands && matchingRow.bands.length > 0) {
    const hit = matchingRow.bands.find((b) => {
      const minOk = b.min === undefined || finalValue >= b.min;
      const maxOk = b.max === undefined || finalValue <= b.max;
      return minOk && maxOk;
    });
    return {
      level: hit ? hit.label : 'Out of bands',
      benchmarkIdUsed: benchmark.id,
    };
  }

  return { level: 'Not evaluated', benchmarkIdUsed: benchmark.id };
}

export function isResultCompleteForSubmission(
  res: TestResult | undefined,
  test: LibraryTest
): boolean {
  if (!res) return false;
  if (res.state === 'Void' || res.state === 'Removed') return false;
  if (res.notTestedReason) return true;
  if (test.type === 'Rating') {
    return res.finalValue !== undefined || res.ratingLevel !== undefined;
  }
  return res.finalValue !== undefined || res.leftFinal !== undefined || res.rightFinal !== undefined;
}

export function isResultReadyToPublish(res: TestResult, test: LibraryTest): boolean {
  if (res.state !== 'Submitted') return false;
  if (res.isHeld) return false;
  if (res.unusualFlagged && !res.unusualDecision) return false;
  return isResultCompleteForSubmission(res, test);
}

// ==========================================
// Session File Download & Upload (XLSX / CSV)
// ==========================================

export function buildSessionTestSheetRows(params: {
  session: TrainingSession;
  test: LibraryTest;
  athletes: Athlete[];
  existingResults: TestResult[];
}): Array<Record<string, string | number>> {
  const { session, test, athletes, existingResults } = params;
  const trialHeaders: string[] = [];
  for (let i = 1; i <= test.attempts; i++) {
    if (test.sides === 'Left & Right') {
      trialHeaders.push(`m1_t${i}_L`, `m1_t${i}_R`);
    } else {
      trialHeaders.push(`m1_t${i}`);
    }
  }

  return session.athleteIds.map((aid) => {
    const ath = athletes.find((a) => a.id === aid);
    const att = session.attendance[aid]?.status ?? 'Not Marked';
    const existing = existingResults.find(
      (r) =>
        r.sessionId === session.id &&
        r.testId === test.id &&
        r.athleteId === aid &&
        r.state !== 'Void' &&
        r.state !== 'Removed' &&
        !r.supersededById
    );
    const row: Record<string, string | number> = {
      athlete_id: aid,
      athlete_name: ath?.name ?? aid,
      attendance: att,
      method: existing?.method ?? (test.type === 'Body measure' ? test.bodyMeasureMethod ?? '' : ''),
      cond_notes: existing?.conditions?.notes ?? test.conditions ?? '',
    };
    for (let i = 1; i <= test.attempts; i++) {
      const tr = existing?.trials.find((t) => t.trialIndex === i);
      if (test.sides === 'Left & Right') {
        row[`m1_t${i}_L`] = tr?.leftValue ?? '';
        row[`m1_t${i}_R`] = tr?.rightValue ?? '';
      } else {
        row[`m1_t${i}`] = tr?.value ?? '';
      }
    }
    row.not_tested_reason = existing?.notTestedReason ?? '';
    row.invalid_trials = existing
      ? existing.trials
          .filter((t) => t.invalid)
          .map((t) => `${t.trialIndex}:${t.invalidReason ?? 'Invalid'}`)
          .join('; ')
      : '';
    row.ended_early = existing?.endedEarly ? 'Yes' : '';
    row.at_maximum = existing?.atMaximum ? 'Yes' : '';
    row.performed_time = existing?.performedTime ?? session.startTime;
    row.comment = existing?.comment ?? '';
    return row;
  });
}

export function buildSessionExportCsv(params: {
  session: TrainingSession;
  test: LibraryTest;
  athletes: Athlete[];
  existingResults: TestResult[];
}): string {
  const rows = buildSessionTestSheetRows(params);
  if (rows.length === 0) return '';
  const headers = Object.keys(rows[0]);
  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push(headers.map((h) => formatCsvCell(r[h])).join(','));
  }
  return lines.join('\n');
}

export function buildSessionExportWorkbookBlob(params: {
  session: TrainingSession;
  tests: LibraryTest[];
  athletes: Athlete[];
  existingResults: TestResult[];
}): Blob {
  const wb = XLSX.utils.book_new();
  params.tests.forEach((test, idx) => {
    const rows = buildSessionTestSheetRows({
      session: params.session,
      test,
      athletes: params.athletes,
      existingResults: params.existingResults,
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const sheetName = `${idx + 1}_${test.name.replace(/[\\/?*[\]:]/g, '').slice(0, 26)}`;
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
  });
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  return new Blob([out], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

export interface SessionUploadRowResult {
  rowNumber: number;
  sheetName: string;
  testId: string;
  testName: string;
  athleteId: string;
  athleteName: string;
  status: 'Ready' | 'Needs attention' | 'Will replace' | 'Error';
  message: string;
  trials: ResultTrial[];
  finalValue?: number;
  leftFinal?: number;
  rightFinal?: number;
  notTestedReason?: NotTestedReason;
  method?: string;
  conditions?: Record<string, string>;
  endedEarly?: boolean;
  atMaximum?: boolean;
  performedTime?: string;
  comment?: string;
  unusualFlagged?: boolean;
}

export function parseSessionUploadRows(params: {
  rawRowsBySheet: Array<{ sheetName: string; testId?: string; rows: Array<Record<string, unknown>> }>;
  session: TrainingSession;
  tests: LibraryTest[];
  athletes: Athlete[];
  existingResults: TestResult[];
  settings: LibrarySettings;
}): {
  parsed: SessionUploadRowResult[];
  templateError?: string;
} {
  const { rawRowsBySheet, session, tests, athletes, existingResults, settings } = params;
  const totalRows = rawRowsBySheet.reduce((acc, s) => acc + s.rows.length, 0);
  if (totalRows > 5000) {
    return { parsed: [], templateError: 'File exceeds the 5,000 row limit.' };
  }
  if (totalRows === 0) {
    return { parsed: [], templateError: 'The uploaded file contains no data rows.' };
  }

  const parsed: SessionUploadRowResult[] = [];

  for (const sheet of rawRowsBySheet) {
    const firstKeys = Object.keys(sheet.rows[0] ?? {});
    const hasId = firstKeys.includes('athlete_id');
    const hasValueCol = firstKeys.some(
      (k) => k.startsWith('m1_t') || k === 'not_tested_reason'
    );
    if (!hasId || !hasValueCol) {
      return {
        parsed: [],
        templateError: `Wrong template in "${sheet.sheetName}": required columns athlete_id and m1_t1 / not_tested_reason are missing.`,
      };
    }

    const matchedTest =
      tests.find((t) => t.id === sheet.testId) ??
      tests.find((t) =>
        sheet.sheetName.toLowerCase().includes(t.name.toLowerCase().slice(0, 12))
      ) ??
      tests[0];

    if (!matchedTest) {
      return { parsed: [], templateError: 'No test matched the uploaded sheet.' };
    }

    sheet.rows.forEach((raw, idx) => {
      const rowNum = idx + 2;
      const athId = String(raw.athlete_id ?? '').trim();
      const ath = athletes.find((a) => a.id === athId);
      if (!ath || !session.athleteIds.includes(athId)) {
        parsed.push({
          rowNumber: rowNum,
          sheetName: sheet.sheetName,
          testId: matchedTest.id,
          testName: matchedTest.name,
          athleteId: athId,
          athleteName: String(raw.athlete_name ?? athId),
          status: 'Error',
          message: !ath
            ? `Unknown athlete_id "${athId}" (matching uses athlete_id only).`
            : `Athlete "${ath.name}" (${athId}) is not listed in this session.`,
          trials: [],
        });
        return;
      }

      // Check existing Published result — NEVER replace Published!
      const existing = existingResults.find(
        (r) =>
          r.sessionId === session.id &&
          r.testId === matchedTest.id &&
          r.athleteId === athId &&
          r.state !== 'Void' &&
          r.state !== 'Removed' &&
          !r.supersededById
      );
      if (existing?.state === 'Published') {
        parsed.push({
          rowNumber: rowNum,
          sheetName: sheet.sheetName,
          testId: matchedTest.id,
          testName: matchedTest.name,
          athleteId: athId,
          athleteName: ath.name,
          status: 'Error',
          message: 'Published result already exists and cannot be replaced by upload.',
          trials: [],
        });
        return;
      }

      const rawNt = String(raw.not_tested_reason ?? '').trim();
      let notTestedReason: NotTestedReason | undefined;
      if (rawNt) {
        const hitNt = NOT_TESTED_REASONS.find(
          (r) => r.toLowerCase() === rawNt.toLowerCase()
        );
        if (!hitNt) {
          parsed.push({
            rowNumber: rowNum,
            sheetName: sheet.sheetName,
            testId: matchedTest.id,
            testName: matchedTest.name,
            athleteId: athId,
            athleteName: ath.name,
            status: 'Error',
            message: `Invalid not_tested_reason "${rawNt}".`,
            trials: [],
          });
          return;
        }
        notTestedReason = hitNt;
      }

      const invalidMap = new Map<number, string>();
      const rawInv = String(raw.invalid_trials ?? '').trim();
      if (rawInv) {
        rawInv.split(';').forEach((part) => {
          const [numStr, ...rest] = part.trim().split(':');
          const n = Number(numStr);
          if (Number.isInteger(n) && n >= 1) {
            invalidMap.set(n, rest.join(':').trim() || 'Marked invalid');
          }
        });
      }

      const trials: ResultTrial[] = [];
      for (let i = 1; i <= matchedTest.attempts; i++) {
        if (matchedTest.sides === 'Left & Right') {
          const lStr = String(raw[`m1_t${i}_L`] ?? '').trim();
          const rStr = String(raw[`m1_t${i}_R`] ?? '').trim();
          const lNum = lStr !== '' ? Number(lStr) : undefined;
          const rNum = rStr !== '' ? Number(rStr) : undefined;
          if ((lStr !== '' && !Number.isFinite(lNum)) || (rStr !== '' && !Number.isFinite(rNum))) {
            parsed.push({
              rowNumber: rowNum,
              sheetName: sheet.sheetName,
              testId: matchedTest.id,
              testName: matchedTest.name,
              athleteId: athId,
              athleteName: ath.name,
              status: 'Error',
              message: `Trial ${i} contains non-numeric text.`,
              trials: [],
            });
            return;
          }
          const errL = validateValueAgainstTestBounds(lNum, matchedTest);
          const errR = validateValueAgainstTestBounds(rNum, matchedTest);
          if (errL || errR) {
            parsed.push({
              rowNumber: rowNum,
              sheetName: sheet.sheetName,
              testId: matchedTest.id,
              testName: matchedTest.name,
              athleteId: athId,
              athleteName: ath.name,
              status: 'Error',
              message: `Trial ${i}: ${errL ?? errR}`,
              trials: [],
            });
            return;
          }
          trials.push({
            trialIndex: i,
            leftValue: lNum,
            rightValue: rNum,
            invalid: invalidMap.has(i),
            invalidReason: invalidMap.get(i),
          });
        } else {
          const vStr = String(raw[`m1_t${i}`] ?? '').trim();
          const vNum = vStr !== '' ? Number(vStr) : undefined;
          if (vStr !== '' && !Number.isFinite(vNum)) {
            parsed.push({
              rowNumber: rowNum,
              sheetName: sheet.sheetName,
              testId: matchedTest.id,
              testName: matchedTest.name,
              athleteId: athId,
              athleteName: ath.name,
              status: 'Error',
              message: `Trial ${i} ("${vStr}") is not a valid number.`,
              trials: [],
            });
            return;
          }
          const err = validateValueAgainstTestBounds(vNum, matchedTest);
          if (err) {
            parsed.push({
              rowNumber: rowNum,
              sheetName: sheet.sheetName,
              testId: matchedTest.id,
              testName: matchedTest.name,
              athleteId: athId,
              athleteName: ath.name,
              status: 'Error',
              message: `Trial ${i}: ${err}`,
              trials: [],
            });
            return;
          }
          trials.push({
            trialIndex: i,
            value: vNum,
            invalid: invalidMap.has(i),
            invalidReason: invalidMap.get(i),
          });
        }
      }

      const computed =
        matchedTest.type === 'Rating'
          ? computeFinalValuesFromResult(
              trials,
              matchedTest,
              undefined,
              trials[0]?.value
            )
          : computeFinalValuesFromResult(trials, matchedTest);
      const hasAnyValue =
        notTestedReason !== undefined ||
        computed.finalValue !== undefined ||
        computed.leftFinal !== undefined ||
        computed.rightFinal !== undefined;

      if (!hasAnyValue) {
        return; // Empty row — skip silently
      }

      const unusual =
        !notTestedReason &&
        checkResultUnusual({
          value: computed.finalValue,
          athleteId: athId,
          testId: matchedTest.id,
          settings,
          testResults: existingResults,
          excludeResultId: existing?.id,
        }).isUnusual;

      const condObj: Record<string, string> = {};
      Object.keys(raw).forEach((k) => {
        if (k.startsWith('cond_') && String(raw[k] ?? '').trim()) {
          condObj[k.replace(/^cond_/, '')] = String(raw[k]).trim();
        }
      });

      const willReplace = Boolean(existing && (existing.state === 'Draft' || existing.state === 'Submitted'));

      parsed.push({
        rowNumber: rowNum,
        sheetName: sheet.sheetName,
        testId: matchedTest.id,
        testName: matchedTest.name,
        athleteId: athId,
        athleteName: ath.name,
        status: willReplace ? 'Will replace' : unusual ? 'Needs attention' : 'Ready',
        message: willReplace
          ? `Replaces existing ${existing!.state} entry${unusual ? ' (unusual check needed)' : ''}`
          : unusual
          ? 'This result is unusual for this athlete. Please check it.'
          : 'Ready to save as draft',
        trials,
        finalValue: computed.finalValue,
        leftFinal: computed.leftFinal,
        rightFinal: computed.rightFinal,
        notTestedReason,
        method: String(raw.method ?? '').trim() || undefined,
        conditions: Object.keys(condObj).length > 0 ? condObj : undefined,
        endedEarly: /^y(es)?|true|1$/i.test(String(raw.ended_early ?? '').trim()),
        atMaximum: /^y(es)?|true|1$/i.test(String(raw.at_maximum ?? '').trim()),
        performedTime: String(raw.performed_time ?? '').trim() || session.startTime,
        comment: String(raw.comment ?? '').trim() || undefined,
        unusualFlagged: unusual,
      });
    });
  }

  return { parsed };
}

export async function readSpreadsheetToSheets(
  file: File
): Promise<{
  sheets: Array<{ sheetName: string; rows: Array<Record<string, unknown>> }>;
  error?: string;
}> {
  if (file.size > 5 * 1024 * 1024) {
    return { sheets: [], error: 'File size exceeds the 5 MB limit.' };
  }
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.csv') || lower.endsWith('.tsv')) {
    const text = await file.text();
    const wb = XLSX.read(text, { type: 'string' });
    const sheets = wb.SheetNames.map((name) => ({
      sheetName: name,
      rows: XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[name], { defval: '' }),
    }));
    return { sheets };
  }
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    const sheets = wb.SheetNames.map((name) => ({
      sheetName: name,
      rows: XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[name], { defval: '' }),
    }));
    return { sheets };
  }
  return { sheets: [], error: 'Unsupported file format. Upload .xlsx or .csv.' };
}

// ==========================================
// Past Results Import & All Results Export
// ==========================================

export function generatePastResultsTemplateCsv(athletes: Athlete[]): string {
  const headers = [
    'athlete_id',
    'athlete_name',
    'dateOfBirth',
    'old_test_name',
    'performed_date',
    'value',
    'unit',
    'sport',
    'comment',
  ];
  const lines = [headers.join(',')];
  athletes
    .filter((a) => a.status !== 'Deactivated')
    .slice(0, 12)
    .forEach((a) => {
      lines.push(
        [
          formatCsvCell(a.id),
          formatCsvCell(a.name),
          formatCsvCell(a.dateOfBirth),
          formatCsvCell('Legacy CMJ'),
          formatCsvCell('2026-10-15'),
          formatCsvCell(''),
          formatCsvCell('cm'),
          formatCsvCell(a.mainSport),
          formatCsvCell(''),
        ].join(',')
      );
    });
  return lines.join('\n');
}

export interface PastImportParsedRow {
  rowNumber: number;
  athleteId: string;
  athleteName: string;
  oldTestName: string;
  mappedTestId?: string;
  performedDate: string;
  value?: number;
  sport?: RosterSport;
  comment?: string;
  status: 'Ready' | 'Needs attention' | 'Possible duplicate' | 'Skipped';
  message: string;
}

export function parsePastImportRows(params: {
  rows: Array<Record<string, unknown>>;
  testMapping: Record<string, string>; // old_test_name -> LibraryTest.id
  athletes: Athlete[];
  tests: LibraryTest[];
  existingResults: TestResult[];
  settings: LibrarySettings;
}): { parsed: PastImportParsedRow[]; templateError?: string } {
  const { rows, testMapping, athletes, tests, existingResults, settings } = params;
  if (rows.length > 5000) {
    return { parsed: [], templateError: 'File exceeds the 5,000 row limit.' };
  }
  if (rows.length === 0) {
    return { parsed: [], templateError: 'No rows found in uploaded file.' };
  }
  const cols = Object.keys(rows[0] ?? {});
  if (!cols.includes('athlete_id') || !cols.includes('old_test_name') || !cols.includes('value')) {
    return {
      parsed: [],
      templateError: 'Wrong template: expected athlete_id, old_test_name, performed_date, and value columns.',
    };
  }

  const parsed: PastImportParsedRow[] = [];
  rows.forEach((raw, idx) => {
    const rowNumber = idx + 2;
    const athId = String(raw.athlete_id ?? '').trim();
    const ath = athletes.find((a) => a.id === athId);
    const oldTestName = String(raw.old_test_name ?? '').trim();
    const performedDate = String(raw.performed_date ?? '').trim();
    const valStr = String(raw.value ?? '').trim();

    if (!valStr) {
      return; // blank value row skipped silently
    }
    if (!ath) {
      parsed.push({
        rowNumber,
        athleteId: athId,
        athleteName: String(raw.athlete_name ?? athId),
        oldTestName,
        performedDate,
        status: 'Skipped',
        message: `Unknown athlete_id "${athId}"`,
      });
      return;
    }

    const mappedId = testMapping[oldTestName];
    const test = tests.find((t) => t.id === mappedId);
    if (!test) {
      parsed.push({
        rowNumber,
        athleteId: athId,
        athleteName: ath.name,
        oldTestName,
        performedDate,
        status: 'Skipped',
        message: `Unmapped test "${oldTestName}"`,
      });
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(performedDate)) {
      parsed.push({
        rowNumber,
        athleteId: athId,
        athleteName: ath.name,
        oldTestName,
        mappedTestId: test.id,
        performedDate,
        status: 'Skipped',
        message: `Invalid performed_date "${performedDate}" (use YYYY-MM-DD)`,
      });
      return;
    }

    const val = Number(valStr);
    if (!Number.isFinite(val)) {
      parsed.push({
        rowNumber,
        athleteId: athId,
        athleteName: ath.name,
        oldTestName,
        mappedTestId: test.id,
        performedDate,
        status: 'Skipped',
        message: `Invalid numeric value "${valStr}"`,
      });
      return;
    }

    const boundErr = validateValueAgainstTestBounds(val, test);
    if (boundErr) {
      parsed.push({
        rowNumber,
        athleteId: athId,
        athleteName: ath.name,
        oldTestName,
        mappedTestId: test.id,
        performedDate,
        value: val,
        status: 'Skipped',
        message: boundErr,
      });
      return;
    }

    const dup = existingResults.some(
      (r) =>
        r.athleteId === athId &&
        r.testId === test.id &&
        (r.performedDate ?? r.recordedAt.slice(0, 10)) === performedDate &&
        r.state === 'Published' &&
        !r.supersededById
    );

    const unusual = checkResultUnusual({
      value: val,
      athleteId: athId,
      testId: test.id,
      settings,
      testResults: existingResults,
    }).isUnusual;

    const rawSport = String(raw.sport ?? '').trim() as RosterSport;
    const sport = (ROSTER_SPORTS as readonly string[]).includes(rawSport)
      ? rawSport
      : ath.mainSport;

    parsed.push({
      rowNumber,
      athleteId: athId,
      athleteName: ath.name,
      oldTestName,
      mappedTestId: test.id,
      performedDate,
      value: val,
      sport,
      comment: String(raw.comment ?? '').trim() || undefined,
      status: dup ? 'Possible duplicate' : unusual ? 'Needs attention' : 'Ready',
      message: dup
        ? `Published ${test.name} result already exists on ${performedDate}`
        : unusual
        ? 'Unusual value check'
        : 'Ready to import',
    });
  });

  return { parsed };
}

/**
 * Exports current Published results only (never Void/Removed/superseded).
 * NEVER includes dateOfBirth, staff names, or trial-by-trial values.
 */
export function buildAllResultsExportCsv(params: {
  results: TestResult[];
  athletes: Athlete[];
  tests: LibraryTest[];
  rounds: TestingRound[];
  benchmarks: LibraryBenchmark[];
}): string {
  const { results, athletes, tests, rounds, benchmarks } = params;
  const headers = [
    'result_id',
    'origin',
    'athlete_id',
    'athlete_name',
    'age',
    'gender',
    'sport',
    'test_name',
    'test_version',
    'final_value',
    'unit',
    'left_final',
    'right_final',
    'benchmark_level',
    'benchmark_name',
    'body_mass_kg',
    'body_mass_note',
    'performed_date',
    'performed_time',
    'round_name',
    'ended_early',
    'at_maximum',
    'not_tested_reason',
    'comment',
  ];

  const published = results.filter(
    (r) => r.state === 'Published' && !r.supersededById
  );

  const lines = [headers.join(',')];
  for (const r of published) {
    const ath = athletes.find((a) => a.id === r.athleteId);
    const test = tests.find((t) => t.id === r.testId);
    const round = r.roundId ? rounds.find((rd) => rd.id === r.roundId) : undefined;
    const bm = r.benchmarkIdUsed ? benchmarks.find((b) => b.id === r.benchmarkIdUsed) : undefined;
    lines.push(
      [
        r.id,
        r.origin === 'Imported' ? 'Imported' : 'Session',
        r.athleteId,
        ath?.name ?? r.athleteId,
        ath?.age ?? '',
        ath?.gender ?? '',
        r.sportUsed ?? ath?.mainSport ?? '',
        test?.name ?? r.testId,
        `v${r.testVersion}`,
        r.finalValue ?? '',
        test?.unit ?? '',
        r.leftFinal ?? '',
        r.rightFinal ?? '',
        r.benchmarkLevel ?? '',
        bm?.name ?? '',
        r.bodyMassSnapshotKg ?? '',
        r.bodyMassSnapshotNote ?? '',
        r.performedDate ?? r.publishedAt?.slice(0, 10) ?? '',
        r.performedTime ?? '',
        round?.name ?? '',
        r.endedEarly ? 'Yes' : 'No',
        r.atMaximum ? 'Yes' : 'No',
        r.notTestedReason ?? '',
        r.comment ?? '',
      ]
        .map(formatCsvCell)
        .join(',')
    );
  }
  return lines.join('\n');
}

