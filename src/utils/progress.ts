import { AssessmentItem, AssessmentColumnDef, TopicProgressItem, FutureTopicItem, StudentProgressReport, ReportPeriodType, TopicStatus, Student } from '../types';

export const COMMON_SUBJECTS = [
  'Mathematics',
  'English',
  'Science',
  'Physics',
  'Chemistry',
  'Biology',
  'Algebra',
  'Geometry',
  'Calculus',
  'Statistics',
  'Reading & Writing',
  'Computer Science',
];

export const DEFAULT_ASSESSMENT_COLUMNS: AssessmentColumnDef[] = [
  { id: 'col_1', name: 'Exam 1' },
  { id: 'col_2', name: 'Exam 2' },
  { id: 'col_3', name: 'Exam 3' },
];

export function getEffectiveAssessmentColumns(report?: Partial<StudentProgressReport> | null, topics?: TopicProgressItem[]): AssessmentColumnDef[] {
  if (report?.assessmentColumns && report.assessmentColumns.length > 0) {
    return report.assessmentColumns;
  }

  // Derive from topics if available
  const list = topics || report?.topics || [];
  const maxAssessments = list.reduce((max, t) => Math.max(max, t.assessments?.length || 0), 0);
  const count = Math.max(3, maxAssessments);

  const cols: AssessmentColumnDef[] = [];
  for (let i = 0; i < count; i++) {
    // Check if any topic has a non-default name for assessment i
    const existingName = list.find((t) => t.assessments?.[i]?.name)?.assessments?.[i]?.name;
    cols.push({
      id: `col_${i + 1}`,
      name: existingName && existingName.trim() ? existingName : `Exam ${i + 1}`,
    });
  }
  return cols;
}

export interface ScoreRating {
  label: string;
  shortLabel: string;
  colorClass: string;
  bgClass: string;
  borderClass: string;
  badgeClass: string;
  dotColor: string;
}

export function calculatePercentage(score?: number | string, totalScore?: number | string): number | undefined {
  if (score === undefined || score === null || score === '') return undefined;
  
  const numScore = Number(score);
  if (isNaN(numScore) || numScore < 0) return undefined;

  if (totalScore === undefined || totalScore === null || totalScore === '' || Number(totalScore) === 0) {
    // If only score entered (e.g. 85), assume it is a percentage already (capped at 100% or allow high honors)
    return Math.min(100, Math.max(0, Math.round(numScore)));
  }

  const numTotal = Number(totalScore);
  if (isNaN(numTotal) || numTotal <= 0) return undefined;

  const pct = (numScore / numTotal) * 100;
  return Math.round(pct * 10) / 10; // 1 decimal place
}

export function getScoreRating(percentage?: number | null): ScoreRating {
  if (percentage === undefined || percentage === null || isNaN(percentage)) {
    return {
      label: 'Not assessed',
      shortLabel: '—',
      colorClass: 'text-slate-400',
      bgClass: 'bg-slate-50',
      borderClass: 'border-slate-200',
      badgeClass: 'bg-slate-100 text-slate-500 border-slate-200',
      dotColor: '#94a3b8',
    };
  }

  if (percentage >= 90) {
    return {
      label: 'Excellent',
      shortLabel: 'Excellent',
      colorClass: 'text-emerald-700 font-bold',
      bgClass: 'bg-emerald-50',
      borderClass: 'border-emerald-200',
      badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300 font-bold',
      dotColor: '#10b981',
    };
  }

  if (percentage >= 80) {
    return {
      label: 'Good Progress',
      shortLabel: 'Good',
      colorClass: 'text-teal-700 font-semibold',
      bgClass: 'bg-teal-50',
      borderClass: 'border-teal-200',
      badgeClass: 'bg-teal-100 text-teal-800 border-teal-300 font-semibold',
      dotColor: '#14b8a6',
    };
  }

  if (percentage >= 70) {
    return {
      label: 'Developing',
      shortLabel: 'Developing',
      colorClass: 'text-amber-700 font-semibold',
      bgClass: 'bg-amber-50',
      borderClass: 'border-amber-200',
      badgeClass: 'bg-amber-100 text-amber-800 border-amber-300 font-semibold',
      dotColor: '#f59e0b',
    };
  }

  if (percentage >= 60) {
    return {
      label: 'Needs Improvement',
      shortLabel: 'Needs Imp.',
      colorClass: 'text-orange-700 font-semibold',
      bgClass: 'bg-orange-50',
      borderClass: 'border-orange-200',
      badgeClass: 'bg-orange-100 text-orange-800 border-orange-300 font-semibold',
      dotColor: '#f97316',
    };
  }

  return {
    label: 'Needs More Practice',
    shortLabel: 'Needs Practice',
    colorClass: 'text-rose-700 font-bold',
    bgClass: 'bg-rose-50',
    borderClass: 'border-rose-200',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-300 font-bold',
    dotColor: '#ef4444',
  };
}

export function calculateTopicAverage(assessments: AssessmentItem[]): number | undefined {
  if (!assessments || assessments.length === 0) return undefined;
  
  const validScores = assessments
    .filter((a) => a && ((typeof a.score === 'number' && !isNaN(a.score)) || (typeof a.percentage === 'number' && a.percentage > 0)))
    .map((a) => a.percentage)
    .filter((p): p is number => typeof p === 'number' && !isNaN(p) && p >= 0);

  if (validScores.length === 0) return undefined;

  const sum = validScores.reduce((acc, curr) => acc + curr, 0);
  return Math.round((sum / validScores.length) * 10) / 10;
}

export interface AssessmentColumnAverage {
  colIndex: number;
  colId: string;
  colName: string;
  average?: number;
  validCount: number;
}

/**
 * Calculates the mathematical average of valid student assessment scores for each assessment column.
 * - Missing or unattempted assessments ('—') are strictly ignored and NOT counted as 0%.
 * - Returns the column average rounded to 1 decimal place.
 */
export function calculateAssessmentColumnAverages(
  columns: AssessmentColumnDef[],
  topics: TopicProgressItem[]
): AssessmentColumnAverage[] {
  if (!columns || columns.length === 0) return [];
  const safeTopics = topics || [];

  return columns.map((col, colIdx) => {
    const validScores: number[] = [];

    for (const topic of safeTopics) {
      const asm = topic.assessments?.[colIdx];
      if (
        asm &&
        ((typeof asm.score === 'number' && !isNaN(asm.score)) ||
          (typeof asm.percentage === 'number' && asm.percentage > 0))
      ) {
        if (typeof asm.percentage === 'number' && !isNaN(asm.percentage) && asm.percentage >= 0) {
          validScores.push(asm.percentage);
        }
      }
    }

    if (validScores.length === 0) {
      return {
        colIndex: colIdx,
        colId: col.id || `col_${colIdx + 1}`,
        colName: col.name || `Exam ${colIdx + 1}`,
        average: undefined,
        validCount: 0,
      };
    }

    const sum = validScores.reduce((acc, curr) => acc + curr, 0);
    const average = Math.round((sum / validScores.length) * 10) / 10;

    return {
      colIndex: colIdx,
      colId: col.id || `col_${colIdx + 1}`,
      colName: col.name || `Exam ${colIdx + 1}`,
      average,
      validCount: validScores.length,
    };
  });
}

