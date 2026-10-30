import React from "react";
import { cn } from "@/lib/utils";

export type ConfidenceLevel = "low" | "medium" | "high";

/** Band for a 0-1 score. The label must always agree with the number: 35% is never "high". */
export function confidenceLevel(score: number): ConfidenceLevel {
  if (score < 0.5) return "low";
  if (score < 0.75) return "medium";
  return "high";
}

const tone: Record<ConfidenceLevel, string> = {
  low: "bg-[var(--color-danger-subtle)] text-[var(--color-danger)] border-[var(--color-danger-border)]",
  medium: "bg-[var(--color-warning-subtle)] text-[var(--color-warning)] border-[var(--color-warning-border)]",
  high: "bg-[var(--color-success-subtle)] text-[var(--color-success)] border-[var(--color-success-border)]",
};

export interface ConfidenceBadgeProps {
  /** Score between 0 and 1. */
  score: number;
  className?: string;
}

/** "Confidence: 35% (low)" on a red / amber / green scale. */
export function ConfidenceBadge({ score, className }: ConfidenceBadgeProps) {
  const level = confidenceLevel(score);
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold",
        tone[level],
        className,
      )}
    >
      Confidence: {Math.round(score * 100)}% ({level})
    </span>
  );
}
