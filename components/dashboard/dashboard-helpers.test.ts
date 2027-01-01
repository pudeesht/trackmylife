import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  formatDisplayDate,
  computeStats,
  buildRollingYearBlocks,
  getRecentEntries,
  buildCurrentWeek,
  getCellTooltip,
  getScoreColor,
  bedtimeToLatenessMinutes,
  latenessToClockLabel,
  formatBedtime,
  formatMinutesShort,
  parseNoteBlocks,
  formatNoteInline,
  formatCommentLabel,
  toVisibility,
  visibilityToFlags,
} from "./dashboard-helpers";
import type { DailyEntry, DayCell } from "./dashboard-types";

const makeEntry = (entry_date: string, score: number, note: string | null = null): DailyEntry => ({
  id: Number(entry_date.replaceAll("-", "").slice(-6)),
  user_id: "user",
  entry_date,
  score,
  note,
  bedtime: null,
  instagram_minutes: null,
  created_at: `${entry_date}T00:00:00Z`,
  updated_at: `${entry_date}T00:00:00Z`,
});

let localeSpy: { mockRestore: () => void };

beforeEach(() => {
  localeSpy = vi.spyOn(Date.prototype, "toLocaleDateString").mockImplementation(function (_locales, options) {
    if (options?.weekday === "long") return "Saturday";
    if (options?.weekday === "short") return "Sat";
    if (options?.month === "long") return "March";
    if (options?.month === "short") return "Mar";
    if (options?.year === "2-digit") return "26";
    return "mock";
  });
});

afterEach(() => {
  localeSpy.mockRestore();
});

describe("formatDisplayDate", () => {
  it("formats dates consistently with optional weekday", () => {
    const date = new Date(Date.UTC(2026, 2, 7, 12));

    expect(formatDisplayDate(date)).toBe("7 March '26");
    expect(formatDisplayDate("2026-03-07", { withWeekday: true })).toBe("Saturday, 7 March '26");
  });
});

describe("computeStats", () => {
  it("calculates days logged, average, streak, and green days", () => {
    const entries: DailyEntry[] = [
      makeEntry("2026-03-01", 8),
      makeEntry("2026-03-02", 6),
      makeEntry("2026-03-04", 9),
      makeEntry("2025-03-04", 10), // one day outside the window
    ];

    const stats = computeStats(entries, new Date(2026, 2, 4, 12));

    expect(stats.daysLogged).toBe(3);
    expect(stats.averageRating).toBeCloseTo((8 + 6 + 9) / 3);
    expect(stats.bestStreak).toBe(2);
    expect(stats.greenDays).toBe(2);
  });
});

describe("visibility", () => {
  it("round-trips every level through the stored flags", () => {
    for (const level of ["public", "friends", "private"] as const) {
      expect(toVisibility(visibilityToFlags(level))).toBe(level);
    }
  });

  it("never marks a friends-only or private Daymap as public", () => {
    expect(visibilityToFlags("friends")).toEqual({ is_public: false, friends_can_view: true });
    expect(visibilityToFlags("private")).toEqual({ is_public: false, friends_can_view: false });
  });
});