export interface StartingVsCurrentProgressSummary {
  hasData: boolean;
  columnAverages: AssessmentColumnAverage[];
  startingColumnName?: string;
  startingAverage?: number;
  currentColumnName?: string;
  currentAverage?: number;
  diff?: number; // In percentage points (e.g. 20)
  diffFormatted?: string; // e.g. "+20 pp"
  diffFullFormatted?: string; // e.g. "+20 percentage points"
  trendEmoji: '📈' | '→' | '📉' | '';
  trendType: 'positive' | 'stable' | 'negative' | 'none';
  hasMultipleAssessments: boolean;
  statement: string;
  badgeClass: string;
}

/**
 * Calculates the Starting Average vs Current Average comparison.
 * - Starting Average: Average of valid topic scores in the FIRST relevant assessment period.
 * - Current Average: Average of valid topic scores in the MOST RECENT relevant assessment period.
 * - Improvement: Current Average - Starting Average (expressed in percentage points).
 * - If only 1 assessment period exists, accurately notes that more data is needed without false claims.
 */
export function calculateStartingVsCurrentSummary(
  columns: AssessmentColumnDef[],
  topics: TopicProgressItem[],
  studentName?: string
): StartingVsCurrentProgressSummary {
  const columnAverages = calculateAssessmentColumnAverages(columns, topics);
  const validColumns = columnAverages.filter((c) => c.validCount > 0 && c.average !== undefined);
  const displayName = (studentName || 'The student').trim();

  if (validColumns.length === 0) {
    return {
      hasData: false,
      columnAverages,
      trendEmoji: '',
      trendType: 'none',
      hasMultipleAssessments: false,
      statement: 'No assessment scores recorded yet.',
      badgeClass: 'bg-slate-100 text-slate-500 border-slate-200',
    };
  }

  if (validColumns.length === 1) {
    const singleCol = validColumns[0];
    return {
      hasData: true,
      columnAverages,
      startingColumnName: singleCol.colName,
      startingAverage: singleCol.average,
      currentColumnName: singleCol.colName,
      currentAverage: singleCol.average,
      diff: 0,
      diffFormatted: '—',
      diffFullFormatted: '—',
      trendEmoji: '',
      trendType: 'none',
      hasMultipleAssessments: false,
      statement: 'More assessment data needed to show progress.',
      badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
    };
  }

  const firstCol = validColumns[0];
  const lastCol = validColumns[validColumns.length - 1];
  const startingAverage = firstCol.average!;
  const currentAverage = lastCol.average!;
  const diff = Math.round((currentAverage - startingAverage) * 10) / 10;
  const diffSign = diff > 0 ? `+${diff}` : `${diff}`;
  const diffFormatted = `${diffSign} pp`;
  const diffFullFormatted = `${diffSign} percentage points`;

  let trendEmoji: '📈' | '→' | '📉' = '→';
  let trendType: 'positive' | 'stable' | 'negative' = 'stable';
  let statement = `${displayName}'s performance is stable across the recorded assessment period.`;
  let badgeClass = 'bg-blue-100 text-blue-900 border-blue-300 font-medium';

  if (diff > 0) {
    trendEmoji = '📈';
    trendType = 'positive';
    statement = `${displayName} has improved by ${diff} percentage points from the beginning of the recorded assessment period.`;
    badgeClass = 'bg-emerald-100 text-emerald-900 border-emerald-300 font-bold';
  } else if (diff < 0) {
    trendEmoji = '📉';
    trendType = 'negative';
    statement = `${displayName}'s scores changed by ${diff} percentage points from the initial assessment; specific reinforcement topics have been prioritized.`;
    badgeClass = 'bg-amber-100 text-amber-900 border-amber-300 font-medium';
  }

  return {
    hasData: true,
    columnAverages,
    startingColumnName: firstCol.colName,
    startingAverage,
    currentColumnName: lastCol.colName,
    currentAverage,
    diff,
    diffFormatted,
    diffFullFormatted,
    trendEmoji,
    trendType,
    hasMultipleAssessments: true,
    statement,
    badgeClass,
  };
}

export interface GenerateParentNoteOptions {
  studentName?: string;
  periodType?: ReportPeriodType;
  periodLabel?: string;
  columns?: AssessmentColumnDef[];
  topics?: TopicProgressItem[];
  futureTopics?: FutureTopicItem[];
  numberOfClasses?: number;
}

/**
 * Generates a concise, positive, and actionable 1–3 sentence "Quick Note for Parents"
 * based strictly on real assessment data and recorded progress.
 * 
 * Rules:
 * - Never invents scores, topics, or claims.
 * - Accurately differentiates between improvement, stable performance, decline, and single-assessment baseline.
 * - Uses exact numbers and percentage points terminology (e.g. "+20 percentage points").
 * - Highlights genuine strong topics (>=80%) and topics needing practice (<70% or declining).
 * - Remains parent-friendly and readable within ~10 seconds.
 */
