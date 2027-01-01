"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { visibilityToFlags } from "@/components/dashboard/dashboard-helpers";
import type { Visibility } from "@/components/dashboard/dashboard-types";
import { supabase } from "@/lib/supabase/client";

const VISIBILITY_OPTIONS: { value: Visibility; label: string; description: string }[] = [
  { value: "public", label: "Public", description: "Anyone can read your entries" },
  { value: "friends", label: "Friends", description: "Only friends you've accepted" },
  { value: "private", label: "Only me", description: "Nobody else, including friends" },
];

type ProfileSettingsProps = {
  userId: string;
  initialUsername: string;
  initialVisibility: Visibility;
  compact?: boolean;
  onUpdated: (next: { username: string; visibility: Visibility }) => void;
};

const USERNAME_PATTERN = /^[a-z0-9_]{3,30}$/;

export function ProfileSettings({
  userId,
  initialUsername,
  initialVisibility,
  compact = false,
  onUpdated,
}: ProfileSettingsProps) {
  const [username, setUsername] = useState(initialUsername);
  const [visibility, setVisibility] = useState(initialVisibility);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    setUsername(initialUsername);
  }, [initialUsername]);

  useEffect(() => {
    setVisibility(initialVisibility);
  }, [initialVisibility]);

  const usernameHint = useMemo(() => {
    if (!username.trim()) {
      return "Use 3-30 chars: lowercase letters, numbers, underscore";
    }

    if (!USERNAME_PATTERN.test(username.trim().toLowerCase())) {
      return "Invalid username format";
    }

    return "Looks good";
  }, [username]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFeedback(null);

    const normalized = username.trim().toLowerCase();
    if (!USERNAME_PATTERN.test(normalized)) {
      setError("Username must be 3-30 chars using a-z, 0-9, or _");
      return;
    }

    setIsSaving(true);

    const { error: upsertError } = await supabase.from("profiles").upsert(
      {
        user_id: userId,
        username: normalized,
        ...visibilityToFlags(visibility),
      },
      { onConflict: "user_id" }
    );

    if (upsertError) {
      if ((upsertError as { code?: string }).code === "23505") {
        setError("This username is already taken");
      } else {
        setError("Could not save profile settings right now");
      }
      setIsSaving(false);
      return;
    }

    setFeedback("Profile settings saved");
    onUpdated({ username: normalized, visibility });
    setIsSaving(false);
  }

  return (
    <section className={`${compact ? "" : "mt-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"}`}>
      {compact ? null : (
        <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">Profile settings</p>
      )}
      <form onSubmit={handleSubmit} className={`grid gap-4 ${compact ? "" : "mt-3"}`}>
        <label className="block">
          <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Username</span>
          <input
            type="text"
            value={username}
            onChange={(event) => {
              setUsername(event.target.value);
              if (error) setError(null);
              if (feedback) setFeedback(null);
            }}
            autoComplete="off"
            spellCheck={false}
            className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-emerald-500 transition focus:ring-2 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            placeholder="your_username"
          />
          <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">{usernameHint}</p>
        </label>

        <fieldset>
          <legend className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Who can read your entries</legend>
          <div className="mt-1 divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-700 dark:border-zinc-700">
            {VISIBILITY_OPTIONS.map((option) => (
              <label key={option.value} className="flex cursor-pointer items-center gap-3 px-3 py-2">
                <input
                  type="radio"
                  name="visibility"
                  value={option.value}
                  checked={visibility === option.value}
                  onChange={() => {
                    setVisibility(option.value);
                    if (feedback) setFeedback(null);
                  }}
                  className="h-4 w-4 accent-emerald-600"
                />
                <span>
                  <span className="block text-sm font-medium text-zinc-900 dark:text-zinc-100">{option.label}</span>
                  <span className="block text-xs text-zinc-500 dark:text-zinc-400">{option.description}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isSaving}
            className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-white transition hover:bg-zinc-700 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
          >
            {isSaving ? "Saving..." : "Save"}
          </button>
        </div>
      </form>

      {error ? <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">{error}</p> : null}
      {feedback ? <p className="mt-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">{feedback}</p> : null}
    </section>
  );
}
