import { formatDisplayDate } from "@/components/dashboard/dashboard-helpers";
import type { EntryComment } from "@/components/dashboard/dashboard-types";

export type InboxComment = EntryComment & { entry_date: string };

type CommentsInboxProps = {
  comments: InboxComment[];
  seenAt: string | null;
  onOpen: (comment: InboxComment) => void;
};

export function CommentsInbox({ comments, seenAt, onOpen }: CommentsInboxProps) {
  if (!comments.length) {
    return (
      <p className="text-sm text-zinc-500 dark:text-zinc-400">
        No comments on your days yet. People can comment once your Daymap is public or shared with friends.
      </p>
    );
  }

  return (
    <div className="space-y-1.5">
      {comments.map((comment) => {
        const isNew = !seenAt || comment.created_at > seenAt;
        return (
          <button
            key={comment.id}
            type="button"
            onClick={() => onOpen(comment)}
            className={`w-full rounded-xl px-3 py-2.5 text-left transition hover:bg-zinc-50 dark:hover:bg-zinc-800 ${
              isNew ? "bg-emerald-50/70 dark:bg-emerald-950/40" : ""
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                <span className="font-semibold text-zinc-900 dark:text-zinc-100">@{comment.author_username}</span> on{" "}
                {formatDisplayDate(comment.entry_date)}
              </p>
              {isNew ? (
                <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                  New
                </span>
              ) : null}
            </div>
            <p className="mt-1 line-clamp-2 break-words text-sm text-zinc-700 dark:text-zinc-300">{comment.body}</p>
          </button>
        );
      })}
    </div>
  );
}
