"use client";

import React, { useEffect, useState } from "react";
import {
  Award,
  CheckCircle2,
  CalendarCheck,
  Flame,
  Users,
  ShoppingBag,
  ShieldCheck,
  Info,
  Clock,
} from "lucide-react";
import { FoundersService, type FounderStatsResponse } from "@/lib/api";

export interface FounderRecordCardProps {
  initialRecord?: FounderStatsResponse | null;
  className?: string;
}

export function FounderRecordCard({
  initialRecord,
  className = "",
}: FounderRecordCardProps) {
  // Fetched result; loading/error are derived rather than reset inside the effect.
  const [loaded, setLoaded] = useState<{
    record: FounderStatsResponse | null;
    error: string | null;
  } | null>(null);
  const record = initialRecord ?? loaded?.record ?? null;
  const error = initialRecord ? null : (loaded?.error ?? null);
  const isLoading = !initialRecord && loaded === null;

  useEffect(() => {
    if (initialRecord) return;
    let isMounted = true;

    FoundersService.getMyFounderRecordApiV1FoundersMeRecordGet()
      .then((data) => {
        if (isMounted) setLoaded({ record: data, error: null });
      })
      .catch((err) => {
        if (isMounted) {
          console.error("Failed to load founder record:", err);
          setLoaded({ record: null, error: "Could not load your founder record." });
        }
      });

    return () => {
      isMounted = false;
    };
  }, [initialRecord]);

  if (isLoading) {
    return (
      <div
        data-testid="founder-record-loading"
        className={`rounded-[var(--radius-lg)] border border-[var(--color-ink)] bg-[var(--color-surface)] p-5 animate-pulse space-y-4 ${className}`}
      >
        <div className="h-5 bg-[var(--color-surface-subtle)] rounded w-1/3" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-20 bg-[var(--color-surface-subtle)] rounded-[var(--radius-md)]" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !record) {
    return null;
  }

  const verifiedHours =
    record.verified_session_minutes && record.verified_session_minutes > 0
      ? (record.verified_session_minutes / 60).toFixed(1)
      : "0";

  return (
    <section
      data-testid="founder-record-card"
      aria-label="Founder Record"
      className={`rounded-[var(--radius-lg)] border border-[var(--color-ink)] bg-[var(--color-surface)] p-5 shadow-[var(--shadow-sm)] space-y-4 ${className}`}
    >
      {/* Title & Privacy Tag */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-[var(--color-violet)]/15 text-[var(--color-violet)] flex items-center justify-center font-bold">
            <Award className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-display text-[1.4rem] leading-none text-[var(--color-fg)]">
              Verified Founder Record
            </h2>
            <p className="text-2xs text-[var(--color-fg-muted)] mt-0.5">
              Server-computed milestones from your real execution on Hunar
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-2xs font-semibold border border-emerald-500/20">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Shared With Booked Mentors Only</span>
        </div>
      </div>

      {/* Milestones Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {/* Milestone 1: Launch Plan Approval */}
        <div
          data-testid="founder-stat-plan"
          className="p-3 rounded-[var(--radius-md)] bg-[var(--color-surface-sunken)] border border-[var(--color-border)] flex flex-col justify-between"
        >
          <div className="flex items-center gap-1.5 text-2xs text-[var(--color-fg-muted)]">
            <CheckCircle2
              className={`w-3.5 h-3.5 ${
                record.plan_approved ? "text-emerald-600" : "text-[var(--color-fg-subtle)]"
              }`}
            />
            <span>Launch Plan</span>
          </div>
          <div className="mt-2">
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded text-2xs font-bold ${
                record.plan_approved
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "bg-[var(--color-surface-subtle)] text-[var(--color-fg-muted)]"
              }`}
            >
              {record.plan_approved ? "Approved" : "In Progress"}
            </span>
          </div>
          <span className="text-3xs text-[var(--color-fg-subtle)] mt-1">
            30-day roadmap
          </span>
        </div>

        {/* Milestone 2: Posts Published */}
        <div
          data-testid="founder-stat-posts"
          className="p-3 rounded-[var(--radius-md)] bg-[var(--color-surface-sunken)] border border-[var(--color-border)] flex flex-col justify-between"
        >
          <div className="flex items-center gap-1.5 text-2xs text-[var(--color-fg-muted)]">
            <CalendarCheck className="w-3.5 h-3.5 text-[var(--color-violet)]" />
            <span>Posts Published</span>
          </div>
          <div className="mt-2">
            <span className="text-lg font-bold text-[var(--color-fg)]">
              {record.posts_published ?? 0}
            </span>
            <span className="text-2xs text-[var(--color-fg-muted)] ml-1">posts</span>
          </div>
          <span className="text-3xs text-[var(--color-fg-subtle)] mt-1">
            Social catalog
          </span>
        </div>

        {/* Milestone 3: Active Day Streak */}
        <div
          data-testid="founder-stat-streak"
          className="p-3 rounded-[var(--radius-md)] bg-[var(--color-surface-sunken)] border border-[var(--color-border)] flex flex-col justify-between"
        >
          <div className="flex items-center gap-1.5 text-2xs text-[var(--color-fg-muted)]">
            <Flame className="w-3.5 h-3.5 text-amber-500" />
            <span>Active Streak</span>
          </div>
          <div className="mt-2 flex items-center gap-1">
            <span className="text-lg font-bold text-[var(--color-fg)]">
              {record.active_day_streak ?? 0}
            </span>
            <span className="text-2xs text-[var(--color-fg-muted)]">days 🔥</span>
          </div>
          <span className="text-3xs text-[var(--color-fg-subtle)] mt-1">
            Daily engagement
          </span>
        </div>

        {/* Milestone 4: Sessions Attended */}
        <div
          data-testid="founder-stat-sessions"
          className="p-3 rounded-[var(--radius-md)] bg-[var(--color-surface-sunken)] border border-[var(--color-border)] flex flex-col justify-between"
        >
          <div className="flex items-center gap-1.5 text-2xs text-[var(--color-fg-muted)]">
            <Users className="w-3.5 h-3.5 text-blue-500" />
            <span>Mentoring Sessions</span>
          </div>
          <div className="mt-2">
            <span className="text-lg font-bold text-[var(--color-fg)]">
              {record.sessions_attended ?? 0}
            </span>
            <span className="text-2xs text-[var(--color-fg-muted)] ml-1">
              ({verifiedHours}h)
            </span>
          </div>
          <span className="text-3xs text-[var(--color-fg-subtle)] mt-1">
            Verified attendance
          </span>
        </div>

        {/* Milestone 5: Customer Orders Confirmed */}
        <div
          data-testid="founder-stat-orders"
          className="p-3 rounded-[var(--radius-md)] bg-[var(--color-surface-sunken)] border border-[var(--color-border)] flex flex-col justify-between"
        >
          <div className="flex items-center gap-1.5 text-2xs text-[var(--color-fg-muted)]">
            <ShoppingBag className="w-3.5 h-3.5 text-emerald-600" />
            <span>Confirmed Orders</span>
          </div>
          <div className="mt-2">
            <span className="text-lg font-bold text-[var(--color-fg)]">
              {record.confirmed_orders_count ?? 0}
            </span>
            <span className="text-2xs text-[var(--color-fg-muted)] ml-1">orders</span>
          </div>
          <span className="text-3xs text-[var(--color-fg-subtle)] mt-1">
            Customer verified
          </span>
        </div>
      </div>

      {/* Explanatory note */}
      <div className="flex items-center gap-1.5 text-3xs text-[var(--color-fg-subtle)] pt-1">
        <Info className="w-3 h-3 shrink-0" />
        <span>
          Your founder record is never published to public leaderboards. It helps your booked mentors understand your execution trajectory and tailor their advice.
        </span>
      </div>
    </section>
  );
}
