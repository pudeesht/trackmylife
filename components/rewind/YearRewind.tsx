"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  buildYearMonthBlocks,
  formatDisplayDate,
  getScoreColor,
} from "@/components/dashboard/dashboard-helpers";
import type { DailyEntry } from "@/components/dashboard/dashboard-types";
import { HeatmapYear } from "@/components/dashboard/HeatmapYear";
import { NotePoints } from "@/components/dashboard/NotePoints";
import type { RewindData, RewindDay } from "@/components/rewind/rewind-helpers";
import { ShareCardPanel } from "@/components/rewind/ShareCardPanel";

type YearRewindProps = {
  data: RewindData;
  username: string;
  entries: DailyEntry[];
  today: Date;
  /** Whether the rewind opens by itself when the user logs in. */
  showOnLogin: boolean;
  onShowOnLoginChange: (show: boolean) => void;
  onClose: () => void;
};

type Slide = { key: string; accent: string; body: ReactNode };

/** Tied days shown before "Show all"; the rest are one tap away, never dropped. */
const DAYS_SHOWN_AT_FIRST = 3;

function monthName(year: number, monthIndex: number, style: "long" | "narrow" = "long"): string {
  return new Date(year, monthIndex, 1).toLocaleDateString(undefined, { month: style });
}

function weekdayName(weekday: number, style: "long" | "narrow" = "long"): string {
  // 1 Jan 2023 was a Sunday, so day `weekday` of that week has getDay() === weekday.
  return new Date(2023, 0, 1 + weekday).toLocaleDateString(undefined, { weekday: style });
}

function scoreColor(value: number): string {
  return getScoreColor(Math.round(value));
}