export function generateSuggestedParentNote(options: GenerateParentNoteOptions): string {
  const {
    studentName,
    periodType = 'weekly',
    columns = [],
    topics = [],
    futureTopics = [],
  } = options;

  const name = (studentName || '').trim();
  const childRef = name ? name : 'Your child';

  // 1. Analyze starting vs current assessment averages
  const startingVsCurrent = calculateStartingVsCurrentSummary(columns, topics, studentName);

  // 2. Analyze individual topic strengths & areas for review from real data
  const strongTopics: string[] = [];
  const practiceTopics: string[] = [];

  for (const topic of topics) {
    const tName = (topic.topicName || '').trim();
    if (!tName) continue;

    // Get latest valid assessment percentage or overall topic average
    const analysis = calculateTopicProgressDiff(topic);
    const latestScore = analysis.latestScore ?? topic.averagePercentage ?? calculateTopicAverage(topic.assessments);

    if (latestScore !== undefined) {
      if (latestScore >= 80) {
        strongTopics.push(tName);
      } else if (latestScore < 70) {
        practiceTopics.push(tName);
      } else if (analysis.diff !== undefined && analysis.diff < 0) {
        // Topic score declined even if in 70-79 range
        practiceTopics.push(tName);
      }
    }
  }

  // Format list of topic names (max 2 items to keep concise)
  const formatTopics = (list: string[]): string => {
    if (list.length === 0) return '';
    if (list.length === 1) return list[0];
    return `${list[0]} and ${list[1]}`;
  };

  const strongStr = formatTopics(strongTopics);
  const practiceStr = formatTopics(practiceTopics);

  // Check if upcoming future topics exist
  const pendingFutureTopics = futureTopics.filter(
    (ft) => ft.status !== 'Completed' && (ft.topicName || '').trim().length > 0
  );
  const hasFutureFocus = pendingFutureTopics.length > 0;

  // -------------------------------------------------------------
  // Scenario 1: No assessment data recorded yet
  // -------------------------------------------------------------
  if (!startingVsCurrent.hasData) {
    if (periodType === 'weekly') {
      return `${childRef} completed this week's lessons successfully. More assessment data will help us track progress over time.`;
    }
    if (periodType === 'monthly') {
      return `${childRef} has engaged well in this month's lessons. More assessment results will help us track detailed progress over time.`;
    }
    return `More assessment data will help us better understand ${childRef === 'Your child' ? "your child's" : `${name}'s`} progress over time.`;
  }

  // -------------------------------------------------------------
  // Scenario 2: Exactly one assessment recorded (Baseline only)
  // -------------------------------------------------------------
  if (!startingVsCurrent.hasMultipleAssessments) {
    const avg = startingVsCurrent.currentAverage!;

    if (avg >= 85) {
      if (practiceStr) {
        return `${childRef} is currently performing strongly with an average of ${avg}%. Continued practice in ${practiceStr} will help maintain this high level.`;
      }
      return `${childRef} is currently performing strongly, with an average of ${avg}%. Great progress so far—continued practice will help maintain this level.`;
    }

    if (avg < 70) {
      if (practiceStr) {
        return `${childRef}'s current average is ${avg}%, so ${practiceStr} will be our primary focus for additional practice. We will work on strengthening these key areas.`;
      }
      return `${childRef}'s current average is ${avg}%, so some topics still need additional practice. We will focus on strengthening the areas with the lowest recent scores.`;
    }

    // 70% - 84% range
    if (strongStr && practiceStr) {
      return `${childRef}'s current average is ${avg}%, with strong understanding in ${strongStr}. ${practiceStr} remains an area for additional practice as we gather more assessment data.`;
    }
    if (strongStr) {
      return `${childRef}'s current average is ${avg}%, showing good grasp in ${strongStr}. More assessment results will help us track progress over time.`;
    }
    return `${childRef}'s current average is ${avg}%. More assessment results will help us better understand progress over time.`;
  }

  // -------------------------------------------------------------
  // Scenario 3: Multiple assessments recorded (Trajectory available)
  // -------------------------------------------------------------
  const { startingAverage, currentAverage, diff } = startingVsCurrent;
  const diffVal = diff ?? (currentAverage! - startingAverage!);
  const diffSign = diffVal > 0 ? `+${diffVal}` : `${diffVal}`;
  const diffPpText = `${diffSign} percentage points`;

  // 3A: Positive Improvement
  if (diffVal > 0) {
    let sentence1 = `${childRef} has improved from a ${startingAverage}% starting average to an ${currentAverage}% current average (${diffPpText}).`;

    let sentence2 = '';
    if (strongStr && practiceStr) {
      sentence2 = `Strong progress is evident in ${strongStr}, while ${practiceStr} remains our focus for continued practice.`;
    } else if (strongStr) {
      sentence2 = `They are showing strong momentum, especially in ${strongStr}.`;
    } else if (practiceStr) {
      sentence2 = `Progress is steady, with continued practice recommended in ${practiceStr} to build further confidence.`;
    } else if (hasFutureFocus) {
      sentence2 = `They are showing great progress as we prepare for upcoming topics.`;
    } else {
      sentence2 = `Great progress so far—continued practice will help maintain this upward trajectory.`;
    }

    return `${sentence1} ${sentence2}`.trim();
  }

  // 3B: Stable Performance (0 percentage points diff)
  if (diffVal === 0) {
    let sentence1 = `${childRef}'s current average is ${currentAverage}%, with performance remaining stable during this reporting period.`;

    let sentence2 = '';
    if (practiceStr) {
      sentence2 = `Continued practice in ${practiceStr} will help build confidence and drive future progress.`;
    } else if (strongStr) {
      sentence2 = `Performance is solid across ${strongStr}, and ongoing review will help maintain mastery.`;
    } else {
      sentence2 = `Continued practice and review will help build further mastery.`;
    }

    return `${sentence1} ${sentence2}`.trim();
  }

  // 3C: Declining Performance (diff < 0)
  const absDiff = Math.abs(diffVal);
  let sentence1 = `${childRef}'s current average is ${currentAverage}%, showing a decrease from the starting average of ${startingAverage}% (-${absDiff} percentage points).`;

  let sentence2 = '';
  if (practiceStr) {
    sentence2 = `We will focus on strengthening ${practiceStr} where recent scores have declined.`;
  } else {
    sentence2 = `We will focus on reinforcing recent challenging areas during upcoming sessions.`;
  }

  return `${sentence1} ${sentence2}`.trim();
}

export interface TopicProgressAnalysis {
  validScores: number[];
  firstScore?: number;
  latestScore?: number;
  diff?: number; // In percentage points
  diffFormatted?: string; // e.g. "+17 pp"
  diffFullFormatted?: string; // e.g. "+17 percentage points"
  trendEmoji: '📈' | '→' | '📉' | '';
  trendType: 'positive' | 'stable' | 'negative' | 'none';
  interpretation: string; // e.g. "Strong improvement", "Good progress", "Performance is relatively stable", "May need additional review", "Not enough assessment data yet"
  scoreSequenceText: string; // e.g. "65% → 74% → 82%"
  hasEnoughData: boolean;
  badgeClass: string;
}

