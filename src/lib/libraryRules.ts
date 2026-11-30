import type {
  BenchmarkBand,
  BenchmarkForm,
  BenchmarkRow,
  LibraryAgeGroup,
  LibraryBattery,
  LibraryBenchmark,
  LibraryCountingRule,
  LibrarySettings,
  LibraryTest,
  LibraryTestDirection,
  LibraryTestDomain,
  LibraryTestType,
  Role,
  RosterSport,
} from '../types/ams';
import { ROSTER_SPORTS } from '../types/ams';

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
  return (
    role === 'Admin' ||
    role === 'Performance Analyst' ||
    role === 'Biomechanist' ||
    role === 'S&C Coach' ||
    role === 'Nutritionist'
  );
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
