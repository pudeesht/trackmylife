"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import type { Visibility } from "@/components/dashboard/dashboard-types";
import { acceptFriendRequest, removeFriendship, sendFriendRequest, type Friendship } from "@/lib/friends";

type FriendsPanelProps = {
  /** Null when the list could not be loaded. */
  friendships: Friendship[] | null;
  visibility: Visibility;
  onChanged: () => Promise<void>;
  onShareWithFriends: () => Promise<boolean>;
};

const SECTIONS = [
  { relation: "incoming", title: "Requests for you", removeLabel: "Decline" },
  { relation: "friend", title: "Friends", removeLabel: "Unfriend" },
  { relation: "outgoing", title: "Requests you sent", removeLabel: "Cancel" },
] as const;

const PRIMARY_BUTTON =
  "rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60";
const SECONDARY_BUTTON =
  "rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-600 transition hover:bg-zinc-50 disabled:opacity-60 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800";

export function FriendsPanel({ friendships, visibility, onChanged, onShareWithFriends }: FriendsPanelProps) {
  const [username, setUsername] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const list = friendships ?? [];
  const hasFriends = list.some((item) => item.relation === "friend");
  const hasIncoming = list.some((item) => item.relation === "incoming");

  async function run(action: () => Promise<{ ok: boolean; text: string } | null>) {
    setIsBusy(true);
    setMessage(null);
    const result = await action();
    await onChanged();
    setMessage(result);
    setIsBusy(false);
  }

  function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = username.trim().replace(/^@/, "");
    if (!target) return;
    run(async () => {
      const result = await sendFriendRequest(target);
      if (result.ok) setUsername("");
      return { ok: result.ok, text: result.message };
    });
  }

  function handleAccept(item: Friendship) {
    run(async () =>
      (await acceptFriendRequest(item.user_id))
        ? { ok: true, text: `You and @${item.username} are now friends.` }
        : { ok: false, text: "Could not accept. The request may have been withdrawn." }
    );
  }

  function handleRemove(item: Friendship) {
    if (item.relation === "friend" && !window.confirm(`Unfriend @${item.username}?`)) return;
    run(async () =>
      (await removeFriendship(item.user_id)) ? null : { ok: false, text: "That didn't work. Please try again." }
    );
  }

  function handleShare() {
    run(async () =>
      (await onShareWithFriends())
        ? { ok: true, text: "Your friends can now read your entries." }
        : { ok: false, text: "Could not change your visibility. Please try again." }
    );
  }

  return (
    <div>
      <form onSubmit={handleAdd} className="flex items-center gap-2">
        <input
          type="text"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="Exact username"
          aria-label="Username to add as a friend"
          className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 outline-none ring-emerald-500 transition focus:ring-2 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
        />
        <button type="submit" disabled={isBusy || !username.trim()} className={`shrink-0 ${PRIMARY_BUTTON}`}>
          Add friend
        </button>
      </form>

      {message ? (
        <p
          role="status"
          className={`mt-2 text-xs font-medium ${
            message.ok ? "text-emerald-700 dark:text-emerald-400" : "text-red-600 dark:text-red-400"
          }`}
        >
          {message.text}
        </p>
      ) : null}

      {visibility === "private" && hasFriends ? (
        <div className="mt-4 rounded-xl bg-zinc-50 px-3 py-3 dark:bg-zinc-800/60">
          <p className="text-sm text-zinc-700 dark:text-zinc-300">
            Your Daymap is set to Only me, so your friends can&apos;t read it.
          </p>
          <button type="button" onClick={handleShare} disabled={isBusy} className={`mt-2 ${SECONDARY_BUTTON}`}>
            Share my entries with friends
          </button>
        </div>
      ) : null}

      {visibility === "friends" && hasIncoming ? (
        <p className="mt-4 text-xs text-zinc-500 dark:text-zinc-400">
          Anyone you accept can read all your entries, notes included.
        </p>
      ) : null}

      <div className="mt-4 max-h-[50vh] space-y-4 overflow-y-auto">
        {SECTIONS.map((section) => {
          const items = list.filter((item) => item.relation === section.relation);
          if (!items.length) return null;
          return (
            <section key={section.relation}>
              <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                {section.title} · {items.length}
              </p>
              <ul className="mt-1 divide-y divide-zinc-100 dark:divide-zinc-800">
                {items.map((item) => (
                  <li key={item.user_id} className="flex items-center justify-between gap-3 py-2">
                    <Link
                      href={`/${item.username}`}
                      className="min-w-0 truncate text-sm font-medium text-zinc-900 hover:underline dark:text-zinc-100"
                    >
                      @{item.username}
                    </Link>
                    <div className="flex shrink-0 items-center gap-2">
                      {item.relation === "incoming" ? (
                        <button
                          type="button"
                          onClick={() => handleAccept(item)}
                          disabled={isBusy}
                          className={PRIMARY_BUTTON}
                        >
                          Accept
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => handleRemove(item)}
                        disabled={isBusy}
                        className={SECONDARY_BUTTON}
                      >
                        {section.removeLabel}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}

        {friendships === null ? (
          <p className="text-sm text-red-600 dark:text-red-400">Could not load your friends. Close this and try again.</p>
        ) : !list.length ? (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            No friends yet. Add someone by their exact username; they have to accept first.
          </p>
        ) : null}
      </div>
    </div>
  );
}
