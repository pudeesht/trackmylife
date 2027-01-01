"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase/client";
import type { EntryComment } from "@/components/dashboard/dashboard-types";

// Must match the entry_comments_body_length CHECK in supabase/day10_entry_comments.sql.
const MAX_CHARS = 500;

type Viewer = { id: string; username: string | null };

type EntryCommentsProps = {
  entryId: number;
  entryOwnerId: string;
  // Must be a stable function: a new one each render would refetch the comments.
  onCountChange?: (entryId: number, count: number) => void;
};

function formatCommentTime(timestamp: string): string {
  return new Date(timestamp).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function EntryComments({ entryId, entryOwnerId, onCountChange }: EntryCommentsProps) {
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [comments, setComments] = useState<EntryComment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [draft, setDraft] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;

    async function loadViewer(userId: string | undefined) {
      if (!userId) {
        if (!ignore) setViewer(null);
        return;
      }
      const { data } = await supabase.from("profiles").select("username").eq("user_id", userId).maybeSingle();
      if (!ignore) setViewer({ id: userId, username: data?.username ?? null });
    }

    supabase.auth.getSession().then(({ data }) => loadViewer(data.session?.user.id));

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      loadViewer(session?.user.id);
    });

    return () => {
      ignore = true;
      subscription.unsubscribe();
    };
  }, []);

  const fetchComments = useCallback(
    () =>
      supabase
        .from("entry_comments")
        .select("id, entry_id, author_id, author_username, body, created_at")
        .eq("entry_id", entryId)
        .order("created_at", { ascending: true })
        .limit(200),
    [entryId]
  );

  const loadComments = useCallback(async () => {
    const { data, error: loadError } = await fetchComments();
    if (loadError) {
      setError("Could not load comments.");
    } else {
      setComments((data ?? []) as EntryComment[]);
      onCountChange?.(entryId, data?.length ?? 0);
    }
    setIsLoading(false);
  }, [fetchComments, entryId, onCountChange]);

  useEffect(() => {
    let ignore = false;

    fetchComments().then(({ data, error: loadError }) => {
      if (ignore) return;
      if (loadError) {
        setError("Could not load comments.");
      } else {
        setComments((data ?? []) as EntryComment[]);
        onCountChange?.(entryId, data?.length ?? 0);
      }
      setIsLoading(false);
    });

    return () => {
      ignore = true;
    };
  }, [fetchComments, entryId, onCountChange]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    if (!body) return;

    setIsSaving(true);
    setError(null);

    const { error: insertError } = await supabase.from("entry_comments").insert({ entry_id: entryId, body });

    if (insertError) {
      // RLS rejections surface as 42501; the only one a normal user can hit is the throttle
      // or a Daymap that stopped being shared with them while the modal was open.
      setError(
        insertError.code === "42501"
          ? "Could not post. You may be commenting too fast, or this Daymap is no longer shared with you."
          : "Could not post your comment. Please try again."
      );
    } else {
      setDraft("");
      await loadComments();
    }
    setIsSaving(false);
  }

  async function handleDelete(commentId: number) {
    setError(null);
    const { error: deleteError } = await supabase.from("entry_comments").delete().eq("id", commentId);
    if (deleteError) {
      setError("Could not delete that comment.");
      return;
    }
    await loadComments();
  }

  return (
    <div className="mt-4">
      <p className="text-xs uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
        Comments{comments.length ? ` · ${comments.length}` : ""}
      </p>

      {isLoading ? (
        <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">Loading comments...</p>
      ) : comments.length ? (
        <ul className="mt-2 space-y-2">
          {comments.map((comment) => {
            const canDelete = viewer && (viewer.id === comment.author_id || viewer.id === entryOwnerId);
            return (
              <li key={comment.id} className="rounded-lg border border-zinc-200 px-3 py-2 dark:border-zinc-800">
                <div className="flex items-center justify-between gap-2">
                  <Link
                    href={`/${comment.author_username}`}
                    className="text-xs font-semibold text-zinc-900 hover:underline dark:text-zinc-100"
                  >
                    @{comment.author_username}
                  </Link>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
                      {formatCommentTime(comment.created_at)}
                    </span>
                    {canDelete ? (
                      <button
                        type="button"
                        onClick={() => handleDelete(comment.id)}
                        className="text-[11px] text-zinc-400 transition hover:text-red-600 dark:text-zinc-500 dark:hover:text-red-400"
                      >
                        Delete
                      </button>
                    ) : null}
                  </div>
                </div>
                <p className="mt-1 whitespace-pre-wrap break-words text-sm text-zinc-700 dark:text-zinc-300">
                  {comment.body}
                </p>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">No comments yet.</p>
      )}

      {!viewer ? (
        <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">
          <Link href="/auth" className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400">
            Sign in
          </Link>{" "}
          to comment.
        </p>
      ) : !viewer.username ? (
        <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">
          <Link href="/dashboard" className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400">
            Set a username
          </Link>{" "}
          in your dashboard settings to comment.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="mt-3">
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            rows={2}
            maxLength={MAX_CHARS}
            placeholder="Leave a comment"
            className="w-full resize-y rounded-lg border border-zinc-300 px-2.5 py-2 text-sm text-zinc-900 outline-none ring-emerald-500 transition focus:ring-2 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
          />
          <div className="mt-2 flex items-center justify-between gap-2">
            <button
              type="submit"
              disabled={isSaving || !draft.trim()}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSaving ? "Posting..." : "Post"}
            </button>
            <p className="text-[11px] text-zinc-400 dark:text-zinc-500">{MAX_CHARS - draft.length} left</p>
          </div>
        </form>
      )}

      {error ? <p className="mt-2 text-xs text-red-600 dark:text-red-400">{error}</p> : null}
    </div>
  );
}
