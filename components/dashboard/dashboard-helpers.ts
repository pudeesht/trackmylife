import type { DailyEntry, DashboardStats, DayCell, Visibility, YearMonthBlock } from "@/components/dashboard/dashboard-types";

const DAY_MS = 24 * 60 * 60 * 1000;

type VisibilityFlags = { is_public: boolean; friends_can_view: boolean };

export function toVisibility(flags: VisibilityFlags): Visibility {
  if (flags.is_public) return "public";
  return flags.friends_can_view ? "friends" : "private";
}

// Public clears friends_can_view, so turning public off can't leave it half-shared.
export function visibilityToFlags(visibility: Visibility): VisibilityFlags {
  return { is_public: visibility === "public", friends_can_view: visibility === "friends" };
}

export function toDateKey(date = new Date()): string {
  const offsetMs = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 10);
}

function fromDateKey(dateKey: string): Date {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function startOfWeek(date: Date): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() - copy.getDay());
  return copy;
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

export function formatDisplayDate(value: string | Date, options?: { withWeekday?: boolean }): string {
  const date = typeof value === "string" ? fromDateKey(value) : value;
  const day = date.getDate();
  const month = date.toLocaleDateString(undefined, { month: "long" });
  const yearTwo = date.toLocaleDateString(undefined, { year: "2-digit" });
  const base = `${day} ${month} '${yearTwo}`;
  if (options?.withWeekday) {
    const weekday = date.toLocaleDateString(undefined, { weekday: "long" });
    return `${weekday}, ${base}`;
  }
  return base;
}

export function getEntryMap(entries: DailyEntry[]): Map<string, DailyEntry> {
  return new Map(entries.map((entry) => [entry.entry_date, entry]));
}

export function getScoreColor(score: number): string {
  const colors: Record<number, string> = {
    1: "#7f0000",
    2: "#c0392b",
    3: "#e74c3c",
    4: "#e67e22",
    5: "#f39c12",
    6: "#f1c40f",
    7: "#90ee90",
    8: "#27ae60",
    9: "#1abc9c",
    10: "#0d4d3d",
  };
  return colors[Math.max(1, Math.min(10, score))] || colors[5];
}

export function getCellStyle(cell: DayCell): { backgroundColor: string; opacity: number } {
  if (cell.isEmpty) {
    return { backgroundColor: "transparent", opacity: 1 };
  }

  if (cell.entry) {
    return { backgroundColor: getScoreColor(cell.entry.score), opacity: 1 };
  }

  return {
    backgroundColor: "var(--muted, #94a3b8)",
    opacity: cell.isFuture ? 0.3 : 0.6,
  };
}

export function getCellTooltip(cell: DayCell): string {
  if (cell.isEmpty) {
    return "";
  }

  const dateLabel = `${cell.date.toLocaleDateString(undefined, { weekday: "short" })}, ${formatDisplayDate(cell.date)}`;

  if (!cell.entry) {
    return `${dateLabel}\nNo entry logged`;
  }

  const preview = formatNoteInline(cell.entry.note) || "No note";
  return `${dateLabel}\nScore: ${cell.entry.score}/10\n${preview}`;
}

export function buildYearMonthBlocks(year: number, entries: DailyEntry[], today = new Date()): YearMonthBlock[] {
  const entryMap = getEntryMap(entries);
  const todayKey = toDateKey(today);
  const blocks: YearMonthBlock[] = [];

  for (let m = 0; m < 12; m += 1) {
    const monthStart = new Date(year, m, 1);
    const firstDow = monthStart.getDay();
    const daysInMonth = new Date(year, m + 1, 0).getDate();
    const weekCount = Math.ceil((firstDow + daysInMonth) / 7);

    const monthCells: DayCell[] = [];
    for (let week = 0; week < weekCount; week += 1) {
      for (let row = 0; row < 7; row += 1) {
        const dayNumber = week * 7 + row - firstDow + 1;

        if (dayNumber < 1 || dayNumber > daysInMonth) {
          monthCells.push({
            dateKey: `empty-month-${year}-${m}-${week}-${row}`,
            date: monthStart,
            col: week,
            row,
            dayNumber: null,
            isEmpty: true,
            isInCurrentYear: true,
            isFuture: false,
            isToday: false,
          });
          continue;
        }

        const date = new Date(year, m, dayNumber);
        const dateKey = toDateKey(date);
        monthCells.push({
          dateKey,
          date,
          col: week,
          row,
          dayNumber,
          isEmpty: false,
          isInCurrentYear: true,
          isFuture: dateKey > todayKey,
          isToday: dateKey === todayKey,
          entry: entryMap.get(dateKey),
        });
      }
    }

    blocks.push({
      label: monthStart.toLocaleDateString(undefined, { month: "short" }),
      year,
      monthIndex: m,
      weekCount,
      cells: monthCells,
    });
  }

  return blocks;
}