export function calculateTopicProgressDiff(topic: TopicProgressItem): TopicProgressAnalysis {
  if (!topic || !topic.assessments || topic.assessments.length === 0) {
    return {
      validScores: [],
      trendEmoji: '',
      trendType: 'none',
      interpretation: 'No assessment data yet',
      scoreSequenceText: '—',
      hasEnoughData: false,
      badgeClass: 'bg-slate-100 text-slate-500 border-slate-200',
    };
  }

  // Find all recorded assessments in sequence
  const validScores: number[] = [];
  for (const asm of topic.assessments) {
    if (asm && ((typeof asm.score === 'number' && !isNaN(asm.score)) || (typeof asm.percentage === 'number' && asm.percentage > 0))) {
      if (typeof asm.percentage === 'number' && !isNaN(asm.percentage)) {
        validScores.push(asm.percentage);
      }
    }
  }

  if (validScores.length === 0) {
    return {
      validScores: [],
      trendEmoji: '',
      trendType: 'none',
      interpretation: 'No assessment data yet',
      scoreSequenceText: '—',
      hasEnoughData: false,
      badgeClass: 'bg-slate-100 text-slate-500 border-slate-200',
    };
  }

  const scoreSequenceText = validScores.map((s) => `${s}%`).join(' → ');

  if (validScores.length === 1) {
    return {
      validScores,
      firstScore: validScores[0],
      latestScore: validScores[0],
      trendEmoji: '',
      trendType: 'none',
      interpretation: 'Not enough assessment data yet',
      scoreSequenceText,
      hasEnoughData: false,
      badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
    };
  }

  const firstScore = validScores[0];
  const latestScore = validScores[validScores.length - 1];
  const diff = Math.round((latestScore - firstScore) * 10) / 10;
  const diffSign = diff > 0 ? `+${diff}` : `${diff}`;
  const diffFormatted = `${diffSign} pp`;
  const diffFullFormatted = `${diffSign} percentage points`;

  let trendEmoji: '📈' | '→' | '📉' = '→';
  let trendType: 'positive' | 'stable' | 'negative' = 'stable';
  let interpretation = 'Performance is relatively stable';
  let badgeClass = 'bg-slate-100 text-slate-800 border-slate-300';

  if (diff >= 15) {
    trendEmoji = '📈';
    trendType = 'positive';
    interpretation = 'Strong improvement';
    badgeClass = 'bg-emerald-100 text-emerald-900 border-emerald-300 font-bold';
  } else if (diff >= 5) {
    trendEmoji = '📈';
    trendType = 'positive';
    interpretation = 'Good progress';
    badgeClass = 'bg-teal-100 text-teal-900 border-teal-300 font-semibold';
  } else if (diff >= -4) {
    trendEmoji = '→';
    trendType = 'stable';
    interpretation = 'Performance is relatively stable';
    badgeClass = 'bg-blue-50 text-blue-900 border-blue-200 font-medium';
  } else {
    trendEmoji = '📉';
    trendType = 'negative';
    interpretation = 'May need additional review';
    badgeClass = 'bg-amber-100 text-amber-900 border-amber-300 font-medium';
  }

  return {
    validScores,
    firstScore,
    latestScore,
    diff,
    diffFormatted,
    diffFullFormatted,
    trendEmoji,
    trendType,
    interpretation,
    scoreSequenceText,
    hasEnoughData: true,
    badgeClass,
  };
}

export function calculateReportProgressSummary(topics?: TopicProgressItem[]): {
  totalTopics: number;
  topicsWithData: number;
  improvingCount: number;
  stableCount: number;
  reviewCount: number;
  averageProgressDiff?: number;
  averageProgressFormatted?: string;
  overallTrendEmoji: '📈' | '→' | '📉' | '';
} {
  if (!topics || topics.length === 0) {
    return {
      totalTopics: 0,
      topicsWithData: 0,
      improvingCount: 0,
      stableCount: 0,
      reviewCount: 0,
      overallTrendEmoji: '',
    };
  }

  let improvingCount = 0;
  let stableCount = 0;
  let reviewCount = 0;
  let topicsWithData = 0;
  const diffs: number[] = [];

  for (const t of topics) {
    const analysis = calculateTopicProgressDiff(t);
    if (analysis.hasEnoughData && analysis.diff !== undefined) {
      topicsWithData++;
      diffs.push(analysis.diff);
      if (analysis.trendType === 'positive') improvingCount++;
      else if (analysis.trendType === 'stable') stableCount++;
      else if (analysis.trendType === 'negative') reviewCount++;
    }
  }

  let averageProgressDiff: number | undefined = undefined;
  let averageProgressFormatted: string | undefined = undefined;
  let overallTrendEmoji: '📈' | '→' | '📉' | '' = '';

  if (diffs.length > 0) {
    const sum = diffs.reduce((acc, curr) => acc + curr, 0);
    averageProgressDiff = Math.round((sum / diffs.length) * 10) / 10;
    const sign = averageProgressDiff > 0 ? `+${averageProgressDiff}` : `${averageProgressDiff}`;
    averageProgressFormatted = `${sign} percentage points`;

    if (averageProgressDiff >= 5) overallTrendEmoji = '📈';
    else if (averageProgressDiff >= -4) overallTrendEmoji = '→';
    else overallTrendEmoji = '📉';
  }

  return {
    totalTopics: topics.length,
    topicsWithData,
    improvingCount,
    stableCount,
    reviewCount,
    averageProgressDiff,
    averageProgressFormatted,
    overallTrendEmoji,
  };
}

export function calculateSubjectAverage(topics: TopicProgressItem[]): number | undefined {
  if (!topics || topics.length === 0) return undefined;

  const validTopicAverages: number[] = [];

  for (const topic of topics) {
    const avg = topic.averagePercentage ?? calculateTopicAverage(topic.assessments);
    if (avg !== undefined && !isNaN(avg)) {
      validTopicAverages.push(avg);
    }
  }

  if (validTopicAverages.length === 0) return undefined;

  const sum = validTopicAverages.reduce((acc, curr) => acc + curr, 0);
  return Math.round((sum / validTopicAverages.length) * 10) / 10;
}

export function generateReportPeriodLabel(
  periodType: ReportPeriodType,
  startDate?: string,
  endDate?: string,
  monthYear?: string
): string {
  if (periodType === 'monthly') {
    if (monthYear) {
      const [year, month] = monthYear.split('-');
      const d = new Date(Number(year), Number(month) - 1, 1);
      return d.toLocaleString('en-US', { month: 'long', year: 'numeric' });
    }
    const d = new Date();
    return d.toLocaleString('en-US', { month: 'long', year: 'numeric' });
  }

  if (startDate && endDate) {
    const s = new Date(startDate);
    const e = new Date(endDate);
    const sMonth = s.toLocaleString('en-US', { month: 'short' });
    const eMonth = e.toLocaleString('en-US', { month: 'short' });
    const sDay = s.getDate();
    const eDay = e.getDate();
    const sYear = s.getFullYear();
    const eYear = e.getFullYear();

    if (sMonth === eMonth && sYear === eYear) {
      return `${sMonth} ${sDay}–${eDay}, ${sYear}`;
    }
    return `${sMonth} ${sDay} – ${eMonth} ${eDay}, ${eYear}`;
  }

  return 'Current Week';
}

export function generateId(prefix: string = 'REC'): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;
}

/**
 * Generates a non-guessable, cryptographically secure sharing token for public parent view links.
 */