function plural(count: number, one: string, many = `${one}s`): string {
  return `${count.toLocaleString()} ${count === 1 ? one : many}`;
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// ---------------------------------------------------------------------------
// Building blocks

/** A number that counts up from 0 when its slide appears. */
function CountUp({ value, decimals = 0, duration = 1100 }: { value: number; decimals?: number; duration?: number }) {
  // With reduced motion the number is simply there from the start.
  const [shown, setShown] = useState(() => (prefersReducedMotion() ? value : 0));

  useEffect(() => {
    if (prefersReducedMotion()) return;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      setShown(value * (1 - (1 - t) ** 3));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);

  return <>{decimals ? shown.toFixed(decimals) : Math.round(shown).toLocaleString()}</>;
}

function Emoji({ children }: { children: string }) {
  return (
    <p className="rewind-bounce text-5xl leading-none" aria-hidden>
      {children}
    </p>
  );
}

function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="mt-4 text-xs font-semibold uppercase tracking-[0.25em] text-white/60">{children}</p>;
}

function Title({ children }: { children: ReactNode }) {
  return <h2 className="mt-2 text-4xl font-extrabold leading-[1.1] tracking-tight text-white">{children}</h2>;
}

function Line({ children }: { children: ReactNode }) {
  return <p className="mt-4 text-base leading-relaxed text-white/80">{children}</p>;
}

function Chip({ emoji, value, label }: { emoji: string; value: ReactNode; label: string }) {
  return (
    <div className="rounded-2xl bg-white/[0.07] p-4 ring-1 ring-white/10 backdrop-blur-sm">
      <p className="text-xl" aria-hidden>
        {emoji}
      </p>
      <p className="mt-2 font-mono text-3xl font-bold text-white">{value}</p>
      <p className="mt-0.5 text-xs text-white/60">{label}</p>
    </div>
  );
}

/** Columns that grow from the bottom, one after another, with values on top. */
function Bars({
  items,
}: {
  items: { key: string | number; label: string; value: number | null; max: number; color: string; display: string; highlight?: boolean }[];
}) {
  return (
    <div className="mt-6 flex h-44 items-end gap-1.5" aria-hidden>
      {items.map((item, i) => (
        <div key={item.key} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
          <span className={`text-[10px] font-semibold ${item.highlight ? "text-white" : "text-white/50"}`}>
            {item.value ? item.display : ""}
          </span>
          <div
            className={`rewind-grow w-full rounded-t-md ${item.highlight ? "ring-2 ring-white/80" : "ring-1 ring-white/10"}`}
            style={{
              height: item.value ? `${Math.max(4, (item.value / item.max) * 100)}%` : "3%",
              backgroundColor: item.value ? item.color : "rgba(255,255,255,0.1)",
              animationDelay: `${150 + i * 60}ms`,
              boxShadow: item.highlight ? `0 0 24px ${item.color}` : undefined,
            }}
          />
          <span className={`text-[10px] font-semibold ${item.highlight ? "text-white" : "text-white/50"}`}>
            {item.label}
          </span>
        </div>
      ))}
    </div>
  );
}

function DayCard({ day, index }: { day: RewindDay; index: number }) {
  const color = getScoreColor(day.score);
  return (
    <div
      className="rewind-pop rounded-2xl bg-white/[0.07] p-5 ring-1 ring-white/10 backdrop-blur-sm"
      style={{ animationDelay: `${250 + Math.min(index, 4) * 120}ms`, borderLeft: `4px solid ${color}` }}
    >
      <div className="flex items-center gap-4">
        <div
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-xl font-bold text-white"
          style={{ backgroundColor: color, boxShadow: `0 0 20px ${color}88` }}
        >
          {day.score}
        </div>
        <p className="text-base font-semibold text-white">{formatDisplayDate(day.entry_date, { withWeekday: true })}</p>
      </div>
      {/* The whole note, exactly as written - the entries are the point. */}
      <NotePoints note={day.note} emptyLabel="No note that day." className="mt-4 [&_li]:text-white/85 [&_p]:text-white/85" />
    </div>
  );
}

function DayList({ days }: { days: RewindDay[] }) {
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? days : days.slice(0, DAYS_SHOWN_AT_FIRST);
  const hidden = days.length - visible.length;

  return (
    <div className="mt-6 space-y-3">
      {visible.map((day, i) => (
        <DayCard key={day.entry_date} day={day} index={i} />
      ))}
      {hidden > 0 ? (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            setShowAll(true);
          }}
          className="w-full rounded-2xl border border-dashed border-white/25 px-4 py-3 text-sm font-semibold text-white/80 transition hover:border-white/50 hover:bg-white/5 hover:text-white"
        >
          Show {plural(hidden, "more day")}
        </button>
      ) : null}
    </div>
  );
}

/** Circular progress: share of the year's days that were logged. */
function Ring({ percent }: { percent: number }) {
  const radius = 70;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="relative mx-auto mt-6 h-44 w-44">
      <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90">
        <circle cx="80" cy="80" r={radius} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="14" />
        <circle
          className="rewind-ring"
          cx="80"
          cy="80"
          r={radius}
          fill="none"
          stroke="url(#rewind-ring-gradient)"
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={circumference}
          style={{ ["--ring-from" as string]: circumference, strokeDashoffset: circumference * (1 - percent / 100) }}
        />
        <defs>
          <linearGradient id="rewind-ring-gradient" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#34d399" />
            <stop offset="100%" stopColor="#38bdf8" />
          </linearGradient>
        </defs>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <p className="font-mono text-4xl font-bold text-white">
          <CountUp value={percent} />%
        </p>
        <p className="text-xs text-white/60">of your year</p>
      </div>
    </div>
  );
}

