"use client";

import React, { useEffect, useState } from "react";
import {
  Clock,
  Users,
  Repeat,
  Star,
  CheckCircle2,
  Info,
  ShieldCheck,
  Timer,
  AlertTriangle,
} from "lucide-react";
import { MentorsService, type MentorStatsResponse } from "@/lib/api";
import { MentorTierBadge } from "./MentorTierBadge";

export interface MentorTrackRecordProps {
  mentorId: string;
  initialStats?: MentorStatsResponse | null;
  isDemo?: boolean;
  className?: string;
}

export function MentorTrackRecord({
  mentorId,
  initialStats,
  isDemo = false,
  className = "",
}: MentorTrackRecordProps) {
  // Fetched result, keyed by mentor, so loading/error are derived rather than reset in the effect.
  const [loaded, setLoaded] = useState<{
    mentorId: string;
    stats: MentorStatsResponse | null;
    error: string | null;
  } | null>(null);
  const current = loaded?.mentorId === mentorId ? loaded : null;
  const stats = initialStats ?? current?.stats ?? null;
  const error = initialStats ? null : (current?.error ?? null);
  const isLoading = !initialStats && current === null;

  useEffect(() => {
    if (initialStats) return;
    let isMounted = true;

    MentorsService.getMentorStatsApiV1MentorsMentorIdStatsGet({ mentorId })
      .then((data) => {
        if (isMounted) setLoaded({ mentorId, stats: data, error: null });
      })
      .catch((err) => {
        if (isMounted) {
          console.error("Failed to load mentor track record:", err);
          setLoaded({ mentorId, stats: null, error: "Unable to load verified track record." });
        }
      });

    return () => {
      isMounted = false;
    };
  }, [mentorId, initialStats]);

  if (isLoading) {
    return (
      <div
        data-testid="mentor-track-record-loading"
        className={`p-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] animate-pulse space-y-3 ${className}`}
      >
        <div className="h-4 bg-[var(--color-surface-subtle)] rounded w-1/3" />
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-16 bg-[var(--color-surface-subtle)] rounded-[var(--radius-md)]" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div
        data-testid="mentor-track-record-empty"
        className={`p-3 rounded-[var(--radius-md)] border border-dashed border-[var(--color-border)] text-xs text-[var(--color-fg-muted)] flex items-center gap-2 ${className}`}
      >
        <Info className="w-4 h-4 text-[var(--color-fg-subtle)]" />
        <span>Track record is being initialized from platform attendance logs.</span>
      </div>
    );
  }

  const verifiedHours =
    stats.total_verified_minutes && stats.total_verified_minutes > 0
      ? (stats.total_verified_minutes / 60).toFixed(1)
      : "0";
  const repeatRatePct = Math.round((stats.repeat_mentee_rate || 0) * 100);
  const onTimeRatePct = Math.round((stats.on_time_rate ?? 1.0) * 100);

  return (
    <div
      data-testid="mentor-track-record"
      className={`rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-3 shadow-[var(--shadow-sm)] ${className}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-2 pb-2 border-b border-[var(--color-border)]">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[var(--color-accent)]" />
          <span className="font-bold text-xs uppercase tracking-wider text-[var(--color-fg)]">
            Verified Track Record
          </span>
        </div>
        <div className="flex items-center gap-2">
          <MentorTierBadge
            tier={stats.effective_tier || stats.tier}
            isDemo={isDemo}
            size="sm"
          />
        </div>
      </div>

      {/* Upwork-style computed metrics grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        {/* Sessions & Minutes */}
        <div
          data-testid="stat-sessions"
          className="p-2.5 rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)] border border-[var(--color-border)] flex flex-col justify-between"
        >
          <div className="flex items-center gap-1.5 text-2xs text-[var(--color-fg-muted)]">
            <Clock className="w-3.5 h-3.5 text-[var(--color-accent)]" />
            <span>Delivered Time</span>
          </div>
          <div className="mt-1">
            <span className="text-base font-bold text-[var(--color-fg)]">
              {stats.sessions_completed ?? 0}
            </span>
            <span className="text-2xs text-[var(--color-fg-muted)] ml-1">
              ({verifiedHours}h verified)
            </span>
          </div>
          <span className="text-3xs text-[var(--color-fg-subtle)] mt-0.5">
            Presence verified
          </span>
        </div>

        {/* Unique Mentees */}
        <div
          data-testid="stat-mentees"
          className="p-2.5 rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)] border border-[var(--color-border)] flex flex-col justify-between"
        >
          <div className="flex items-center gap-1.5 text-2xs text-[var(--color-fg-muted)]">
            <Users className="w-3.5 h-3.5 text-emerald-600" />
            <span>Mentees Helped</span>
          </div>
          <div className="mt-1">
            <span className="text-base font-bold text-[var(--color-fg)]">
              {stats.unique_mentees_helped ?? 0}
            </span>
            <span className="text-2xs text-[var(--color-fg-muted)] ml-1">founders</span>
          </div>
          <span className="text-3xs text-[var(--color-fg-subtle)] mt-0.5">
            Distinct entrepreneurs
          </span>
        </div>

        {/* Repeat Mentee Rate */}
        <div
          data-testid="stat-repeat-rate"
          className="p-2.5 rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)] border border-[var(--color-border)] flex flex-col justify-between"
        >
          <div className="flex items-center gap-1.5 text-2xs text-[var(--color-fg-muted)]">
            <Repeat className="w-3.5 h-3.5 text-indigo-500" />
            <span>Repeat Rate</span>
          </div>
          <div className="mt-1">
            <span className="text-base font-bold text-[var(--color-fg)]">
              {repeatRatePct}%
            </span>
          </div>
          <span className="text-3xs text-[var(--color-fg-subtle)] mt-0.5">
            Booked 2+ sessions
          </span>
        </div>

        {/* Rating from Delivered Sessions */}
        <div
          data-testid="stat-rating"
          className="p-2.5 rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)] border border-[var(--color-border)] flex flex-col justify-between"
        >
          <div className="flex items-center gap-1.5 text-2xs text-[var(--color-fg-muted)]">
            <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
            <span>Delivered Rating</span>
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-base font-bold text-[var(--color-fg)]">
              {stats.rating && stats.rating > 0 ? stats.rating.toFixed(1) : "—"}
            </span>
            <span className="text-2xs text-[var(--color-fg-muted)]">
              ({stats.review_count ?? 0} rev)
            </span>
          </div>
          <span className="text-3xs text-[var(--color-fg-subtle)] mt-0.5">
            Completed calls only
          </span>
        </div>

        {/* On-Time Rate */}
        <div
          data-testid="stat-ontime-rate"
          className="p-2.5 rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)] border border-[var(--color-border)] flex flex-col justify-between"
        >
          <div className="flex items-center gap-1.5 text-2xs text-[var(--color-fg-muted)]">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>On-Time Rate</span>
          </div>
          <div className="mt-1">
            <span className="text-base font-bold text-[var(--color-fg)]">
              {onTimeRatePct}%
            </span>
          </div>
          <span className="text-3xs text-[var(--color-fg-subtle)] mt-0.5">
            {stats.no_show_rate ? `${Math.round(stats.no_show_rate * 100)}% no-show` : "0% no-show"}
          </span>
        </div>

        {/* Response Time */}
        <div
          data-testid="stat-response-time"
          className="p-2.5 rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)] border border-[var(--color-border)] flex flex-col justify-between"
        >
          <div className="flex items-center gap-1.5 text-2xs text-[var(--color-fg-muted)]">
            <Timer className="w-3.5 h-3.5 text-[var(--color-fg-muted)]" />
            <span>Response Time</span>
          </div>
          <div className="mt-1">
            <span className="text-base font-bold text-[var(--color-fg)]">
              {stats.response_time_minutes && stats.response_time_minutes > 0
                ? `${Math.round(stats.response_time_minutes)}m`
                : "< 1h"}
            </span>
          </div>
          <span className="text-3xs text-[var(--color-fg-subtle)] mt-0.5">
            Average booking reply
          </span>
        </div>
      </div>

      {/* Suspicious Patterns Alert (anti-gaming flag) */}
      {stats.suspicious_flag && (
        <div
          data-testid="suspicious-pattern-notice"
          className="p-2.5 rounded-[var(--radius-md)] bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold block">Under Anti-Gaming Review</span>
            <span className="text-2xs opacity-90">
              {stats.suspicious_reasons?.join("; ") || "Pattern flagged for audit verification."}
            </span>
          </div>
        </div>
      )}

      {/* Explanatory computation footer */}
      <div className="pt-1 text-3xs text-[var(--color-fg-subtle)] flex items-center gap-1.5 border-t border-[var(--color-border)]">
        <Info className="w-3 h-3 text-[var(--color-fg-subtle)] shrink-0" />
        <span>
          Server-computed from verified audio/video attendance logs. Anti-gaming enforced: reviews cannot be submitted for undelivered sessions.
        </span>
      </div>
    </div>
  );
}
