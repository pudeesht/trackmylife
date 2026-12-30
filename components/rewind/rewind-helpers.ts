import {
  bedtimeToLatenessMinutes,
  getStreakStats,
  latenessToClockLabel,
} from "../dashboard/dashboard-helpers";
import type { DailyEntry, MetricDefinition, MetricValue } from "@/components/dashboard/dashboard-types";

// ---------------------------------------------------------------------------
// Year in Rewind
//
// A once-a-year look back, built entirely from data the dashboard has already
// loaded - nothing is stored and nothing is shared. These helpers turn a year
// of entries into plain numbers; YearRewind.tsx decides how to show them.
// Months and weekdays come back as indexes so the component formats them in
// the viewer's locale (and tests don't depend on one).

/** Fewer logged days than this and there is not enough to look back on. */
export const REWIND_MIN_DAYS = 7;

/** Minimum days for a month or weekday to compete for "best" / "toughest". */
const MIN_DAYS_PER_BUCKET = 3;

/** Minimum logged values before bedtime / Instagram / a custom metric gets a mention. */
const MIN_HABIT_DAYS = 5;

/**
 * Which year is being rewound on `today`, or null outside the rewind season.
 * December looks back at the year that is ending; January at the one that
 * just ended, so people who only open the app after New Year still get it.
 */
export function getRewindYear(today = new Date()): number | null {
  const month = today.getMonth();
  if (month === 11) return today.getFullYear();
  if (month === 0) return today.getFullYear() - 1;
  return null;
}

export type RewindMonth = { monthIndex: number; average: number | null; count: number };

export type RewindWeekday = { weekday: number; average: number | null; count: number };

export type RewindDay = { entry_date: string; score: number; note: string | null };

export type RewindHabit = { key: string; label: string; headline: string; detail: string };

export type RewindData = {
  year: number;
  /** Days of the year that had already happened, the denominator for daysLogged. */
  daysElapsed: number;
  daysLogged: number;
  bestStreak: number;
  average: number;
  mostCommonScore: number;
  greenDays: number;
  perfectDays: number;
  notesWritten: number;
  /** How many days got each score: index 0 is score 1, index 9 is score 10. */
  scoreCounts: number[];
  months: RewindMonth[];
  bestMonth: RewindMonth | null;
  toughestMonth: RewindMonth | null;
  /** Every day that got the year's top score - days with a note first, then by date. */
  bestDays: RewindDay[];
  /** Every day that got the year's lowest score; empty when every day scored the same. */
  toughestDays: RewindDay[];
  weekdays: RewindWeekday[];
  bestWeekday: { weekday: number; average: number } | null;
  /** Second-half average minus first-half average; null without enough of both. */
  halfDelta: { firstHalf: number; secondHalf: number } | null;
  habits: RewindHabit[];
};

function dayOfYear(date: Date): number {
  const start = new Date(date.getFullYear(), 0, 1);
  const current = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.round((current.getTime() - start.getTime()) / 86_400_000) + 1;
}

function daysInYear(year: number): number {
  return new Date(year, 1, 29).getMonth() === 1 ? 366 : 365;
}

