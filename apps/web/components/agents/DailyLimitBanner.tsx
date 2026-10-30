"use client";

import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import { DAILY_LIMIT_EVENT } from "@/lib/api";

/** Shown in the shell when the API says today's AI runs are used up (HTTP 429). */
export function DailyLimitBanner() {
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const onLimit = (event: Event) => setMessage((event as CustomEvent<string>).detail);
    window.addEventListener(DAILY_LIMIT_EVENT, onLimit);
    return () => window.removeEventListener(DAILY_LIMIT_EVENT, onLimit);
  }, []);

  if (!message) return null;

  return (
    <div
      role="alert"
      className="mx-[var(--layout-inset)] mb-2 flex items-start gap-3 rounded-[var(--radius-md)] border border-[var(--color-warning-border)] bg-[var(--color-warning-subtle)] px-4 py-3"
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-[var(--color-warning)]">Daily AI limit reached</p>
        <p className="text-xs text-[var(--color-fg-muted)]">
          {message} Everything you already made is saved, and you can still edit it by hand.
        </p>
      </div>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={() => setMessage(null)}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[var(--color-fg-muted)] hover:bg-[var(--color-surface-hover)]"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
