"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Users,
  CheckCircle,
  Share2,
  Calendar,
  AlertTriangle,
  RotateCw,
  Copy,
  Check,
  MessageSquare,
  LifeBuoy,
  Star,
  Activity,
  ArrowLeft,
  Search,
  ExternalLink,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import {
  AdminService,
  type PilotDashboardResponse,
  type PilotParticipantItem,
  type ClientErrorResponse,
} from "@/lib/api";

export default function PilotCohortDashboardPage() {
  const [dashboard, setDashboard] = useState<PilotDashboardResponse | null>(null);
  const [clientErrors, setClientErrors] = useState<ClientErrorResponse[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState<number>(0);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [stageFilter, setStageFilter] = useState<string>("all");

  // Loading is switched on by whoever asks for a reload, not inside the effect.
  const reload = () => {
    setIsLoading(true);
    setError(null);
    setRefreshKey((k) => k + 1);
  };

  useEffect(() => {
    let ignore = false;

    Promise.all([
      AdminService.getAdminPilotDashboardApiV1AdminPilotDashboardGet(),
      AdminService.getAdminPilotClientErrorsApiV1AdminPilotErrorsGet({ page: 1, pageSize: 20 }),
    ])
      .then(([dashRes, errRes]) => {
        if (!ignore) {
          setDashboard(dashRes);
          setClientErrors(errRes.items || []);
          setIsLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!ignore) {
          const msg =
            err instanceof Error ? err.message : "Failed to load pilot metrics. Please try again.";
          setError(msg);
          setIsLoading(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, [refreshKey]);

  const handleCopyInviteCode = () => {
    if (!dashboard?.invite_code) return;
    navigator.clipboard.writeText(dashboard.invite_code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const participants = dashboard?.participants || [];
  const filteredParticipants = participants.filter((p) => {
    const matchesSearch =
      searchQuery === "" ||
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.business_name && p.business_name.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesStage = stageFilter === "all" || p.stage === stageFilter;
    return matchesSearch && matchesStage;
  });

  const total = dashboard?.total_signed_up || 0;
  const getPercentage = (count: number) => {
    if (total === 0) return 0;
    return Math.round((count / total) * 100);
  };

  return (
    <AppShell
      role="super_admin"
      userName="Super Admin"
      pageTitle="Pilot Cohort Dashboard"
    >
      <div className="space-y-6">
        {/* Navigation & Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <Link
              href="/admin/cohort"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-accent)] hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Cohort Batches</span>
            </Link>
            <h1 className="text-xl font-bold text-[var(--color-fg)] flex items-center gap-2">
              <span>{dashboard?.program_name || "Hunar Pilot Cohort 2026"}</span>
              <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-purple-500/10 text-purple-600 border border-purple-500/20">
                Active Pilot
              </span>
            </h1>
            <p className="text-xs text-[var(--color-fg-muted)]">
              Real-time funnel conversion, participant progression, and telemetry for the pilot cohort.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {/* Invite Code Pill */}
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)] border border-[var(--color-border)] text-xs">
              <span className="text-[var(--color-fg-subtle)]">Invite Code:</span>
              <strong className="font-mono text-[var(--color-fg)]">
                {dashboard?.invite_code || "PILOT2026"}
              </strong>
              <button
                onClick={handleCopyInviteCode}
                aria-label="Copy invite code"
                className="p-1 text-[var(--color-fg-subtle)] hover:text-[var(--color-fg)]"
              >
                {copiedCode ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            {/* Refresh */}
            <button
              onClick={reload}
              disabled={isLoading}
              className="p-2 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-fg-muted)] hover:text-[var(--color-fg)] transition-colors disabled:opacity-50"
              title="Refresh metrics"
            >
              <RotateCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-[var(--radius-md)] bg-rose-500/10 border border-rose-500/20 text-rose-600 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Funnel Stage Progression Visualizer */}
        <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-[var(--shadow-sm)] space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[var(--color-fg)] flex items-center gap-2">
              <Activity className="w-4 h-4 text-[var(--color-accent)]" />
              <span>Pilot Cohort Conversion Funnel</span>
            </h2>
            <span className="text-xs text-[var(--color-fg-muted)]">
              {total} Total Enrolled
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
            {/* Step 1: Signed Up */}
            <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs text-[var(--color-fg-muted)]">
                <span className="font-semibold">1. Signed Up</span>
                <Users className="w-3.5 h-3.5 text-blue-500" />
              </div>
              <div className="text-xl font-black text-[var(--color-fg)]">
                {total}
              </div>
              <div className="w-full bg-[var(--color-border)] h-1.5 rounded-full overflow-hidden">
                <div className="bg-blue-500 h-full w-full" />
              </div>
              <div className="text-2xs text-[var(--color-fg-subtle)] font-medium">
                100% Cohort Entry
              </div>
            </div>

            {/* Step 2: Plan Approved */}
            <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs text-[var(--color-fg-muted)]">
                <span className="font-semibold">2. Plan Approved</span>
                <CheckCircle className="w-3.5 h-3.5 text-emerald-500" />
              </div>
              <div className="text-xl font-black text-[var(--color-fg)]">
                {dashboard?.plan_approved_count ?? 0}
              </div>
              <div className="w-full bg-[var(--color-border)] h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-emerald-500 h-full transition-all"
                  style={{ width: `${getPercentage(dashboard?.plan_approved_count ?? 0)}%` }}
                />
              </div>
              <div className="text-2xs text-[var(--color-fg-subtle)] font-medium">
                {getPercentage(dashboard?.plan_approved_count ?? 0)}% Conversion
              </div>
            </div>

            {/* Step 3: First Post */}
            <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs text-[var(--color-fg-muted)]">
                <span className="font-semibold">3. First Post</span>
                <Share2 className="w-3.5 h-3.5 text-indigo-500" />
              </div>
              <div className="text-xl font-black text-[var(--color-fg)]">
                {dashboard?.first_post_count ?? 0}
              </div>
              <div className="w-full bg-[var(--color-border)] h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-indigo-500 h-full transition-all"
                  style={{ width: `${getPercentage(dashboard?.first_post_count ?? 0)}%` }}
                />
              </div>
              <div className="text-2xs text-[var(--color-fg-subtle)] font-medium">
                {getPercentage(dashboard?.first_post_count ?? 0)}% Conversion
              </div>
            </div>

            {/* Step 4: Session Booked */}
            <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs text-[var(--color-fg-muted)]">
                <span className="font-semibold">4. Session Booked</span>
                <Calendar className="w-3.5 h-3.5 text-amber-500" />
              </div>
              <div className="text-xl font-black text-[var(--color-fg)]">
                {dashboard?.first_session_booked_count ?? 0}
              </div>
              <div className="w-full bg-[var(--color-border)] h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-amber-500 h-full transition-all"
                  style={{ width: `${getPercentage(dashboard?.first_session_booked_count ?? 0)}%` }}
                />
              </div>
              <div className="text-2xs text-[var(--color-fg-subtle)] font-medium">
                {getPercentage(dashboard?.first_session_booked_count ?? 0)}% Conversion
              </div>
            </div>

            {/* Step 5: Session Completed */}
            <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs text-[var(--color-fg-muted)]">
                <span className="font-semibold">5. Completed</span>
                <Check className="w-3.5 h-3.5 text-purple-500" />
              </div>
              <div className="text-xl font-black text-[var(--color-fg)]">
                {dashboard?.first_session_completed_count ?? 0}
              </div>
              <div className="w-full bg-[var(--color-border)] h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-purple-500 h-full transition-all"
                  style={{ width: `${getPercentage(dashboard?.first_session_completed_count ?? 0)}%` }}
                />
              </div>
              <div className="text-2xs text-[var(--color-fg-subtle)] font-medium">
                {getPercentage(dashboard?.first_session_completed_count ?? 0)}% Conversion
              </div>
            </div>
          </div>
        </div>

        {/* Engagement & Quality Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-1">
            <div className="flex items-center justify-between text-xs text-[var(--color-fg-muted)]">
              <span>Messages Sent</span>
              <MessageSquare className="w-4 h-4 text-[var(--color-accent)]" />
            </div>
            <div className="text-2xl font-bold text-[var(--color-fg)]">
              {dashboard?.total_messages_sent ?? 0}
            </div>
            <p className="text-2xs text-[var(--color-fg-subtle)]">
              Peer and mentor communications
            </p>
          </div>

          <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-1">
            <div className="flex items-center justify-between text-xs text-[var(--color-fg-muted)]">
              <span>Support Chats</span>
              <LifeBuoy className="w-4 h-4 text-sky-500" />
            </div>
            <div className="text-2xl font-bold text-[var(--color-fg)]">
              {dashboard?.support_chats_opened ?? 0}
            </div>
            <p className="text-2xs text-[var(--color-fg-subtle)]">
              Participants seeking staff assistance
            </p>
          </div>

          <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-1">
            <div className="flex items-center justify-between text-xs text-[var(--color-fg-muted)]">
              <span>Feedback Rating</span>
              <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
            </div>
            <div className="text-2xl font-bold text-[var(--color-fg)] flex items-center gap-1.5">
              <span>{(dashboard?.avg_feedback_rating ?? 0).toFixed(1)}</span>
              <span className="text-xs text-[var(--color-fg-subtle)] font-normal">
                ({dashboard?.feedback_count ?? 0} responses)
              </span>
            </div>
            <p className="text-2xs text-[var(--color-fg-subtle)]">
              Average 1-tap rating score out of 5
            </p>
          </div>

          <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-1">
            <div className="flex items-center justify-between text-xs text-[var(--color-fg-muted)]">
              <span>Client Errors</span>
              <AlertTriangle className="w-4 h-4 text-rose-500" />
            </div>
            <div className="text-2xl font-bold text-[var(--color-fg)]">
              {dashboard?.error_count ?? 0}
            </div>
            <p className="text-2xs text-[var(--color-fg-subtle)]">
              Frontend uncaught crashes captured
            </p>
          </div>
        </div>

        {/* Participants Table */}
        <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden shadow-[var(--shadow-sm)]">
          <div className="p-4 border-b border-[var(--color-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[var(--color-fg)]">
                Pilot Participants ({filteredParticipants.length})
              </h3>
              <p className="text-xs text-[var(--color-fg-muted)]">
                Track each participant’s progress through launch milestones.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--color-fg-subtle)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search participant..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-8 pr-3 py-1.5 text-xs rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-[var(--color-fg)] focus:outline-none focus:ring-1 focus:ring-[var(--color-accent)]"
                />
              </div>

              <select
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-[var(--color-fg)] focus:outline-none"
              >
                <option value="all">All Stages</option>
                <option value="signed_up">Signed Up</option>
                <option value="plan_approved">Plan Approved</option>
                <option value="first_post">First Post</option>
                <option value="session_booked">Session Booked</option>
                <option value="session_completed">Session Completed</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--color-surface-subtle)] text-[var(--color-fg-subtle)] font-semibold border-b border-[var(--color-border)]">
                <tr>
                  <th className="px-4 py-3">Participant</th>
                  <th className="px-4 py-3">Business</th>
                  <th className="px-4 py-3">Stage</th>
                  <th className="px-4 py-3">Plan Approved</th>
                  <th className="px-4 py-3">Posts</th>
                  <th className="px-4 py-3">Sessions (Booked / Done)</th>
                  <th className="px-4 py-3">Joined Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {filteredParticipants.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-[var(--color-fg-muted)]">
                      No participants match the selected filter.
                    </td>
                  </tr>
                ) : (
                  filteredParticipants.map((p) => (
                    <tr
                      key={p.user_id}
                      className="hover:bg-[var(--color-surface-subtle)] transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[var(--color-fg)]">{p.name}</div>
                        <div className="text-2xs text-[var(--color-fg-subtle)]">{p.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        {p.business_name ? (
                          <div>
                            <div className="font-medium text-[var(--color-fg)]">{p.business_name}</div>
                            <div className="text-2xs text-[var(--color-fg-subtle)]">
                              {p.niche} • {p.city || "Pakistan"}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[var(--color-fg-subtle)] italic">No business yet</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-2xs font-semibold ${
                            p.stage === "session_completed"
                              ? "bg-purple-500/10 text-purple-600 border border-purple-500/20"
                              : p.stage === "session_booked"
                              ? "bg-amber-500/10 text-amber-600 border border-amber-500/20"
                              : p.stage === "first_post"
                              ? "bg-indigo-500/10 text-indigo-600 border border-indigo-500/20"
                              : p.stage === "plan_approved"
                              ? "bg-emerald-500/10 text-emerald-600 border border-emerald-500/20"
                              : "bg-blue-500/10 text-blue-600 border border-blue-500/20"
                          }`}
                        >
                          {p.stage.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {p.plan_approved ? (
                          <span className="text-emerald-600 font-semibold inline-flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" />
                            <span>Approved</span>
                          </span>
                        ) : (
                          <span className="text-[var(--color-fg-subtle)]">Pending</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-semibold text-[var(--color-fg)]">
                        {p.posts_published ?? 0}
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-semibold text-[var(--color-fg)]">
                          {p.sessions_booked ?? 0}
                        </span>
                        <span className="text-[var(--color-fg-subtle)]"> booked / </span>
                        <span className="font-semibold text-emerald-600">
                          {p.sessions_completed ?? 0}
                        </span>
                        <span className="text-[var(--color-fg-subtle)]"> completed</span>
                      </td>
                      <td className="px-4 py-3 text-[var(--color-fg-muted)]">
                        {new Date(p.joined_at).toLocaleDateString("en-GB", {
                          day: "numeric",
                          month: "short",
                        })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Client Errors Telemetry Section */}
        {clientErrors.length > 0 && (
          <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-[var(--shadow-sm)] space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--color-fg)] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-500" />
                <span>Captured Client Crash Telemetry ({clientErrors.length})</span>
              </h3>
              <span className="text-2xs text-[var(--color-fg-muted)]">
                Most recent uncaught frontend errors
              </span>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {clientErrors.map((err) => (
                <div
                  key={err.id}
                  className="p-3 rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)] border border-[var(--color-border)] space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between text-rose-600 font-semibold">
                    <span className="truncate max-w-lg">{err.message}</span>
                    <span className="text-2xs text-[var(--color-fg-subtle)] font-normal">
                      {new Date(err.created_at).toLocaleTimeString()}
                    </span>
                  </div>
                  <div className="text-2xs text-[var(--color-fg-muted)] flex items-center gap-2">
                    <span className="font-mono truncate">{err.url}</span>
                  </div>
                  {err.stack && (
                    <pre className="text-3xs text-[var(--color-fg-subtle)] bg-[var(--color-surface)] p-2 rounded overflow-x-auto font-mono">
                      {err.stack.slice(0, 300)}
                    </pre>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