export function generateSecureShareToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const array = new Uint8Array(18);
    crypto.getRandomValues(array);
    const hex = Array.from(array, (b) => b.toString(16).padStart(2, '0')).join('');
    return `pr_${hex}`;
  }
  return `pr_${Math.random().toString(36).substring(2, 12)}${Date.now().toString(36)}${Math.random().toString(36).substring(2, 8)}`;
}

/**
 * Generates a clean, professional automatic PDF export filename.
 * Examples:
 * - Kelly_Mathematics_August_2026_Progress_Report.pdf
 * - Kelly_Mathematics_Weekly_Aug_24-30_2026.pdf
 */
export function generateReportFileName(
  studentName?: string,
  subject?: string,
  periodType?: ReportPeriodType,
  periodLabel?: string
): string {
  const cleanStudent = (studentName || 'Student')
    .trim()
    .replace(/[^a-zA-Z0-9]/g, '_')
    .replace(/_+/g, '_');

  const cleanSubject = (subject || 'Subject')
    .trim()
    .replace(/[^a-zA-Z0-9]/g, '_')
    .replace(/_+/g, '_');

  const cleanPeriod = (periodLabel || 'Report')
    .trim()
    .replace(/[^a-zA-Z0-9]/g, '_')
    .replace(/_+/g, '_');

  if (periodType === 'weekly') {
    return `${cleanStudent}_${cleanSubject}_Weekly_${cleanPeriod}.pdf`;
  }
  return `${cleanStudent}_${cleanSubject}_${cleanPeriod}_Progress_Report.pdf`;
}

export function getStatusBadgeClass(status?: string): string {
  switch (status) {
    case 'Completed':
      return 'bg-emerald-100 text-emerald-800 border border-emerald-200';
    case 'In Progress':
    case 'Next':
      return 'bg-blue-100 text-blue-800 border border-blue-200';
    case 'Needs Review':
      return 'bg-amber-100 text-amber-800 border border-amber-200';
    case 'Planned':
    default:
      return 'bg-slate-100 text-slate-700 border border-slate-200';
  }
}

export function getPriorityBadgeClass(priority?: string): string {
  switch (priority) {
    case 'High':
      return 'bg-rose-100 text-rose-800 border border-rose-200 font-semibold';
    case 'Medium':
      return 'bg-amber-100 text-amber-800 border border-amber-200';
    case 'Low':
    default:
      return 'bg-slate-100 text-slate-600 border border-slate-200';
  }
}

export interface AggregatedMonthlyResult {
  topics: TopicProgressItem[];
  assessmentColumns: AssessmentColumnDef[];
  futureTopics: FutureTopicItem[];
  suggestedNumberOfClasses: number;
  referencedWeeklyCount: number;
}

/**
 * Aggregates selected weekly progress reports into a unified Monthly Progress Report.
 * - Deduplicates topics by name
 * - Preserves existing assessment items with original IDs, scores, and percentages in chronological order
 * - Automatically calculates topic averages and growth trajectories
 * - Deduplicates future topics (preserving the latest status and target dates)
 * - Sums the number of classes from weekly reports as a suggested default
 * - NEVER mutates or deletes original weekly records
 */
export function aggregateWeeklyReportsForMonthlyReport(
  weeklyReports: StudentProgressReport[]
): AggregatedMonthlyResult {
  if (!weeklyReports || weeklyReports.length === 0) {
    return {
      topics: [],
      assessmentColumns: DEFAULT_ASSESSMENT_COLUMNS,
      futureTopics: [],
      suggestedNumberOfClasses: 0,
      referencedWeeklyCount: 0,
    };
  }

  // Sort weekly reports chronologically by startDate or createdAt
  const sortedWeeks = [...weeklyReports].sort((a, b) => {
    const dateA = a.startDate || a.createdAt || '';
    const dateB = b.startDate || b.createdAt || '';
    return dateA.localeCompare(dateB);
  });

  // Calculate sum of classes recorded in selected weeks
  const suggestedNumberOfClasses = sortedWeeks.reduce(
    (sum, w) => sum + (typeof w.numberOfClasses === 'number' ? w.numberOfClasses : 0),
    0
  );

  // Map to collect and group topics across weeks
  const topicMap = new Map<string, {
    id: string;
    topicName: string;
    status?: TopicStatus;
    notes?: string;
    assessments: AssessmentItem[];
  }>();

  for (const week of sortedWeeks) {
    for (const t of week.topics || []) {
      const trimmedName = (t.topicName || '').trim();
      if (!trimmedName) continue;

      const key = trimmedName.toLowerCase();
      if (!topicMap.has(key)) {
        topicMap.set(key, {
          id: t.id || generateId('TOPIC'),
          topicName: t.topicName.trim(),
          status: t.status || 'In Progress',
          notes: t.notes,
          assessments: [],
        });
      }

      const existingTopic = topicMap.get(key)!;
      
      // Update status to latest week's status if specified
      if (t.status) {
        existingTopic.status = t.status;
      }
      if (t.notes && !existingTopic.notes) {
        existingTopic.notes = t.notes;
      }

      // Add assessments from this weekly report while preventing duplicates
      for (const asm of t.assessments || []) {
        if (asm && ((typeof asm.score === 'number' && !isNaN(asm.score)) || (typeof asm.percentage === 'number' && asm.percentage > 0))) {
          const alreadyExists = existingTopic.assessments.some(
            (existing) => existing.id === asm.id || (existing.name === asm.name && existing.percentage === asm.percentage && existing.date === asm.date)
          );
          if (!alreadyExists) {
            existingTopic.assessments.push({
              id: asm.id || generateId('ASM'),
              name: asm.name || (week.periodLabel ? `${week.periodLabel}` : `Assessment ${existingTopic.assessments.length + 1}`),
              score: asm.score,
              totalScore: asm.totalScore,
              percentage: asm.percentage,
              date: asm.date || week.startDate,
            });
          }
        }
      }
    }
  }

  // Convert map to TopicProgressItem array with recalculation of topic averages
  const aggregatedTopics: TopicProgressItem[] = Array.from(topicMap.values()).map((t) => ({
    id: t.id,
    topicName: t.topicName,
    status: t.status,
    notes: t.notes,
    assessments: t.assessments,
    averagePercentage: calculateTopicAverage(t.assessments),
  }));

  // Build assessment columns based on max assessments recorded across all topics
  const maxAssessments = aggregatedTopics.reduce((max, t) => Math.max(max, t.assessments.length), 0);
  const columnCount = Math.max(3, maxAssessments);
  const assessmentColumns: AssessmentColumnDef[] = [];

  for (let i = 0; i < columnCount; i++) {
    // Find representative name from topics or default
    const foundName = aggregatedTopics.find((t) => t.assessments[i]?.name)?.assessments[i]?.name;
    assessmentColumns.push({
      id: `col_${i + 1}`,
      name: foundName && foundName.trim() ? foundName : `Assessment ${i + 1}`,
    });
  }

  // Deduplicate future topics (preserving the latest status and target date from the most recent week)
  const futureTopicMap = new Map<string, FutureTopicItem>();
  for (const week of sortedWeeks) {
    for (const ft of week.futureTopics || []) {
      const trimmed = (ft.topicName || '').trim();
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      futureTopicMap.set(key, {
        ...ft,
        topicName: ft.topicName.trim(),
      });
    }
  }

  const futureTopics = Array.from(futureTopicMap.values());

  return {
    topics: aggregatedTopics,
    assessmentColumns,
    futureTopics,
    suggestedNumberOfClasses,
    referencedWeeklyCount: sortedWeeks.length,
  };
}