describe("buildRollingYearBlocks", () => {
  const daysIn = (today: Date, entries: DailyEntry[] = []) => {
    const blocks = buildRollingYearBlocks(entries, today);
    return { blocks, days: blocks.flatMap((block) => block.cells).filter((cell) => !cell.isEmpty) };
  };

  it("keeps last year's days visible in January", () => {
    const { blocks, days } = daysIn(new Date(2027, 0, 2, 12), [
      makeEntry("2026-01-02", 3),
      makeEntry("2026-01-03", 4),
      makeEntry("2026-12-31", 8),
      makeEntry("2027-01-01", 9),
    ]);

    expect(blocks.map((block) => `${block.year}-${block.monthIndex}`)).toEqual([
      ...Array.from({ length: 12 }, (_, month) => `2026-${month}`),
      "2027-0",
    ]);
    expect(days[0].dateKey).toBe("2026-01-03");
    expect(days.filter((cell) => !cell.isFuture)).toHaveLength(365);
    expect(days.filter((cell) => cell.entry).map((cell) => cell.dateKey)).toEqual([
      "2026-01-03",
      "2026-12-31",
      "2027-01-01",
    ]);
  });

  it("trims the empty weeks from a partial first month", () => {
    const { blocks, days } = daysIn(new Date(2026, 6, 30, 12));

    expect(days[0].dateKey).toBe("2025-07-31");
    expect(blocks[0].weekCount).toBe(1);
    expect(days[0].col).toBe(0);
  });

  it("shows exactly the calendar year on December 31", () => {
    const { blocks, days } = daysIn(new Date(2026, 11, 31, 12));

    expect(blocks).toHaveLength(12);
    expect(days[0].dateKey).toBe("2026-01-01");
    expect(days).toHaveLength(365);
  });
});

describe("formatCommentLabel", () => {
  it("invites a first comment, then counts them", () => {
    expect([0, 1, 2].map(formatCommentLabel)).toEqual(["Comment", "1 comment", "2 comments"]);
  });
});

describe("getRecentEntries", () => {
  it("returns the five most recent entries sorted by date", () => {
    const entries: DailyEntry[] = [
      makeEntry("2026-03-05", 5),
      makeEntry("2026-03-02", 6),
      makeEntry("2026-03-07", 7),
      makeEntry("2026-02-28", 4),
      makeEntry("2026-03-01", 8),
      makeEntry("2026-03-06", 9),
    ];

    const recent = getRecentEntries(entries);

    expect(recent).toHaveLength(5);
    expect(recent[0].entry_date).toBe("2026-03-07");
    expect(recent[recent.length - 1].entry_date).toBe("2026-03-01");
  });
});

describe("buildCurrentWeek", () => {
  it("marks today and attaches matching entries", () => {
    const today = new Date(Date.UTC(2026, 2, 6, 12));
    const entries = [makeEntry("2026-03-05", 7), makeEntry("2026-03-06", 5)];

    const cells = buildCurrentWeek(today, entries);

    expect(cells).toHaveLength(7);
    const todayCell = cells.find((cell) => cell.dateKey === "2026-03-06") as DayCell;
    expect(todayCell.isToday).toBe(true);
    expect(todayCell.entry?.score).toBe(5);

    const previousDay = cells.find((cell) => cell.dateKey === "2026-03-05") as DayCell;
    expect(previousDay.entry?.score).toBe(7);
  });
});

describe("getCellTooltip", () => {
  it("returns an empty string for empty cells", () => {
    const tooltip = getCellTooltip({
      dateKey: "empty",
      date: new Date(),
      col: 0,
      row: 0,
      dayNumber: null,
      isEmpty: true,
      isInCurrentYear: true,
      isFuture: false,
      isToday: false,
    });

    expect(tooltip).toBe("");
  });

  it("includes formatted date, score, and truncated note", () => {
    const cell: DayCell = {
      dateKey: "2026-03-07",
      date: new Date(Date.UTC(2026, 2, 7, 12)),
      col: 0,
      row: 0,
      dayNumber: 7,
      isEmpty: false,
      isInCurrentYear: true,
      isFuture: false,
      isToday: false,
      entry: makeEntry(
        "2026-03-07",
        9,
        "A note that is intentionally long to verify truncation at seventy characters for preview"
      ),
    };

    const tooltip = getCellTooltip(cell);
    const [dateLine, scoreLine, noteLine] = tooltip.split("\n");

    expect(dateLine).toBe("Sat, 7 March '26");
    expect(scoreLine).toBe("Score: 9/10");
    expect(noteLine.startsWith("A note that is intentionally long to verify truncation at seventy char")).toBe(true);
    expect(noteLine).toHaveLength(70);
  });
});

describe("getScoreColor", () => {
  it("clamps scores outside the 1-10 range", () => {
    expect(getScoreColor(0)).toBe("#7f0000");
    expect(getScoreColor(11)).toBe("#0d4d3d");
  });
});