// First day of the rolling year: 365 days ending today, inclusive.
export function getRollingYearStartKey(today = new Date()): string {
  return toDateKey(addDays(today, -364));
}

// The last 365 days as month blocks, oldest first, so January doesn't wipe the
// heatmap. The oldest month is cut off at the window's first day; the current
// month still shows its remaining days.
export function buildRollingYearBlocks(entries: DailyEntry[], today = new Date()): YearMonthBlock[] {
  const startKey = getRollingYearStartKey(today);
  const firstMonth = startKey.slice(0, 7);
  const lastMonth = toDateKey(today).slice(0, 7);
  const thisYear = today.getFullYear();

  return [thisYear - 1, thisYear]
    .flatMap((year) => buildYearMonthBlocks(year, entries, today))
    .filter((block) => {
      const key = `${block.year}-${String(block.monthIndex + 1).padStart(2, "0")}`;
      return key >= firstMonth && key <= lastMonth;
    })
    .map((block, index) => {
      // The window can span two Januaries, so mark where each year begins.
      const label =
        index === 0 || block.monthIndex === 0 ? `${block.label} '${String(block.year).slice(-2)}` : block.label;
      if (index > 0) {
        return { ...block, label };
      }

      const cells = block.cells.map((cell) =>
        !cell.isEmpty && cell.dateKey < startKey ? { ...cell, isEmpty: true, entry: undefined } : cell
      );
      const firstCol = Math.min(...cells.filter((cell) => !cell.isEmpty).map((cell) => cell.col));
      return {
        ...block,
        label,
        weekCount: block.weekCount - firstCol,
        cells: cells
          .filter((cell) => cell.col >= firstCol)
          .map((cell) => ({ ...cell, col: cell.col - firstCol })),
      };
    });
}

export function buildYearGrid(year: number, entries: DailyEntry[], today = new Date()): {
  cells: DayCell[];
  monthLabels: never[];
} {
  const blocks = buildYearMonthBlocks(year, entries, today);
  const cells = blocks.flatMap((block) => block.cells);
  return { cells, monthLabels: [] };
}

export function buildMonthGrid(year: number, month: number, entries: DailyEntry[], today = new Date()): DayCell[] {
  const entryMap = getEntryMap(entries);
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);
  const firstDay = first.getDay();
  const daysInMonth = last.getDate();
  const todayKey = toDateKey(today);

  const cells: DayCell[] = [];
  const totalCells = Math.ceil((firstDay + daysInMonth) / 7) * 7;
  for (let index = 0; index < totalCells; index += 1) {
    const dayNumber = index - firstDay + 1;
    const row = Math.floor(index / 7);
    const col = index % 7;

    if (dayNumber < 1 || dayNumber > daysInMonth) {
      cells.push({
        dateKey: `empty-month-${year}-${month}-${index}`,
        date: new Date(year, month, 1),
        col,
        row,
        dayNumber: null,
        isEmpty: true,
        isInCurrentYear: true,
        isFuture: false,
        isToday: false,
      });
      continue;
    }

    const date = new Date(year, month, dayNumber);
    const dateKey = toDateKey(date);
    cells.push({
      dateKey,
      date,
      col,
      row,
      dayNumber,
      isEmpty: false,
      isInCurrentYear: true,
      isFuture: dateKey > todayKey,
      isToday: dateKey === todayKey,
      entry: entryMap.get(dateKey),
    });
  }

  return cells;
}

