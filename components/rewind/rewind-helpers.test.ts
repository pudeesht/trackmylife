import { describe, it, expect } from "vitest";
import { buildRewind, getRewindYear, REWIND_MIN_DAYS } from "./rewind-helpers";
import type { DailyEntry, MetricDefinition, MetricValue } from "@/components/dashboard/dashboard-types";

const makeEntry = (
  entry_date: string,
  score: number,
  extra: Partial<Pick<DailyEntry, "note" | "bedtime" | "instagram_minutes">> = {}
): DailyEntry => ({
  id: Number(entry_date.replaceAll("-", "")),
  user_id: "user",
  entry_date,
  score,
  note: extra.note ?? null,
  bedtime: extra.bedtime ?? null,
  instagram_minutes: extra.instagram_minutes ?? null,
  created_at: `${entry_date}T00:00:00Z`,
  updated_at: `${entry_date}T00:00:00Z`,
});

const DEC_29 = new Date(2026, 11, 29);

describe("getRewindYear", () => {
  it("rewinds the ending year in December and the previous year in January", () => {
    expect(getRewindYear(new Date(2026, 11, 1))).toBe(2026);
    expect(getRewindYear(new Date(2027, 0, 20))).toBe(2026);
  });

  it("is off for the rest of the year", () => {
    expect(getRewindYear(new Date(2026, 1, 1))).toBeNull();
    expect(getRewindYear(new Date(2026, 10, 30))).toBeNull();
  });
});

describe("buildRewind", () => {
  it("needs enough logged days in that year", () => {
    const entries = Array.from({ length: REWIND_MIN_DAYS - 1 }, (_, i) =>
      makeEntry(`2026-03-0${i + 1}`, 6)
    );
    // Entries from another year do not count towards it.
    entries.push(makeEntry("2025-12-31", 8), makeEntry("2027-01-01", 8));
    expect(buildRewind(entries, 2026, DEC_29)).toBeNull();
  });

  it("summarises the year", () => {
    const entries = [
      makeEntry("2026-01-05", 4, { note: "rough start" }),
      makeEntry("2026-01-06", 5),
      makeEntry("2026-01-07", 5),
      makeEntry("2026-06-10", 8),
      makeEntry("2026-06-11", 9),
      makeEntry("2026-06-12", 10, { note: "graduation" }),
      makeEntry("2026-06-13", 10),
      makeEntry("2025-06-13", 1), // other year: ignored
    ];
    const data = buildRewind(entries, 2026, DEC_29)!;

    expect(data.year).toBe(2026);
    expect(data.daysLogged).toBe(7);
    expect(data.daysElapsed).toBe(363);
    expect(data.bestStreak).toBe(4);
    expect(data.average).toBe(7.3);
    expect(data.greenDays).toBe(4);
    expect(data.perfectDays).toBe(2);
    expect(data.notesWritten).toBe(2);
    // 5 and 10 both appear twice; the tie goes to the higher score.
    expect(data.mostCommonScore).toBe(10);

    expect(data.bestMonth).toMatchObject({ monthIndex: 5, average: 9.25, count: 4 });
    expect(data.toughestMonth).toMatchObject({ monthIndex: 0, count: 3 });
    expect(data.months[2]).toEqual({ monthIndex: 2, average: null, count: 0 });

    expect(data.scoreCounts).toEqual([0, 0, 0, 1, 2, 0, 0, 1, 1, 2]);

    // Both 10s are kept; the one with a note comes first.
    expect(data.bestDays).toEqual([
      { entry_date: "2026-06-12", score: 10, note: "graduation" },
      { entry_date: "2026-06-13", score: 10, note: null },
    ]);
    expect(data.toughestDays.map((day) => day.entry_date)).toEqual(["2026-01-05"]);

    // Only Jan-Jun logged, so there is no second half to compare.
    expect(data.halfDelta).toBeNull();
  });

  it("uses the full year length once the year is over", () => {
    const entries = Array.from({ length: 10 }, (_, i) => makeEntry(`2024-02-${String(i + 1).padStart(2, "0")}`, 7));
    const data = buildRewind(entries, 2024, new Date(2025, 0, 10))!;
    expect(data.daysElapsed).toBe(366);
  });

  it("has no toughest day or toughest month when every day scored the same", () => {
    const entries = [
      ...Array.from({ length: 4 }, (_, i) => makeEntry(`2026-03-0${i + 1}`, 7)),
      ...Array.from({ length: 4 }, (_, i) => makeEntry(`2026-09-0${i + 1}`, 7)),
    ];
    const data = buildRewind(entries, 2026, DEC_29)!;
    expect(data.bestDays).toHaveLength(8);
    expect(data.toughestDays).toEqual([]);
    expect(data.toughestMonth).toBeNull();
    expect(data.halfDelta).toBeNull(); // 4 days a half is under the minimum
  });

  it("compares the two halves of the year", () => {
    const entries = [
      ...Array.from({ length: 7 }, (_, i) => makeEntry(`2026-02-0${i + 1}`, 5)),
      ...Array.from({ length: 7 }, (_, i) => makeEntry(`2026-10-0${i + 1}`, 8)),
    ];
    expect(buildRewind(entries, 2026, DEC_29)!.halfDelta).toEqual({ firstHalf: 5, secondHalf: 8 });
  });

  it("finds the best weekday", () => {
    // 2026-03-06, 13, 20 are Fridays; the rest of the days score lower.
    const entries = [
      makeEntry("2026-03-06", 9),
      makeEntry("2026-03-13", 9),
      makeEntry("2026-03-20", 9),
      makeEntry("2026-03-02", 5),
      makeEntry("2026-03-09", 5),
      makeEntry("2026-03-16", 5),
      makeEntry("2026-03-03", 6),
    ];
    const data = buildRewind(entries, 2026, DEC_29)!;
    expect(data.bestWeekday).toEqual({ weekday: 5, average: 9 });
    expect(data.weekdays[2]).toEqual({ weekday: 2, average: 6, count: 1 }); // Tuesday: one day
    expect(data.weekdays[0]).toEqual({ weekday: 0, average: null, count: 0 });
  });

  it("adds up habits that were tracked often enough", () => {
    const entries = Array.from({ length: 6 }, (_, i) =>
      makeEntry(`2026-04-0${i + 1}`, 7, { bedtime: i % 2 ? "23:00:00" : "01:00:00", instagram_minutes: 60 })
    );
    entries.push(makeEntry("2026-04-07", 7));
    const def = { id: 3, name: "Water", unit: "glasses", kind: "number" } as MetricDefinition;
    const rare = { id: 4, name: "Run", unit: "km", kind: "number" } as MetricDefinition;
    const values = [
      ...Array.from({ length: 5 }, (_, i) => ({ metric_id: 3, entry_date: `2026-04-0${i + 1}`, value: 2.5 })),
      { metric_id: 3, entry_date: "2025-04-01", value: 100 }, // other year
      { metric_id: 4, entry_date: "2026-04-01", value: 5 }, // too few days
    ] as MetricValue[];

    const habits = buildRewind(entries, 2026, DEC_29, [def, rare], values)!.habits;
    expect(habits.map((habit) => habit.key)).toEqual(["bedtime", "instagram", "metric-3"]);
    // Halfway between 11 PM and 1 AM, not between 1 AM and 11 PM.
    expect(habits[0].headline).toBe("12:00 AM");
    expect(habits[1].headline).toBe("6 hours");
    expect(habits[2].headline).toBe("12.5 glasses");
  });
});
