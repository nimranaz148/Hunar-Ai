"use client";

import React, { useState } from "react";
import { RefreshCw, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

export interface TemplateDraftNoticeProps {
  /** `generated_by` from the API. Renders nothing unless it is "template". */
  generatedBy?: "ai" | "template" | null;
  /** Re-run the agent. Omit when regenerating is not allowed (for example after approval). */
  onRegenerate?: () => Promise<void>;
  className?: string;
}

/**
 * Honest label for rule-based output: when the AI was unavailable, the draft came from a
 * template, and she can ask the AI to try again.
 */
export function TemplateDraftNotice({ generatedBy, onRegenerate, className }: TemplateDraftNoticeProps) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  if (generatedBy !== "template") return null;

  const regenerate = async () => {
    if (!onRegenerate) return;
    setBusy(true);
    setFailed(false);
    try {
      await onRegenerate();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="status"
      className={cn(
        "flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--color-warning-border)] bg-[var(--color-warning-subtle)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <div className="min-w-0">
        <p className="text-sm font-semibold text-[var(--color-warning)]">Template draft (AI unavailable)</p>
        <p className="text-xs text-[var(--color-fg-muted)]">
          The AI could not be reached, so this was filled from a standard template. Check it before you rely on it.
          {failed && " The AI is still unavailable. Try again in a few minutes."}
        </p>
      </div>
      {onRegenerate && (
        <button
          type="button"
          onClick={regenerate}
          disabled={busy}
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-[var(--radius-md)] bg-[var(--color-accent)] px-4 text-sm font-semibold text-[var(--color-fg-inverse)] disabled:opacity-60"
        >
          {busy ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          {busy ? "Regenerating..." : "Regenerate with AI"}
        </button>
      )}
    </div>
  );
}