export function buildCurrentWeek(today: Date, entries: DailyEntry[]): DayCell[] {
  const entryMap = getEntryMap(entries);
  const start = startOfWeek(today);
  const todayKey = toDateKey(today);

  const cells: DayCell[] = [];
  for (let i = 0; i < 7; i += 1) {
    const date = addDays(start, i);
    const dateKey = toDateKey(date);
    cells.push({
      dateKey,
      date,
      col: i,
      row: 0,
      dayNumber: date.getDate(),
      isEmpty: false,
      isInCurrentYear: true,
      isFuture: dateKey > todayKey,
      isToday: dateKey === todayKey,
      entry: entryMap.get(dateKey),
    });
  }

  return cells;
}

// Stats over the same rolling 365 days the heatmap shows.
export function computeStats(entries: DailyEntry[], today = new Date()): DashboardStats {
  const startKey = getRollingYearStartKey(today);
  const todayKey = toDateKey(today);
  const yearEntries = entries.filter((entry) => entry.entry_date >= startKey && entry.entry_date <= todayKey);
  const daysLogged = yearEntries.length;
  const total = yearEntries.reduce((sum, entry) => sum + entry.score, 0);
  const averageRating = daysLogged ? total / daysLogged : 0;
  const greenDays = yearEntries.filter((entry) => entry.score >= 7).length;

  const sortedDates = [...new Set(yearEntries.map((entry) => entry.entry_date))].sort();
  let bestStreak = 0;
  let currentStreak = 0;
  let previous: Date | null = null;

  sortedDates.forEach((dateKey) => {
    const current = fromDateKey(dateKey);
    if (!previous) {
      currentStreak = 1;
      bestStreak = Math.max(bestStreak, currentStreak);
      previous = current;
      return;
    }

    const diffDays = Math.round((current.getTime() - previous.getTime()) / DAY_MS);
    currentStreak = diffDays === 1 ? currentStreak + 1 : 1;
    bestStreak = Math.max(bestStreak, currentStreak);
    previous = current;
  });

  return {
    daysLogged,
    averageRating,
    bestStreak,
    greenDays,
  };
}

export function getStreakStats(entries: DailyEntry[], today = new Date()): { current: number; best: number } {
  const dateKeys = new Set(entries.map((entry) => entry.entry_date));
  const todayKey = toDateKey(today);

  let current = 0;
  let cursor = dateKeys.has(todayKey) ? today : addDays(today, -1);
  while (dateKeys.has(toDateKey(cursor))) {
    current += 1;
    cursor = addDays(cursor, -1);
  }

  const sortedDates = [...dateKeys].sort();
  let best = 0;
  let run = 0;
  let previous: Date | null = null;

  sortedDates.forEach((dateKey) => {
    const date = fromDateKey(dateKey);
    if (!previous) {
      run = 1;
    } else {
      const diffDays = Math.round((date.getTime() - previous.getTime()) / DAY_MS);
      run = diffDays === 1 ? run + 1 : 1;
    }
    best = Math.max(best, run);
    previous = date;
  });

  return { current, best };
}

export function getBestAndWorst(entries: DailyEntry[]): { best: DailyEntry[]; worst: DailyEntry[] } {
  const best = [...entries]
    .sort((a, b) => (b.score - a.score) || a.entry_date.localeCompare(b.entry_date))
    .slice(0, 3);

  const worst = [...entries]
    .sort((a, b) => (a.score - b.score) || a.entry_date.localeCompare(b.entry_date))
    .slice(0, 3);

  return { best, worst };
}

// Doubles as the call to action when a day has no comments yet.
export function formatCommentLabel(count: number): string {
  if (!count) return "Comment";
  return count === 1 ? "1 comment" : `${count} comments`;
}

export function getRecentEntries(entries: DailyEntry[]): DailyEntry[] {
  return [...entries].sort((a, b) => b.entry_date.localeCompare(a.entry_date)).slice(0, 5);
}