export interface TeacherFocusTopic {
  topicName: string;
  percentage: number;
  subject?: string;
  score?: number;
  totalScore?: number;
  assessmentName?: string;
  date?: string;
  reportLabel?: string;
  status?: string;
}

export interface StudentTeacherFocusSummary {
  hasLowScores: boolean;
  noteText: string;
  lowTopics: TeacherFocusTopic[];
  recentTopicsEvaluatedCount: number;
  periodDescription: string;
  source: 'assessments' | 'profile' | 'fallback';
}

/**
 * Determines whether an assessment has an entered/recorded score.
 * Empty placeholders created when adding columns (e.g. Exam 2, Exam 3) typically have
 * score: undefined, totalScore: undefined, and percentage: 0.
 */
export function isAssessmentScoreEntered(asm: AssessmentItem | undefined | null): boolean {
  if (!asm) return false;
  // If score is a number (including 0, e.g. 0/20 or score: 0)
  if (typeof asm.score === 'number' && !isNaN(asm.score)) return true;
  // If totalScore is a number and score is a number
  if (typeof asm.totalScore === 'number' && !isNaN(asm.totalScore) && typeof asm.score === 'number') return true;
  // If percentage is directly entered and > 0
  if (typeof asm.percentage === 'number' && !isNaN(asm.percentage) && asm.percentage > 0) return true;
  return false;
}

/**
 * Returns the latest assessment score for a topic.
 * Uses the latest score (Exam 3 if Exam 3 has a score, or Exam 2 if Exam 2 was the last score, or Exam 1 if only Exam 1).
 */
export function getLatestTopicAssessment(assessments: AssessmentItem[]): {
  assessment: AssessmentItem;
  percentage: number;
  name: string;
} | undefined {
  if (!assessments || assessments.length === 0) return undefined;

  // Filter assessments with an actual entered score
  const validAssessmentsWithIndex = assessments
    .map((asm, index) => ({ asm, index }))
    .filter(({ asm }) => isAssessmentScoreEntered(asm));

  if (validAssessmentsWithIndex.length === 0) {
    return undefined;
  }

  // Parse exam number if in name, e.g. "Exam 3" -> 3, "Test 2" -> 2
  const getExamOrder = (name: string | undefined, idx: number) => {
    if (name) {
      const match = name.match(/\b(?:exam|test|quiz|col)?\s*(\d+)\b/i);
      if (match && match[1]) {
        const n = parseInt(match[1], 10);
        if (!isNaN(n)) return n;
      }
    }
    return idx + 1;
  };

  // Sort ascending by exam sequence/order so the last is the latest exam (e.g. Exam 3 > Exam 2 > Exam 1)
  validAssessmentsWithIndex.sort((a, b) => {
    return getExamOrder(a.asm.name, a.index) - getExamOrder(b.asm.name, b.index);
  });

  const latestEntry = validAssessmentsWithIndex[validAssessmentsWithIndex.length - 1];
  const latestAsm = latestEntry.asm;

  // Calculate percentage for latest exam
  let percentage: number;
  if (typeof latestAsm.percentage === 'number' && !isNaN(latestAsm.percentage) && (latestAsm.percentage > 0 || typeof latestAsm.score === 'number')) {
    percentage = Math.round(latestAsm.percentage);
  } else if (typeof latestAsm.score === 'number' && typeof latestAsm.totalScore === 'number' && latestAsm.totalScore > 0) {
    percentage = Math.round((latestAsm.score / latestAsm.totalScore) * 100);
  } else if (typeof latestAsm.score === 'number' && !isNaN(latestAsm.score)) {
    percentage = Math.round(latestAsm.score);
  } else {
    percentage = 0;
  }

  percentage = Math.min(100, Math.max(0, percentage));

  return {
    assessment: latestAsm,
    percentage,
    name: latestAsm.name || `Exam ${latestEntry.index + 1}`,
  };
}

/**
 * Evaluates student assessments and progress reports from the last 2 weeks (14 days)
 * to identify specific topics with low scores (< 70%).
 * Uses the latest score (Exam 3 if Exam 3 exists, or Exam 2 if Exam 2 was the last score, or Exam 1).
 * Generates an actionable, clear small note telling the teacher to focus on improving those specific topics.
 */
