"use client";

import { useEffect, useState } from "react";
import type { RewindData } from "@/components/rewind/rewind-helpers";
import { drawShareCard, SHARE_CARD_URL, shareCardToBlob } from "@/components/rewind/share-card";

type ShareCardPanelProps = {
  data: RewindData;
  username: string;
  scores: Map<string, number>;
};

type Card = { blob: Blob; url: string; file: File; canShare: boolean; canCopy: boolean };

// Previews the shareable image and offers the ways out of the app that this
// browser supports: the system share sheet (phones, and Chrome/Edge on
// desktop), copying the image, and always a plain download.
export function ShareCardPanel({ data, username, scores }: ShareCardPanelProps) {
  const [card, setCard] = useState<Card | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;

    async function render() {
      // Wait for the page font so the card is drawn in it, not a fallback.
      await document.fonts.ready;
      const canvas = document.createElement("canvas");
      drawShareCard(canvas, {
        data,
        username,
        scores,
        fontFamily: getComputedStyle(document.body).fontFamily,
      });
      const blob = await shareCardToBlob(canvas);
      if (!blob || cancelled) return;

      objectUrl = URL.createObjectURL(blob);
      const file = new File([blob], `trackmylife-rewind-${data.year}.png`, { type: "image/png" });
      setCard({
        blob,
        url: objectUrl,
        file,
        canShare: typeof navigator.canShare === "function" && navigator.canShare({ files: [file] }),
        canCopy: typeof ClipboardItem !== "undefined" && Boolean(navigator.clipboard?.write),
      });
    }

    render();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [data, username, scores]);

  async function handleShare() {
    if (!card) return;
    try {
      await navigator.share({
        files: [card.file],
        title: `My ${data.year} rewind`,
        text: `My ${data.year}, one square at a time. ${SHARE_CARD_URL}`,
      });
    } catch (error) {
      // Closing the share sheet is not an error worth showing.
      if ((error as DOMException)?.name !== "AbortError") setStatus("Couldn't open sharing - try Download instead.");
    }
  }

  async function handleCopy() {
    if (!card) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": card.blob })]);
      setStatus("Copied - paste it anywhere.");
    } catch {
      setStatus("Couldn't copy here - try Download instead.");
    }
  }

  function handleDownload() {
    if (!card) return;
    const link = document.createElement("a");
    link.href = card.url;
    link.download = card.file.name;
    link.click();
    setStatus("Saved to your downloads.");
  }

  const buttonClass =
    "rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:cursor-wait disabled:opacity-50";

  return (
    <div className="mt-5 flex items-center gap-4 sm:gap-5">
      <div className="aspect-9/16 w-32 shrink-0 overflow-hidden rounded-2xl bg-white/5 shadow-[0_20px_60px_rgba(0,0,0,0.6)] ring-1 ring-white/15 sm:w-44">
        {card ? (
          // eslint-disable-next-line @next/next/no-img-element -- a local blob URL, nothing for next/image to optimise
          <img src={card.url} alt={`Your ${data.year} rewind card`} className="rewind-pop h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-white/50">Drawing your card…</div>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-2.5">
        {card?.canShare ? (
          <button type="button" onClick={handleShare} className={`${buttonClass} bg-white text-zinc-900 hover:bg-white/90`}>
            Share
          </button>
        ) : null}
        <button
          type="button"
          onClick={handleDownload}
          disabled={!card}
          className={`${buttonClass} ${
            card?.canShare ? "bg-white/10 text-white hover:bg-white/15" : "bg-white text-zinc-900 hover:bg-white/90"
          }`}
        >
          Download image
        </button>
        {card?.canCopy ? (
          <button type="button" onClick={handleCopy} className={`${buttonClass} bg-white/10 text-white hover:bg-white/15`}>
            Copy image
          </button>
        ) : null}
        <p className="min-h-5 text-xs text-white/60" aria-live="polite">
          {status ?? "Only your numbers and squares - your notes are never on the card."}
        </p>
      </div>
    </div>
  );
}