/** Squares in the user's own score colours, drifting behind every slide. */
function FloatingSquares({ colors }: { colors: string[] }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {colors.map((color, i) => {
        // Deterministic scatter, so the layout is stable between renders.
        const left = (i * 37 + 11) % 100;
        const size = 8 + ((i * 7) % 4) * 5;
        return (
          <span
            key={i}
            className="rewind-float absolute rounded-[3px]"
            style={{
              left: `${left}%`,
              bottom: "-30px",
              width: size,
              height: size,
              backgroundColor: color,
              opacity: 0.35,
              animationDuration: `${11 + ((i * 5) % 9)}s`,
              animationDelay: `${-((i * 1.7) % 14)}s`,
            }}
          />
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Slides

function buildSlides(
  data: RewindData,
  username: string,
  mosaic: number[],
  heatmap: ReactNode,
  shareCard: ReactNode
): Slide[] {
  const slides: Slide[] = [];
  const { year } = data;
  const share = data.daysElapsed ? Math.round((data.daysLogged / data.daysElapsed) * 100) : 0;

  slides.push({
    key: "intro",
    accent: "#10b981",
    body: (
      <>
        <Emoji>⏪</Emoji>
        <Eyebrow>@{username}&apos;s rewind</Eyebrow>
        <p className="rewind-gradient-text mt-2 font-mono text-8xl font-black leading-none tracking-tighter">{year}</p>
        <Title>Your year, rewound.</Title>
        <div className="mt-6 grid grid-cols-[repeat(14,minmax(0,1fr))] gap-1" aria-hidden>
          {mosaic.map((score, i) => (
            <span
              key={i}
              className="rewind-pop aspect-square rounded-[3px]"
              style={{ backgroundColor: getScoreColor(score), animationDelay: `${300 + i * 12}ms` }}
            />
          ))}
        </div>
        <Line>{plural(data.daysLogged, "day")} you showed up and logged. Let&apos;s look back. Tap to continue →</Line>
      </>
    ),
  });

  slides.push({
    key: "showing-up",
    accent: "#0ea5e9",
    body: (
      <>
        <Emoji>📅</Emoji>
        <Eyebrow>Showing up</Eyebrow>
        <Title>
          <CountUp value={data.daysLogged} /> days logged.
        </Title>
        <Ring percent={share} />
        <div className="mt-6 grid grid-cols-2 gap-3">
          <Chip emoji="🔥" value={<CountUp value={data.bestStreak} />} label="days in a row, your longest streak" />
          <Chip emoji="✍️" value={<CountUp value={data.notesWritten} />} label="days you wrote a note" />
        </div>
      </>
    ),
  });

  const maxCount = Math.max(...data.scoreCounts);
  slides.push({
    key: "average",
    accent: scoreColor(data.average),
    body: (
      <>
        <Emoji>🎯</Emoji>
        <Eyebrow>On average, your days were a</Eyebrow>
        <p
          className="mt-2 font-mono text-8xl font-black leading-none"
          style={{ color: scoreColor(data.average), textShadow: `0 0 40px ${scoreColor(data.average)}99` }}
        >
          <CountUp value={data.average} decimals={1} />
        </p>
        <Bars
          items={data.scoreCounts.map((count, i) => ({
            key: i,
            label: String(i + 1),
            value: count || null,
            max: maxCount,
            color: getScoreColor(i + 1),
            display: String(count),
            highlight: i + 1 === data.mostCommonScore,
          }))}
        />
        <Line>
          You gave out <strong className="text-white">{data.mostCommonScore}</strong> more than any other score.
        </Line>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Chip emoji="🟢" value={<CountUp value={data.greenDays} />} label="green days, 7 or higher" />
          <Chip emoji="💯" value={<CountUp value={data.perfectDays} />} label="perfect 10s" />
        </div>
      </>
    ),
  });

  if (data.bestMonth) {
    const best = data.bestMonth;
    const toughest = data.toughestMonth;
    slides.push({
      key: "months",
      accent: scoreColor(best.average ?? 5),
      body: (
        <>
          <Emoji>🏆</Emoji>
          <Eyebrow>Month by month</Eyebrow>
          <Title>{monthName(year, best.monthIndex)} was your month.</Title>
          <Bars
            items={data.months.map((month) => ({
              key: month.monthIndex,
              label: monthName(year, month.monthIndex, "narrow"),
              value: month.average,
              max: 10,
              color: scoreColor(month.average ?? 0),
              display: month.average?.toFixed(1) ?? "",
              highlight: month.monthIndex === best.monthIndex,
            }))}
          />
          <Line>
            It averaged <strong className="text-white">{best.average?.toFixed(1)}</strong> across{" "}
            {plural(best.count, "logged day")}.
            {toughest ? (
              <>
                {" "}
                {monthName(year, toughest.monthIndex)} asked the most of you, at {toughest.average?.toFixed(1)}.
              </>
            ) : null}
          </Line>
        </>
      ),
    });
  }

  const topScore = data.bestDays[0].score;
  slides.push({
    key: "best-days",
    accent: getScoreColor(topScore),
    body: (
      <>
        <Emoji>🌟</Emoji>
        <Eyebrow>{data.bestDays.length > 1 ? "Your best days" : "Your best day"}</Eyebrow>
        <Title>
          {data.bestDays.length > 1
            ? `${data.bestDays.length} days you scored a ${topScore}.`
            : "The day you'd replay."}
        </Title>
        <DayList days={data.bestDays} />
      </>
    ),
  });

  if (data.toughestDays.length) {
    const lowScore = data.toughestDays[0].score;
    slides.push({
      key: "toughest-days",
      accent: getScoreColor(lowScore),
      body: (
        <>
          <Emoji>🌧️</Emoji>
          <Eyebrow>{data.toughestDays.length > 1 ? "Your toughest days" : "Your toughest day"}</Eyebrow>
          <Title>Not every day was easy.</Title>
          <DayList days={data.toughestDays} />
          <Line>
            {data.toughestDays.length > 1
              ? `${data.toughestDays.length} days hit a ${lowScore}`
              : `It hit a ${lowScore}`}{" "}
            &mdash; and you kept logging after. That counts.
          </Line>
        </>
      ),
    });
  }

  if (data.bestWeekday) {
    const best = data.bestWeekday;
    slides.push({
      key: "weekday",
      accent: scoreColor(best.average),
      body: (
        <>
          <Emoji>🗓️</Emoji>
          <Eyebrow>Your best day of the week</Eyebrow>
          <p className="rewind-gradient-text mt-2 text-6xl font-black leading-none tracking-tight">
            {weekdayName(best.weekday)}
          </p>
          <Bars
            items={data.weekdays.map((day) => ({
              key: day.weekday,
              label: weekdayName(day.weekday, "narrow"),
              value: day.average,
              max: 10,
              color: scoreColor(day.average ?? 0),
              display: day.average?.toFixed(1) ?? "",
              highlight: day.weekday === best.weekday,
            }))}
          />
          <Line>
            Your {weekdayName(best.weekday)}s averaged{" "}
            <strong style={{ color: scoreColor(best.average) }}>{best.average.toFixed(1)}</strong>, higher than any
            other day.
          </Line>
        </>
      ),
    });
  }

  if (data.halfDelta) {
    const { firstHalf, secondHalf } = data.halfDelta;
    const diff = secondHalf - firstHalf;
    const steady = Math.abs(diff) < 0.3;
    slides.push({
      key: "halves",
      accent: scoreColor(Math.max(firstHalf, secondHalf)),
      body: (
        <>
          <Emoji>{steady ? "⚖️" : diff > 0 ? "📈" : "💪"}</Emoji>
          <Eyebrow>First half vs second half</Eyebrow>
          <Title>{steady ? "Steady all year." : diff > 0 ? "Your year got better." : "You started strong."}</Title>
          <div className="mt-6 grid grid-cols-2 gap-3">
            {[
              { label: "Jan – Jun", value: firstHalf },
              { label: "Jul – Dec", value: secondHalf },
            ].map((half) => (
              <div key={half.label} className="rounded-2xl bg-white/[0.07] p-5 ring-1 ring-white/10">
                <p className="text-xs uppercase tracking-wide text-white/60">{half.label}</p>
                <p
                  className="mt-2 font-mono text-5xl font-black"
                  style={{ color: scoreColor(half.value), textShadow: `0 0 30px ${scoreColor(half.value)}88` }}
                >
                  <CountUp value={half.value} decimals={1} />
                </p>
              </div>
            ))}
          </div>
          {!steady ? (
            <Line>
              That&apos;s a {Math.abs(diff).toFixed(1)}-point {diff > 0 ? "climb" : "dip"} from the first half to the
              second.
            </Line>
          ) : null}
        </>
      ),
    });
  }

  if (data.habits.length) {
    const habitEmoji: Record<string, string> = { bedtime: "🌙", instagram: "📱" };
    slides.push({
      key: "habits",
      accent: "#a855f7",
      body: (
        <>
          <Emoji>✨</Emoji>
          <Eyebrow>Beyond the score</Eyebrow>
          <Title>What else you tracked.</Title>
          <div className="mt-6 space-y-3">
            {data.habits.map((habit, i) => (
              <div
                key={habit.key}
                className="rewind-pop flex items-center gap-4 rounded-2xl bg-white/[0.07] p-4 ring-1 ring-white/10"
                style={{ animationDelay: `${250 + i * 120}ms` }}
              >
                <span className="text-3xl" aria-hidden>
                  {habitEmoji[habit.key] ?? "📊"}
                </span>
                <div className="min-w-0">
                  <p className="text-xs uppercase tracking-wide text-white/60">{habit.label}</p>
                  <p className="text-2xl font-bold text-white">{habit.headline}</p>
                  <p className="text-sm text-white/70">{habit.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </>
      ),
    });
  }

  slides.push({
    key: "outro",
    accent: "#10b981",
    body: (
      <>
        <Emoji>🎉</Emoji>
        <Eyebrow>That was {year}</Eyebrow>
        <Title>{plural(data.daysLogged, "day")}, one square at a time.</Title>
        <div className="mt-5 rounded-2xl bg-white/5 p-3 ring-1 ring-white/10">{heatmap}</div>
        <p className="rewind-gradient-text mt-6 text-3xl font-black">Here&apos;s to {year + 1}.</p>
        <Line>One more thing →</Line>
      </>
    ),
  });

  slides.push({
    key: "share",
    accent: "#f472b6",
    body: (
      <>
        <Emoji>📸</Emoji>
        <Eyebrow>Share your year</Eyebrow>
        <Title>Your card is ready.</Title>
        {shareCard}
      </>
    ),
  });

  return slides;
}

// ---------------------------------------------------------------------------

export function YearRewind({
  data,
  username,
  entries,
  today,
  showOnLogin,
  onShowOnLoginChange,
  onClose,
}: YearRewindProps) {
  const yearEntries = useMemo(
    () =>
      entries
        .filter((entry) => entry.entry_date.startsWith(`${data.year}-`))
        .sort((a, b) => a.entry_date.localeCompare(b.entry_date)),
    [entries, data.year]
  );

  // Up to 70 of the year's days, evenly spread, for the intro mosaic.
  const mosaic = useMemo(() => {
    const count = Math.min(70, yearEntries.length);
    return Array.from({ length: count }, (_, i) => yearEntries[Math.floor((i * yearEntries.length) / count)].score);
  }, [yearEntries]);
  const floatingColors = useMemo(
    () => Array.from({ length: 18 }, (_, i) => getScoreColor(mosaic[(i * 7) % mosaic.length])),
    [mosaic]
  );

  const scores = useMemo(
    () => new Map(yearEntries.map((entry) => [entry.entry_date, entry.score])),
    [yearEntries]
  );

  const monthBlocks = useMemo(() => buildYearMonthBlocks(data.year, entries, today), [data.year, entries, today]);
  const slides = useMemo(
    () =>
      buildSlides(
        data,
        username,
        mosaic,
        <HeatmapYear monthBlocks={monthBlocks} onMonthClick={() => {}} onCellClick={() => {}} readOnly showTitle={false} />,
        <ShareCardPanel data={data} username={username} scores={scores} />
      ),
    [data, username, mosaic, monthBlocks, scores]
  );

  const [index, setIndex] = useState(0);
  const isLast = index === slides.length - 1;
  const slide = slides[index];

  const next = useCallback(() => setIndex((current) => Math.min(current + 1, slides.length - 1)), [slides.length]);
  const prev = useCallback(() => setIndex((current) => Math.max(current - 1, 0)), []);

  useEffect(() => {
    function handleKeydown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
      else if (event.key === "ArrowRight" || event.key === " ") {
        event.preventDefault();
        next();
      } else if (event.key === "ArrowLeft") prev();
    }
    window.addEventListener("keydown", handleKeydown);
    return () => window.removeEventListener("keydown", handleKeydown);
  }, [next, prev, onClose]);

  // Keep the dashboard underneath from scrolling while the story is open.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  return (
    // `dark` so shared components (notes, heatmap) use their dark styles on
    // this always-dark card, whatever theme the dashboard is in.
    <div
      className="dark fixed inset-0 z-60 flex items-center justify-center bg-black/85 p-3 backdrop-blur-md sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Your ${data.year} rewind`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="relative flex h-[min(760px,94vh)] w-full max-w-lg flex-col overflow-hidden rounded-3xl bg-zinc-950 text-white shadow-2xl ring-1 ring-white/10">
        {/* Background: two slow glowing blobs in the slide's colour, plus drifting squares. */}
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          <div
            className="rewind-blob absolute -left-24 -top-24 h-80 w-80 rounded-full opacity-60 blur-3xl transition-colors duration-700"
            style={{ backgroundColor: slide.accent }}
          />
          <div
            className="rewind-blob absolute -bottom-32 -right-24 h-96 w-96 rounded-full opacity-30 blur-3xl transition-colors duration-700"
            style={{ backgroundColor: slide.accent, animationDelay: "-6s" }}
          />
        </div>
        <FloatingSquares colors={floatingColors} />

        <div className="relative z-10 flex gap-1 px-5 pt-5" aria-hidden>
          {slides.map((item, i) => (
            <div key={item.key} className="h-1 flex-1 overflow-hidden rounded-full bg-white/15">
              <div className={`h-full rounded-full bg-white transition-all duration-500 ${i <= index ? "w-full" : "w-0"}`} />
            </div>
          ))}
        </div>

        <div className="relative z-10 flex items-center justify-between gap-2 px-5 pt-3">
          <p className="text-xs font-semibold text-white/60">
            {index + 1} / {slides.length}
          </p>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                onShowOnLoginChange(!showOnLogin);
                if (showOnLogin) onClose();
              }}
              className="rounded-lg px-2 py-1 text-xs text-white/50 transition hover:bg-white/10 hover:text-white"
            >
              {showOnLogin ? "Don't show on login" : "Show on login again"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-2 py-1 text-sm text-white/70 transition hover:bg-white/10 hover:text-white"
            >
              Close
            </button>
          </div>
        </div>

        {/* Tap the left third to go back, anywhere else to go forward. Taps on
            the last slide (the share card and its buttons) are left alone. */}
        <div
          className={`relative z-10 flex-1 select-none overflow-y-auto px-7 py-6 ${isLast ? "" : "cursor-pointer"}`}
          onClick={(event) => {
            if (isLast) return;
            const rect = event.currentTarget.getBoundingClientRect();
            if (event.clientX - rect.left < rect.width / 3) prev();
            else next();
          }}
        >
          <div key={slide.key} className="rewind-slide flex min-h-full flex-col justify-center">
            {slide.body}
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between gap-3 border-t border-white/10 bg-zinc-950/60 px-5 py-4 backdrop-blur">
          <button
            type="button"
            onClick={prev}
            disabled={index === 0}
            className="rounded-lg px-3 py-1.5 text-sm text-white/70 transition hover:bg-white/10 hover:text-white disabled:opacity-30 disabled:hover:bg-transparent"
          >
            Back
          </button>
          {isLast ? (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setIndex(0)}
                className="rounded-lg px-3 py-1.5 text-sm text-white/70 transition hover:bg-white/10 hover:text-white"
              >
                Replay
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-emerald-500 px-4 py-1.5 text-sm font-semibold text-white transition hover:bg-emerald-400"
              >
                Done
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={next}
              className="rounded-lg bg-white px-4 py-1.5 text-sm font-semibold text-zinc-900 transition hover:bg-white/90"
            >
              Next
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