// ---- Optional daily metrics: bedtime + Instagram screen time ----

// Anchor the "lateness" scale at 6:00 PM so that a later bedtime is always a
// larger number, even across the midnight boundary (11pm < 1am < 3am).
const BEDTIME_ANCHOR_MIN = 18 * 60;

function formatClockFromMinutes(totalMinutes: number): string {
  const mins = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const period = h24 < 12 ? "AM" : "PM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

// Parses a stored bedtime ("HH:MM" or "HH:MM:SS") into minutes-after-6pm,
// so charts read "later = higher" without a midnight discontinuity. Null if unparseable.
export function bedtimeToLatenessMinutes(bedtime: string | null): number | null {
  if (!bedtime) {
    return null;
  }
  const [h, m] = bedtime.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) {
    return null;
  }
  return (h * 60 + m - BEDTIME_ANCHOR_MIN + 1440) % 1440;
}

// Human-friendly bedtime, e.g. "02:15:00" -> "2:15 AM".
export function formatBedtime(bedtime: string | null): string {
  if (!bedtime) {
    return "";
  }
  const [h, m] = bedtime.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) {
    return "";
  }
  return formatClockFromMinutes(h * 60 + m);
}

// Converts a lateness value (minutes-after-6pm) back into a clock label for axis ticks.
export function latenessToClockLabel(lateness: number): string {
  return formatClockFromMinutes(lateness + BEDTIME_ANCHOR_MIN);
}

// Compact minutes label for Instagram time, e.g. 90 -> "1h 30m", 45 -> "45m".
export function formatMinutesShort(mins: number): string {
  if (mins < 60) {
    return `${mins}m`;
  }
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

// Display formatting for a custom metric value. `duration` reuses the minutes
// formatter (value is stored as minutes); `number` shows the raw value with an
// optional unit suffix, e.g. 3 + "glasses" -> "3 glasses".
export function formatMetricValue(
  kind: "number" | "duration",
  value: number,
  unit: string | null
): string {
  if (kind === "duration") {
    return formatMinutesShort(value);
  }
  const trimmed = unit?.trim();
  return trimmed ? `${value} ${trimmed}` : String(value);
}

// ---------------------------------------------------------------------------
// Note rendering
//
// A daily note is free text - write a paragraph if that is what the day was.
// A line that opens with a dash is rendered as a bullet instead, so one note
// can hold both. This is a display rule only: the note is stored exactly as it
// was typed, which is why old notes written with hand-typed "---" prefixes and
// notes stored as "- one per line" both read back correctly with no migration.

// A leading bullet marker typed by hand: -, *, or a bullet glyph.
const NOTE_BULLET_PREFIX = /^[-*•·]+\s*/;

export type NoteBlock = { kind: "point" | "text"; text: string };

export function parseNoteBlocks(note: string | null | undefined): NoteBlock[] {
  const blocks: NoteBlock[] = [];

  for (const line of (note ?? "").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) {
      continue;
    }

    const withoutMarker = trimmed.replace(NOTE_BULLET_PREFIX, "").trim();
    if (withoutMarker === trimmed) {
      blocks.push({ kind: "text", text: trimmed });
    } else if (withoutMarker) {
      // A line of nothing but dashes is a separator someone typed, not a point.
      blocks.push({ kind: "point", text: withoutMarker });
    }
  }

  return blocks;
}

// One-line preview for lists, cards and tooltips: the note flattened onto a
// single line, markers stripped, hard-clipped to maxLength. Returns "" when
// there is nothing to show, so the caller picks its own empty label.
export function formatNoteInline(
  note: string | null | undefined,
  maxLength = 70,
  options?: { ellipsis?: boolean }
): string {
  const joined = parseNoteBlocks(note)
    .map((block) => block.text)
    .join(" · ");
  if (joined.length <= maxLength) {
    return joined;
  }
  return options?.ellipsis ? `${joined.slice(0, maxLength)}...` : joined.slice(0, maxLength);
}