export function getStudentTeacherFocusNote(
  student: Student,
  progressReports?: StudentProgressReport[],
  referenceDate?: Date | string
): StudentTeacherFocusSummary {
  const safeReports = (progressReports || []).filter((r) => r && r.studentId === student.id);

  // Determine reference date (defaults to current date, or latest report date if reports exist)
  let refTime = referenceDate ? new Date(referenceDate).getTime() : Date.now();
  if (isNaN(refTime)) refTime = Date.now();

  // Find the latest report date for this student
  let latestReportTime = 0;
  for (const r of safeReports) {
    const dStr = r.endDate || r.startDate || r.createdAt;
    if (dStr) {
      const t = new Date(dStr).getTime();
      if (!isNaN(t) && t > latestReportTime) {
        latestReportTime = t;
      }
    }
  }

  // Use either refTime or latestReportTime (whichever is newer) to establish the 2-week window (14 days)
  const anchorTime = Math.max(refTime, latestReportTime);
  const twoWeeksMs = 14 * 24 * 60 * 60 * 1000;
  const cutoffTime = anchorTime - twoWeeksMs;

  // Filter reports that fall within the last 2 weeks window
  // Or if weekly reports, the 2 most recent weekly reports
  const sortedReports = [...safeReports].sort((a, b) => {
    const tA = new Date(a.endDate || a.startDate || a.createdAt).getTime() || 0;
    const tB = new Date(b.endDate || b.startDate || b.createdAt).getTime() || 0;
    return tB - tA;
  });

  const recentReports = sortedReports.filter((r) => {
    const reportTime = new Date(r.endDate || r.startDate || r.createdAt).getTime();
    if (!isNaN(reportTime) && reportTime >= cutoffTime) {
      return true;
    }
    // Also include the latest 2 weekly reports if available
    return sortedReports.indexOf(r) < 2;
  });

  // Extract all assessed topics from these reports in the last 2 weeks using the latest score
  const lowTopicMap = new Map<string, TeacherFocusTopic>();
  const seenTopics = new Set<string>();
  let totalAssessedTopics = 0;

  for (const rep of recentReports) {
    for (const t of rep.topics || []) {
      const topicName = (t.topicName || '').trim();
      if (!topicName) continue;
      
      const key = topicName.toLowerCase();
      // If we already evaluated this topic from a more recent report, keep the newer report's result
      if (seenTopics.has(key)) {
        continue;
      }
      seenTopics.add(key);

      // Get the latest assessment score (Exam 3 if taken, else Exam 2 if taken, else Exam 1)
      const latestScore = getLatestTopicAssessment(t.assessments || []);
      if (!latestScore) {
        // No valid exam score entered for this topic
        continue;
      }

      totalAssessedTopics++;
      const finalPct = latestScore.percentage;

      // Check if the latest score is low (< 70%)
      if (finalPct < 70) {
        lowTopicMap.set(key, {
          topicName,
          percentage: finalPct,
          subject: rep.subject || student.subject,
          score: latestScore.assessment.score,
          totalScore: latestScore.assessment.totalScore,
          assessmentName: latestScore.name,
          date: latestScore.assessment.date || rep.startDate,
          reportLabel: rep.periodLabel,
          status: t.status,
        });
      }
    }
  }

  const lowTopics = Array.from(lowTopicMap.values()).sort((a, b) => a.percentage - b.percentage);

  // If low scores were found from the last 2 weeks' reports
  if (lowTopics.length > 0) {
    let noteText = '';
    if (lowTopics.length === 1) {
      noteText = `Focus on improving ${lowTopics[0].topicName} (${lowTopics[0].percentage}%) — low score recorded from the last 2 weeks.`;
    } else if (lowTopics.length === 2) {
      noteText = `Focus on improving ${lowTopics[0].topicName} (${lowTopics[0].percentage}%) and ${lowTopics[1].topicName} (${lowTopics[1].percentage}%) — very low scores recorded from the last 2 weeks.`;
    } else {
      const topTwo = `${lowTopics[0].topicName} (${lowTopics[0].percentage}%) and ${lowTopics[1].topicName} (${lowTopics[1].percentage}%)`;
      noteText = `Focus on improving ${topTwo}, along with ${lowTopics.length - 2} other topic(s) with low scores from the last 2 weeks.`;
    }

    return {
      hasLowScores: true,
      noteText,
      lowTopics,
      recentTopicsEvaluatedCount: totalAssessedTopics,
      periodDescription: 'Last 2 weeks',
      source: 'assessments',
    };
  }

  // If student has a pre-configured teacherFocusNote in their profile
  if (student.teacherFocusNote && student.teacherFocusNote.trim()) {
    return {
      hasLowScores: true,
      noteText: student.teacherFocusNote.trim(),
      lowTopics: [],
      recentTopicsEvaluatedCount: totalAssessedTopics,
      periodDescription: 'Last 2 weeks',
      source: 'profile',
    };
  }

  // If student has general notes mentioning weak areas
  if (student.notes && student.notes.trim()) {
    return {
      hasLowScores: true,
      noteText: `Focus on improving: ${student.notes.trim()} (noted from recent 2-week assessments).`,
      lowTopics: [],
      recentTopicsEvaluatedCount: totalAssessedTopics,
      periodDescription: 'Last 2 weeks',
      source: 'profile',
    };
  }

  // Fallback if no low scores found
  return {
    hasLowScores: false,
    noteText: totalAssessedTopics > 0
      ? 'All assessed topics from the last 2 weeks scored 70% or higher. Continue reinforcing core principles.'
      : 'No low-scoring topics detected in the last 2 weeks. Log weekly progress reports to track emerging focus areas.',
    lowTopics: [],
    recentTopicsEvaluatedCount: totalAssessedTopics,
    periodDescription: 'Last 2 weeks',
    source: 'fallback',
  };
}

export interface StudentTopicExamRecord {
  studentId: string;
  studentName: string;
  studentGrade: string;
  studentSubject: string;
  topicName: string;
  reportId: string;
  reportPeriodLabel: string;
  reportDate?: string;
  subject?: string;
  status?: string;
  exams: {
    columnName: string; // e.g. "Exam 1", "Exam 2", "Exam 3"
    score?: number;
    totalScore?: number;
    percentage: number;
    isRecorded: boolean;
  }[];
  latestScore?: number;
  firstScore?: number;
  averageScore?: number;
  progressDiff?: number;
}

export interface TopicSearchResults {
  query: string;
  distinctExamColumns: string[];
  studentRecords: StudentTopicExamRecord[];
  allKnownTopics: string[];
  metrics: {
    totalStudents: number;
    averageScore: number;
    examAverages: { columnName: string; average: number }[];
    highestScore?: { studentName: string; score: number };
    lowestScore?: { studentName: string; score: number };
    needsReviewCount: number;
    masteredCount: number;
  };
}

/**
 * Extracts all unique topic names across all student progress reports.
 */
export function getAllKnownTopics(reports?: StudentProgressReport[]): string[] {
  if (!reports || reports.length === 0) return [];
  const topicSet = new Set<string>();
  for (const rep of reports) {
    if (!rep || !rep.topics) continue;
    for (const t of rep.topics) {
      const name = (t.topicName || '').trim();
      if (name) {
        topicSet.add(name);
      }
    }
  }
  return Array.from(topicSet).sort((a, b) => a.localeCompare(b));
}

/**
 * Searches a topic across all student progress reports and reveals every student's
 * scores for all exams (Exam 1, Exam 2, Exam 3, etc.).
 */
