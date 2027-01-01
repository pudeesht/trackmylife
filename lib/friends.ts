import { supabase } from "@/lib/supabase/client";

// Mirrors list_friendships() in supabase/day12_friends.sql.
export type Friendship = {
  user_id: string;
  username: string;
  relation: "friend" | "incoming" | "outgoing";
};

const SEND_MESSAGES: Record<string, { ok: boolean; message: string }> = {
  requested: { ok: true, message: "Request sent." },
  accepted: { ok: true, message: "They had already asked you, so you're now friends." },
  already_friends: { ok: false, message: "You're already friends." },
  already_requested: { ok: false, message: "You've already sent them a request." },
  not_found: { ok: false, message: "No user with that username." },
  self: { ok: false, message: "That's you." },
  rate_limited: { ok: false, message: "You've sent too many requests. Try again later." },
};

/** Null means the list could not be loaded. */
export async function listFriendships(): Promise<Friendship[] | null> {
  const { data, error } = await supabase.rpc("list_friendships");
  return error ? null : ((data ?? []) as Friendship[]);
}

export async function sendFriendRequest(username: string): Promise<{ ok: boolean; message: string }> {
  const { data, error } = await supabase.rpc("send_friend_request", { p_username: username });
  const result = error ? undefined : SEND_MESSAGES[data as string];
  return result ?? { ok: false, message: "Could not send the request. Please try again." };
}

/** False when it failed or the request was withdrawn in the meantime. */
export async function acceptFriendRequest(userId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("accept_friend_request", { p_user_id: userId });
  return !error && data === true;
}

/** Declines, cancels or unfriends, whichever applies. */
export async function removeFriendship(userId: string): Promise<boolean> {
  const { error } = await supabase.rpc("remove_friendship", { p_user_id: userId });
  return !error;
}