function average(values: number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function round(value: number, digits = 1): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function toRewindDay(entry: DailyEntry): RewindDay {
  return { entry_date: entry.entry_date, score: entry.score, note: entry.note };
}

function hasNote(entry: DailyEntry): boolean {
  return Boolean(entry.note && entry.note.trim());
}

// All days with exactly this score. Days with a note come first (there is
// more to look back on), then earliest first.
function daysWithScore(entries: DailyEntry[], score: number): RewindDay[] {
  return entries
    .filter((entry) => entry.score === score)
    .sort((a, b) => Number(hasNote(b)) - Number(hasNote(a)) || a.entry_date.localeCompare(b.entry_date))
    .map(toRewindDay);
}

function formatTotal(value: number): string {
  const rounded = round(value, 1);
  return Number.isInteger(rounded) ? rounded.toLocaleString() : rounded.toFixed(1);
}

function formatHours(minutes: number): string {
  const hours = minutes / 60;
  return hours >= 10 ? `${Math.round(hours).toLocaleString()} hours` : `${round(hours, 1)} hours`;
}

function buildHabits(
  yearEntries: DailyEntry[],
  metricDefs: MetricDefinition[],
  metricValues: MetricValue[],
  year: number
): RewindHabit[] {
  const habits: RewindHabit[] = [];

  const lateness = yearEntries
    .map((entry) => bedtimeToLatenessMinutes(entry.bedtime))
    .filter((value): value is number => value != null);
  if (lateness.length >= MIN_HABIT_DAYS) {
    habits.push({
      key: "bedtime",
      label: "Bedtime",
      headline: latenessToClockLabel(Math.round(average(lateness))),
      detail: `your average bedtime over ${lateness.length} nights`,
    });
  }

  const instagram = yearEntries
    .map((entry) => entry.instagram_minutes)
    .filter((value): value is number => value != null);
  if (instagram.length >= MIN_HABIT_DAYS) {
    const total = instagram.reduce((sum, value) => sum + value, 0);
    habits.push({
      key: "instagram",
      label: "Instagram",
      headline: formatHours(total),
      detail: `about ${Math.round(total / instagram.length)} min a day across ${instagram.length} logged days`,
    });
  }

  const prefix = `${year}-`;
  for (const def of metricDefs) {
    const values = metricValues
      .filter((value) => value.metric_id === def.id && value.entry_date.startsWith(prefix))
      .map((value) => Number(value.value));
    if (values.length < MIN_HABIT_DAYS) continue;

    const total = values.reduce((sum, value) => sum + value, 0);
    const unit = def.unit?.trim();
    habits.push({
      key: `metric-${def.id}`,
      label: def.name,
      headline: def.kind === "duration" ? formatHours(total) : `${formatTotal(total)}${unit ? ` ${unit}` : ""}`,
      detail: `in total across ${values.length} days`,
    });
  }

  return habits;
}

/**
 * Everything the rewind shows for `year`, or null when fewer than
 * REWIND_MIN_DAYS days were logged in it. `entries` may span several years;
 * only `year`'s are used.
 */
export function buildRewind(
  entries: DailyEntry[],
  year: number,
  today = new Date(),
  metricDefs: MetricDefinition[] = [],
  metricValues: MetricValue[] = []
): RewindData | null {
  const prefix = `${year}-`;
  const yearEntries = entries.filter((entry) => entry.entry_date.startsWith(prefix));
  if (yearEntries.length < REWIND_MIN_DAYS) return null;

  const scores = yearEntries.map((entry) => entry.score);

  const scoreCounts = Array.from({ length: 10 }, () => 0);
  for (const score of scores) scoreCounts[score - 1] += 1;
  // Most frequent score; a tie goes to the higher score.
  let mostCommonScore = 10;
  for (let score = 10; score >= 1; score -= 1) {
    if (scoreCounts[score - 1] > scoreCounts[mostCommonScore - 1]) mostCommonScore = score;
  }

  const months: RewindMonth[] = Array.from({ length: 12 }, (_, monthIndex) => {
    const monthScores = yearEntries
      .filter((entry) => Number(entry.entry_date.slice(5, 7)) - 1 === monthIndex)
      .map((entry) => entry.score);
    return {
      monthIndex,
      average: monthScores.length ? round(average(monthScores), 2) : null,
      count: monthScores.length,
    };
  });
  const rankedMonths = months
    .filter((month) => month.count >= MIN_DAYS_PER_BUCKET)
    .sort((a, b) => (b.average ?? 0) - (a.average ?? 0) || a.monthIndex - b.monthIndex);
  const bestMonth = rankedMonths[0] ?? null;
  const lowestMonth = rankedMonths.length > 1 ? rankedMonths[rankedMonths.length - 1] : null;
  const toughestMonth = lowestMonth && lowestMonth.average !== bestMonth?.average ? lowestMonth : null;

  const weekdayScores: number[][] = Array.from({ length: 7 }, () => []);
  for (const entry of yearEntries) {
    const [y, m, d] = entry.entry_date.split("-").map(Number);
    weekdayScores[new Date(y, m - 1, d).getDay()].push(entry.score);
  }
  const weekdays: RewindWeekday[] = weekdayScores.map((list, weekday) => ({
    weekday,
    average: list.length ? round(average(list), 2) : null,
    count: list.length,
  }));
  const bestWeekday =
    weekdays
      .filter((item) => item.count >= MIN_DAYS_PER_BUCKET)
      .sort((a, b) => (b.average ?? 0) - (a.average ?? 0) || a.weekday - b.weekday)
      .map(({ weekday, average: avg }) => ({ weekday, average: avg ?? 0 }))[0] ?? null;

  const firstHalf = yearEntries.filter((entry) => entry.entry_date.slice(5) < "07-01").map((entry) => entry.score);
  const secondHalf = yearEntries.filter((entry) => entry.entry_date.slice(5) >= "07-01").map((entry) => entry.score);
  const halfDelta =
    firstHalf.length >= REWIND_MIN_DAYS && secondHalf.length >= REWIND_MIN_DAYS
      ? { firstHalf: round(average(firstHalf), 2), secondHalf: round(average(secondHalf), 2) }
      : null;

  const topScore = Math.max(...scores);
  const lowScore = Math.min(...scores);

  const daysElapsed =
    year < today.getFullYear() ? daysInYear(year) : year === today.getFullYear() ? dayOfYear(today) : 0;

  return {
    year,
    daysElapsed: Math.max(daysElapsed, yearEntries.length),
    daysLogged: yearEntries.length,
    bestStreak: getStreakStats(yearEntries, today).best,
    average: round(average(scores), 1),
    mostCommonScore,
    greenDays: scores.filter((score) => score >= 7).length,
    perfectDays: scores.filter((score) => score === 10).length,
    notesWritten: yearEntries.filter(hasNote).length,
    scoreCounts,
    months,
    bestMonth,
    toughestMonth,
    bestDays: daysWithScore(yearEntries, topScore),
    toughestDays: lowScore < topScore ? daysWithScore(yearEntries, lowScore) : [],
    weekdays,
    bestWeekday,
    halfDelta,
    habits: buildHabits(yearEntries, metricDefs, metricValues, year),
  };
}
