"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { acceptFriendRequest, listFriendships, sendFriendRequest, type Friendship } from "@/lib/friends";

type FriendButtonProps = {
  username: string;
  /** Called when a friendship starts, since it may unlock the page's entries. */
  onFriended: () => void;
};

/** Add / accept control on someone's Daymap. Renders nothing for visitors and on your own page. */
export function FriendButton({ username, onFriended }: FriendButtonProps) {
  const [isReady, setIsReady] = useState(false);
  const [friendship, setFriendship] = useState<Friendship | undefined>();
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;

    async function load() {
      const { data } = await supabase.auth.getSession();
      const userId = data.session?.user.id;
      if (!userId) return;

      const [{ data: own }, friendships] = await Promise.all([
        supabase.from("profiles").select("username").eq("user_id", userId).maybeSingle(),
        listFriendships(),
      ]);
      if (ignore || !friendships || own?.username === username) return;
      setFriendship(friendships.find((item) => item.username === username));
      setIsReady(true);
    }

    load();
    return () => {
      ignore = true;
    };
  }, [username]);

  if (!isReady) return null;

  const relation = friendship?.relation;

  async function handleClick() {
    setIsBusy(true);
    setMessage(null);

    if (friendship?.relation === "incoming") {
      const accepted = await acceptFriendRequest(friendship.user_id);
      if (!accepted) setMessage("Could not accept. The request may have been withdrawn.");
    } else {
      const result = await sendFriendRequest(username);
      if (!result.ok) setMessage(result.message);
    }

    const next = (await listFriendships())?.find((item) => item.username === username);
    setFriendship(next);
    setIsBusy(false);
    if (next?.relation === "friend") onFriended();
  }

  return (
    <div className="flex flex-col items-end gap-1">
      {relation === "friend" || relation === "outgoing" ? (
        <span className="rounded-md bg-zinc-100 px-4 py-2 text-sm font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
          {relation === "friend" ? "Friends" : "Request sent"}
        </span>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          disabled={isBusy}
          className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-700 disabled:opacity-60"
        >
          {relation === "incoming" ? "Accept friend request" : "Add friend"}
        </button>
      )}
      {message ? <p className="text-xs text-red-600 dark:text-red-400">{message}</p> : null}
    </div>
  );
}
