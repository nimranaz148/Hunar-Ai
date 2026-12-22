import React from "react";
import { Sparkles, ShieldCheck, Trophy, AlertTriangle } from "lucide-react";

export interface MentorTierBadgeProps {
  tier?: string | null;
  isDemo?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function MentorTierBadge({
  tier,
  isDemo = false,
  size = "md",
  className = "",
}: MentorTierBadgeProps) {
  if (isDemo) {
    return (
      <span
        data-testid="mentor-tier-badge"
        data-tier="demo"
        className={`inline-flex items-center gap-1 font-semibold rounded-full border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400 ${
          size === "sm"
            ? "px-2 py-0.5 text-3xs"
            : size === "lg"
            ? "px-3 py-1 text-xs"
            : "px-2.5 py-0.5 text-2xs"
        } ${className}`}
        title="Demo Mentor profile — seed data, tiers disabled"
      >
        <AlertTriangle className={size === "sm" ? "w-2.5 h-2.5" : "w-3.5 h-3.5"} />
        <span>Demo Mentor</span>
      </span>
    );
  }

  const normalized = (tier || "").toLowerCase();

  if (normalized === "top") {
    return (
      <span
        data-testid="mentor-tier-badge"
        data-tier="top"
        className={`inline-flex items-center gap-1 font-semibold rounded-full border border-[var(--color-marigold)]/50 bg-[var(--color-marigold)]/20 text-[var(--color-ink)] dark:text-[var(--color-marigold)] ${
          size === "sm"
            ? "px-2 py-0.5 text-3xs"
            : size === "lg"
            ? "px-3 py-1 text-xs"
            : "px-2.5 py-0.5 text-2xs"
        } ${className}`}
        title="Top Rated Mentor — High verified hours, top ratings, and proven repeat mentees"
      >
        <Trophy className={size === "sm" ? "w-2.5 h-2.5" : "w-3.5 h-3.5"} />
        <span>Top Rated</span>
      </span>
    );
  }

  if (normalized === "trusted") {
    return (
      <span
        data-testid="mentor-tier-badge"
        data-tier="trusted"
        className={`inline-flex items-center gap-1 font-semibold rounded-full border border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ${
          size === "sm"
            ? "px-2 py-0.5 text-3xs"
            : size === "lg"
            ? "px-3 py-1 text-xs"
            : "px-2.5 py-0.5 text-2xs"
        } ${className}`}
        title="Trusted Mentor — Consistent verified delivery, excellent on-time attendance"
      >
        <ShieldCheck className={size === "sm" ? "w-2.5 h-2.5" : "w-3.5 h-3.5"} />
        <span>Trusted Mentor</span>
      </span>
    );
  }

  if (normalized === "rising") {
    return (
      <span
        data-testid="mentor-tier-badge"
        data-tier="rising"
        className={`inline-flex items-center gap-1 font-semibold rounded-full border border-[var(--color-violet)]/40 bg-[var(--color-violet)]/15 text-[var(--color-violet)] ${
          size === "sm"
            ? "px-2 py-0.5 text-3xs"
            : size === "lg"
            ? "px-3 py-1 text-xs"
            : "px-2.5 py-0.5 text-2xs"
        } ${className}`}
        title="Rising Talent — Early verified sessions completed with positive mentee reviews"
      >
        <Sparkles className={size === "sm" ? "w-2.5 h-2.5" : "w-3.5 h-3.5"} />
        <span>Rising Talent</span>
      </span>
    );
  }

  return null;
}
