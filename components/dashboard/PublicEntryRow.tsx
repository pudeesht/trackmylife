import { useState } from "react";
import { formatCommentLabel, formatDisplayDate, getScoreColor } from "@/components/dashboard/dashboard-helpers";
import { EntryComments } from "@/components/dashboard/EntryComments";
import { NotePoints } from "@/components/dashboard/NotePoints";
import type { DailyEntry } from "@/components/dashboard/dashboard-types";

type PublicEntryRowProps = {
  entry: DailyEntry;
  commentCount: number;
  onCommentCountChange: (entryId: number, count: number) => void;
};

// One day in a profile's "All entries" list, with its comments opening in place.
export function PublicEntryRow({ entry, commentCount, onCommentCountChange }: PublicEntryRowProps) {
  const [isOpen, setIsOpen] = useState(false);
  const commentsId = `entry-comments-${entry.id}`;

  return (
    <article className="p-4">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className="mt-1 block h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: getScoreColor(entry.score) }}
          />
          <div className="min-w-0">
            <p className="text-sm text-zinc-600 dark:text-zinc-400">{formatDisplayDate(entry.entry_date)}</p>
            <NotePoints note={entry.note} className="mt-1" />
          </div>
        </div>

        <span className="shrink-0 text-sm font-semibold" style={{ color: getScoreColor(entry.score) }}>
          {entry.score}/10
        </span>
      </div>

      <div className="pl-5.5">
        <button
          type="button"
          onClick={() => setIsOpen((open) => !open)}
          aria-expanded={isOpen}
          aria-controls={commentsId}
          className={`mt-3 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
            commentCount
              ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-400 dark:hover:bg-emerald-950"
              : "border-zinc-200 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800"
          }`}
        >
          <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" className="h-3.5 w-3.5">
            <path d="M4 5h16v11H10l-4 4v-4H4z" />
          </svg>
          {isOpen ? "Hide comments" : formatCommentLabel(commentCount)}
        </button>

        <div id={commentsId}>
          {isOpen ? (
            <EntryComments entryId={entry.id} entryOwnerId={entry.user_id} onCountChange={onCommentCountChange} />
          ) : null}
        </div>
      </div>
    </article>
  );
}