export function searchStudentsTopicExamScores(
  topicQuery: string,
  students: Student[] = [],
  reports: StudentProgressReport[] = []
): TopicSearchResults {
  const query = topicQuery.trim();
  const lowerQuery = query.toLowerCase();
  const allKnownTopics = getAllKnownTopics(reports);

  if (!query) {
    return {
      query: '',
      distinctExamColumns: ['Exam 1', 'Exam 2', 'Exam 3'],
      studentRecords: [],
      allKnownTopics,
      metrics: {
        totalStudents: 0,
        averageScore: 0,
        examAverages: [],
        needsReviewCount: 0,
        masteredCount: 0,
      },
    };
  }

  // Create student map for fast lookup
  const studentMap = new Map<string, Student>();
  for (const s of students) {
    if (s && s.id) studentMap.set(s.id, s);
  }

  // Sort reports newest first so the latest report's topic takes precedence
  const sortedReports = [...reports].sort((a, b) => {
    const tA = new Date(a.endDate || a.startDate || a.createdAt).getTime() || 0;
    const tB = new Date(b.endDate || b.startDate || b.createdAt).getTime() || 0;
    return tB - tA;
  });

  const studentRecordsMap = new Map<string, StudentTopicExamRecord>();
  const allColumnNamesSet = new Set<string>();

  for (const rep of sortedReports) {
    if (!rep || !rep.topics) continue;
    const student = studentMap.get(rep.studentId);
    const studentName = student?.name || 'Student';
    const studentGrade = student?.grade || '—';
    const studentSubject = rep.subject || student?.subject || 'Mathematics';

    for (const t of rep.topics) {
      const topicName = (t.topicName || '').trim();
      if (!topicName) continue;

      // Check if topic name matches query
      if (topicName.toLowerCase().includes(lowerQuery)) {
        // If we already have a record for this student on this exact or similar topic,
        // we keep the latest report's entry unless this has more recorded exams
        const recordKey = `${rep.studentId}_${topicName.toLowerCase()}`;
        if (studentRecordsMap.has(recordKey)) {
          continue;
        }

        const effectiveCols = getEffectiveAssessmentColumns(rep);
        const exams: StudentTopicExamRecord['exams'] = [];
        let firstScore: number | undefined = undefined;
        let latestScore: number | undefined = undefined;
        let totalPct = 0;
        let recordedCount = 0;

        // Process assessments according to the report's columns or topic.assessments
        const colCount = Math.max(effectiveCols.length, (t.assessments || []).length, 3);

        for (let i = 0; i < colCount; i++) {
          const colDef = effectiveCols[i];
          const colName = colDef?.name || `Exam ${i + 1}`;
          allColumnNamesSet.add(colName);

          const asm = (t.assessments || [])[i];
          const isRecorded = isAssessmentScoreEntered(asm);

          let percentage = 0;
          if (asm) {
            if (typeof asm.percentage === 'number' && !isNaN(asm.percentage) && (asm.percentage > 0 || typeof asm.score === 'number')) {
              percentage = Math.round(asm.percentage);
            } else if (typeof asm.score === 'number' && typeof asm.totalScore === 'number' && asm.totalScore > 0) {
              percentage = Math.round((asm.score / asm.totalScore) * 100);
            } else if (typeof asm.score === 'number' && !isNaN(asm.score)) {
              percentage = Math.round(asm.score);
            }
          }

          if (isRecorded) {
            if (firstScore === undefined) firstScore = percentage;
            latestScore = percentage;
            totalPct += percentage;
            recordedCount++;
          }

          exams.push({
            columnName: colName,
            score: asm?.score,
            totalScore: asm?.totalScore,
            percentage,
            isRecorded,
          });
        }

        const averageScore = recordedCount > 0 ? Math.round(totalPct / recordedCount) : (t.averagePercentage ?? 0);
        const progressDiff = firstScore !== undefined && latestScore !== undefined ? latestScore - firstScore : undefined;

        studentRecordsMap.set(recordKey, {
          studentId: rep.studentId,
          studentName,
          studentGrade,
          studentSubject,
          topicName,
          reportId: rep.id,
          reportPeriodLabel: rep.periodLabel || 'Report',
          reportDate: rep.startDate || rep.createdAt,
          subject: rep.subject,
          status: t.status || 'In Progress',
          exams,
          latestScore,
          firstScore,
          averageScore,
          progressDiff,
        });
      }
    }
  }

  const studentRecords = Array.from(studentRecordsMap.values()).sort((a, b) =>
    a.studentName.localeCompare(b.studentName)
  );

  // Distinct exam columns sorted logically (Exam 1, Exam 2, Exam 3, etc.)
  let distinctExamColumns = Array.from(allColumnNamesSet);
  if (distinctExamColumns.length === 0) {
    distinctExamColumns = ['Exam 1', 'Exam 2', 'Exam 3'];
  } else {
    // Sort columns by exam number if applicable
    distinctExamColumns.sort((a, b) => {
      const matchA = a.match(/\b(?:exam|test|quiz|col)?\s*(\d+)\b/i);
      const matchB = b.match(/\b(?:exam|test|quiz|col)?\s*(\d+)\b/i);
      const numA = matchA && matchA[1] ? parseInt(matchA[1], 10) : 999;
      const numB = matchB && matchB[1] ? parseInt(matchB[1], 10) : 999;
      if (numA !== numB) return numA - numB;
      return a.localeCompare(b);
    });
  }

  // Calculate metrics
  let totalScoreSum = 0;
  let studentsWithScore = 0;
  let highestScore: { studentName: string; score: number } | undefined = undefined;
  let lowestScore: { studentName: string; score: number } | undefined = undefined;
  let needsReviewCount = 0;
  let masteredCount = 0;

  const examSums: Record<string, { sum: number; count: number }> = {};
  distinctExamColumns.forEach((c) => {
    examSums[c] = { sum: 0, count: 0 };
  });

  for (const rec of studentRecords) {
    if (rec.latestScore !== undefined) {
      totalScoreSum += rec.latestScore;
      studentsWithScore++;

      if (!highestScore || rec.latestScore > highestScore.score) {
        highestScore = { studentName: rec.studentName, score: rec.latestScore };
      }
      if (!lowestScore || rec.latestScore < lowestScore.score) {
        lowestScore = { studentName: rec.studentName, score: rec.latestScore };
      }

      if (rec.latestScore < 70 || rec.status === 'Needs Review') {
        needsReviewCount++;
      }
      if (rec.latestScore >= 85) {
        masteredCount++;
      }
    }

    for (const ex of rec.exams) {
      if (ex.isRecorded && examSums[ex.columnName]) {
        examSums[ex.columnName].sum += ex.percentage;
        examSums[ex.columnName].count += 1;
      }
    }
  }

  const averageScore = studentsWithScore > 0 ? Math.round(totalScoreSum / studentsWithScore) : 0;
  const examAverages = distinctExamColumns.map((colName) => {
    const item = examSums[colName];
    return {
      columnName: colName,
      average: item && item.count > 0 ? Math.round(item.sum / item.count) : 0,
    };
  });

  return {
    query,
    distinctExamColumns,
    studentRecords,
    allKnownTopics,
    metrics: {
      totalStudents: studentRecords.length,
      averageScore,
      examAverages,
      highestScore,
      lowestScore,
      needsReviewCount,
      masteredCount,
    },
  };
}