describe("bedtimeToLatenessMinutes", () => {
  it("anchors at 6pm so later bedtimes are always larger, across midnight", () => {
    // 6:00 PM is the anchor -> 0.
    expect(bedtimeToLatenessMinutes("18:00")).toBe(0);
    // 11:30 PM -> 5.5h after 6pm = 330 min.
    expect(bedtimeToLatenessMinutes("23:30")).toBe(330);
    // Midnight -> 6h after 6pm = 360; 2:15 AM -> 8h15m = 495. Later = larger, no wrap glitch.
    expect(bedtimeToLatenessMinutes("00:00")).toBe(360);
    expect(bedtimeToLatenessMinutes("02:15")).toBe(495);
    expect(bedtimeToLatenessMinutes("02:15:00")).toBe(495);
  });

  it("returns null for empty/unparseable input", () => {
    expect(bedtimeToLatenessMinutes(null)).toBeNull();
    expect(bedtimeToLatenessMinutes("")).toBeNull();
    expect(bedtimeToLatenessMinutes("not-a-time")).toBeNull();
  });
});

describe("bedtime + minute formatting", () => {
  it("round-trips lateness back to a clock label", () => {
    expect(latenessToClockLabel(495)).toBe("2:15 AM");
    expect(latenessToClockLabel(0)).toBe("6:00 PM");
    expect(latenessToClockLabel(330)).toBe("11:30 PM");
  });

  it("formats stored bedtimes for display", () => {
    expect(formatBedtime("02:15:00")).toBe("2:15 AM");
    expect(formatBedtime("23:30")).toBe("11:30 PM");
    expect(formatBedtime("00:00")).toBe("12:00 AM");
    expect(formatBedtime(null)).toBe("");
  });

  it("formats Instagram minutes compactly", () => {
    expect(formatMinutesShort(45)).toBe("45m");
    expect(formatMinutesShort(60)).toBe("1h");
    expect(formatMinutesShort(90)).toBe("1h 30m");
  });
});

describe("note blocks", () => {
  it("renders a dash-prefixed line as a point and everything else as text", () => {
    expect(parseNoteBlocks("rough morning\n-- shipped the feed\n-- ran 5k")).toEqual([
      { kind: "text", text: "rough morning" },
      { kind: "point", text: "shipped the feed" },
      { kind: "point", text: "ran 5k" },
    ]);
  });

  it("keeps a paragraph as a paragraph", () => {
    expect(parseNoteBlocks("A whole day in one go, no dashes anywhere.")).toEqual([
      { kind: "text", text: "A whole day in one go, no dashes anywhere." },
    ]);
  });

  it("reads notes saved by the old points editor and by hand", () => {
    // "- one per line" is what the points editor wrote; "---" is what people typed.
    expect(parseNoteBlocks("- ran 5k\n---asjlnk\n* bullet")).toEqual([
      { kind: "point", text: "ran 5k" },
      { kind: "point", text: "asjlnk" },
      { kind: "point", text: "bullet" },
    ]);
  });

  it("drops blank lines and dash-only separators", () => {
    expect(parseNoteBlocks("one\n\n   \n---\ntwo")).toEqual([
      { kind: "text", text: "one" },
      { kind: "text", text: "two" },
    ]);
    expect(parseNoteBlocks(null)).toEqual([]);
  });
});

describe("note inline preview", () => {
  it("previews a note on one line and clips to the limit", () => {
    expect(formatNoteInline("- ran 5k\n- slept badly")).toBe("ran 5k · slept badly");
    expect(formatNoteInline("a plain paragraph")).toBe("a plain paragraph");
    expect(formatNoteInline("mixed day\n-- and a point")).toBe("mixed day · and a point");
    expect(formatNoteInline("- ran 5k", 3)).toBe("ran");
    expect(formatNoteInline("- ran 5k", 3, { ellipsis: true })).toBe("ran...");
    expect(formatNoteInline(null)).toBe("");
  });
});
