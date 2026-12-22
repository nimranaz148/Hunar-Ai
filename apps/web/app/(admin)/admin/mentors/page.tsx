"use client";

import React, { useEffect, useState, useMemo, useCallback } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { FormField } from "@/components/ui/FormField";
import { MentorTierBadge } from "@/components/mentor/MentorTierBadge";
import { formatDate } from "@/lib/format";
import {
  AdminService,
  MentorsService,
  ApiError,
  type PendingMentorApplicationItem,
  type UpdateVerificationCheckRequest,
  type MentorSummaryResponse,
  type MentorStatsResponse,
  TierOverrideRequest,
} from "@/lib/api";
import {
  Search,
  CheckCircle,
  XCircle,
  Clock,
  MapPin,
  Tag,
  AlertTriangle,
  RefreshCw,
  X,
  Send,
  ShieldCheck,
  ShieldAlert,
  Sparkles,
  SlidersHorizontal,
  Info,
  Star,
  Users,
  Repeat,
} from "lucide-react";

export default function MentorApprovalsPage() {
  const [activeTab, setActiveTab] = useState<"applications" | "tiers" | "suspicious">("applications");

  // Pending Applications
  const [applications, setApplications] = useState<PendingMentorApplicationItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState("");
  const [nicheFilter, setNicheFilter] = useState("");

  // Decline Modal
  const [declineTarget, setDeclineTarget] = useState<PendingMentorApplicationItem | null>(null);
  const [declineReason, setDeclineReason] = useState("");
  const [isSubmittingDecline, setIsSubmittingDecline] = useState(false);

  // Approving state
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [updatingCheckKey, setUpdatingCheckKey] = useState<string | null>(null);

  // Tiers and Track Record state
  const [activeMentors, setActiveMentors] = useState<MentorSummaryResponse[]>([]);
  const [mentorStatsMap, setMentorStatsMap] = useState<Record<string, MentorStatsResponse>>({});
  const [isLoadingTiers, setIsLoadingTiers] = useState(false);

  // Suspicious mentors state
  const [suspiciousMentors, setSuspiciousMentors] = useState<MentorStatsResponse[]>([]);
  const [isLoadingSuspicious, setIsLoadingSuspicious] = useState(false);

  // Recompute state
  const [isRecomputing, setIsRecomputing] = useState(false);

  // Tier Override Modal state
  const [overrideTarget, setOverrideTarget] = useState<{
    id: string;
    name: string;
    currentTier?: string;
    currentOverride?: string | null;
  } | null>(null);
  const [selectedTier, setSelectedTier] = useState<string>("rising");
  const [overrideReason, setOverrideReason] = useState<string>("");
  const [isSubmittingOverride, setIsSubmittingOverride] = useState(false);

  const [refreshKey, setRefreshKey] = useState(0);
  // Loading flags are switched on by whoever asks for data, not inside the effects.
  const triggerRefresh = useCallback(() => {
    setIsLoading(true);
    if (activeTab === "tiers") setIsLoadingTiers(true);
    if (activeTab === "suspicious") setIsLoadingSuspicious(true);
    setRefreshKey((k) => k + 1);
  }, [activeTab]);

  const openTab = (tab: typeof activeTab) => {
    if (tab === activeTab) return;
    if (tab === "tiers") setIsLoadingTiers(true);
    if (tab === "suspicious") setIsLoadingSuspicious(true);
    setActiveTab(tab);
  };

  const handleUpdateCheck = async (
    mentorId: string,
    checkKey: string,
    newStatus: "passed" | "failed" | "pending",
    notes?: string
  ) => {
    setUpdatingCheckKey(`${mentorId}:${checkKey}`);
    try {
      await AdminService.updateVerificationCheckApiV1AdminMentorsMentorIdChecksCheckKeyPut({
        mentorId,
        checkKey,
        requestBody: { status: newStatus as UpdateVerificationCheckRequest.status, notes },
      });
      triggerRefresh();
    } catch {
      setError("Failed to update verification check status.");
    } finally {
      setUpdatingCheckKey(null);
    }
  };

  // Load Pending Applications
  useEffect(() => {
    let ignore = false;

    AdminService.getPendingMentorApplicationsApiV1AdminMentorsPendingGet()
      .then((data) => {
        if (!ignore) {
          setApplications(data);
          setError(null);
          setIsLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!ignore) {
          if (err instanceof ApiError) {
            setError(err.message || "Failed to load pending mentor applications.");
          } else {
            setError("Unable to connect to the administration service.");
          }
          setIsLoading(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, [refreshKey]);

  // Load Active Mentors and their Stats for Tiers Tab
  useEffect(() => {
    if (activeTab !== "tiers") return;
    let ignore = false;

    MentorsService.browseMentorsApiV1MentorsGet({ page: 1, pageSize: 50, hideDemo: false })
      .then(async (resp) => {
        if (ignore) return;
        const mentors = resp.items || [];
        setActiveMentors(mentors);

        // Fetch stats in parallel for the active mentors
        const statsEntries = await Promise.all(
          mentors.map(async (m) => {
            try {
              const stats = await MentorsService.getMentorStatsApiV1MentorsMentorIdStatsGet({
                mentorId: m.id,
              });
              return [m.id, stats] as const;
            } catch {
              return null;
            }
          })
        );

        if (!ignore) {
          const map: Record<string, MentorStatsResponse> = {};
          for (const entry of statsEntries) {
            if (entry) {
              map[entry[0]] = entry[1];
            }
          }
          setMentorStatsMap(map);
          setIsLoadingTiers(false);
        }
      })
      .catch((err) => {
        if (!ignore) {
          console.error("Failed to load active mentors for tier management:", err);
          setIsLoadingTiers(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, [activeTab, refreshKey]);

  // Load Suspicious Mentors for Anti-Gaming Tab
  useEffect(() => {
    if (activeTab !== "suspicious") return;
    let ignore = false;

    AdminService.listSuspiciousMentorsApiV1AdminMentorsSuspiciousGet()
      .then((data) => {
        if (!ignore) {
          setSuspiciousMentors(data || []);
          setIsLoadingSuspicious(false);
        }
      })
      .catch((err) => {
        if (!ignore) {
          console.error("Failed to load suspicious mentors:", err);
          setIsLoadingSuspicious(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, [activeTab, refreshKey]);

  // Recompute Stats Handler
  const handleRecomputeStats = async () => {
    setIsRecomputing(true);
    setActionSuccess(null);
    setError(null);
    try {
      const res = await AdminService.triggerStatsRecomputeApiV1AdminStatsRecomputePost();
      setActionSuccess(
        `Recomputed stats: ${res.mentors_computed} mentors and ${res.founders_computed} founders computed (${res.tier_changes} tier changes).`
      );
      triggerRefresh();
    } catch {
      setError("Failed to trigger platform track record recomputation.");
    } finally {
      setIsRecomputing(false);
    }
  };

  // Tier Override Submission
  const handleConfirmOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!overrideTarget) return;

    if (!overrideReason.trim()) {
      setError("Please provide an audit justification reason for this tier override.");
      return;
    }

    setIsSubmittingOverride(true);
    setError(null);
    try {
      const res = await AdminService.setMentorTierOverrideApiV1AdminMentorsMentorIdTierOverridePost({
        mentorId: overrideTarget.id,
        requestBody: {
          tier: selectedTier as TierOverrideRequest.tier,
          reason: overrideReason.trim(),
        },
      });
      setActionSuccess(
        `Tier override updated for mentor. Effective tier is now "${res.effective_tier}".`
      );
      setOverrideTarget(null);
      setOverrideReason("");
      triggerRefresh();
    } catch (err: unknown) {
      if (err instanceof ApiError && err.body && typeof err.body === "object" && "detail" in err.body) {
        setError(String((err.body as { detail: string }).detail));
      } else {
        setError("Failed to set mentor tier override.");
      }
    } finally {
      setIsSubmittingOverride(false);
    }
  };

  // Filtered applications
  const filteredApplications = useMemo(() => {
    return applications.filter((app) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        app.name.toLowerCase().includes(q) ||
        app.email.toLowerCase().includes(q) ||
        (app.city && app.city.toLowerCase().includes(q)) ||
        (app.bio && app.bio.toLowerCase().includes(q)) ||
        app.niches.some((n) => n.toLowerCase().includes(q));

      const matchesNiche =
        !nicheFilter ||
        app.niches.some((n) => n.toLowerCase() === nicheFilter.toLowerCase());

      return matchesSearch && matchesNiche;
    });
  }, [applications, searchQuery, nicheFilter]);

  const allNiches = useMemo(() => {
    const set = new Set<string>();
    applications.forEach((a) => a.niches.forEach((n) => set.add(n)));
    return Array.from(set).sort();
  }, [applications]);

  // 1-Click Approve Handler
  const handleApprove = async (app: PendingMentorApplicationItem) => {
    setApprovingId(app.id);
    setActionSuccess(null);
    setError(null);
    try {
      const res = await AdminService.approveMentorApplicationApiV1AdminMentorsMentorIdApprovePost({
        mentorId: app.id,
      });
      setActionSuccess(res.message || `Mentor "${app.name}" approved successfully.`);
      triggerRefresh();
    } catch (err: unknown) {
      if (err instanceof ApiError && err.body && typeof err.body === "object" && "detail" in err.body) {
        setError(String((err.body as { detail: string }).detail));
      } else {
        setError(`Failed to approve mentor "${app.name}".`);
      }
    } finally {
      setApprovingId(null);
    }
  };

  // Submit Decline
  const handleConfirmDecline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!declineTarget) return;

    setIsSubmittingDecline(true);
    setError(null);
    try {
      const res = await AdminService.declineMentorApplicationApiV1AdminMentorsMentorIdDeclinePost({
        mentorId: declineTarget.id,
        reason: declineReason.trim() || undefined,
      });
      setActionSuccess(res.message || `Application for "${declineTarget.name}" has been declined.`);
      setDeclineTarget(null);
      setDeclineReason("");
      triggerRefresh();
    } catch (err: unknown) {
      if (err instanceof ApiError && err.body && typeof err.body === "object" && "detail" in err.body) {
        setError(String((err.body as { detail: string }).detail));
      } else {
        setError("Failed to decline mentor application.");
      }
    } finally {
      setIsSubmittingDecline(false);
    }
  };

  return (
    <AppShell
      role="super_admin"
      userName="Super Admin"
      pageTitle="Mentor Approvals"
      actions={
        <div className="flex items-center gap-2">
          <button
            onClick={handleRecomputeStats}
            disabled={isRecomputing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[var(--color-fg-inverse)] bg-[var(--color-accent)] rounded-[var(--radius-md)] hover:bg-[var(--color-accent-hover)] transition-colors disabled:opacity-50"
            title="Recompute track records & tiers for all mentors and founders"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRecomputing ? "animate-spin" : ""}`} />
            <span>{isRecomputing ? "Recomputing..." : "Recompute All Stats"}</span>
          </button>
          <button
            onClick={triggerRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--color-fg)] bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-md)] hover:bg-[var(--color-canvas)] transition-colors"
            title="Refresh current view"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Header Banner */}
        <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-[var(--shadow-sm)]">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-[var(--color-fg)]">
                Mentor Governance, Track Record &amp; Tiers
              </h2>
              <p className="text-sm text-[var(--color-fg-muted)] mt-1">
                Manage applications, audit anti-gaming patterns, and oversee server-computed tiers.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="px-3 py-2 bg-[var(--color-canvas)] border border-[var(--color-border)] rounded-[var(--radius-md)] text-center">
                <span className="block text-xs text-[var(--color-fg-muted)]">Pending</span>
                <span className="text-lg font-bold text-[var(--color-accent)]">
                  {applications.length}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-[var(--color-border)] gap-6">
          <button
            onClick={() => openTab("applications")}
            className={`pb-3 text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 ${
              activeTab === "applications"
                ? "text-[var(--color-accent)] border-[var(--color-accent)]"
                : "text-[var(--color-fg-muted)] border-transparent hover:text-[var(--color-fg)]"
            }`}
          >
            <span>Pending Approvals</span>
            <span className="px-1.5 py-0.5 rounded-full text-2xs bg-[var(--color-surface-subtle)] text-[var(--color-fg-muted)]">
              {applications.length}
            </span>
          </button>
          <button
            onClick={() => openTab("tiers")}
            className={`pb-3 text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 ${
              activeTab === "tiers"
                ? "text-[var(--color-accent)] border-[var(--color-accent)]"
                : "text-[var(--color-fg-muted)] border-transparent hover:text-[var(--color-fg)]"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Track Record &amp; Tiers</span>
          </button>
          <button
            onClick={() => openTab("suspicious")}
            className={`pb-3 text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 ${
              activeTab === "suspicious"
                ? "text-[var(--color-accent)] border-[var(--color-accent)]"
                : "text-[var(--color-fg-muted)] border-transparent hover:text-[var(--color-fg)]"
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
            <span>Anti-Gaming Flags</span>
            {suspiciousMentors.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-2xs bg-amber-500/20 text-amber-700 dark:text-amber-300 font-bold">
                {suspiciousMentors.length}
              </span>
            )}
          </button>
        </div>

        {/* Feedback Alerts */}
        {actionSuccess && (
          <div className="p-4 rounded-[var(--radius-md)] bg-[var(--color-success-subtle)] border border-[var(--color-success)] text-[var(--color-success-fg)] text-sm flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle className="w-5 h-5 flex-shrink-0" />
              <span>{actionSuccess}</span>
            </div>
            <button
              onClick={() => setActionSuccess(null)}
              className="text-[var(--color-success-fg)] hover:opacity-80"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {error && (
          <div className="p-4 rounded-[var(--radius-md)] bg-[var(--color-danger-subtle)] border border-[var(--color-danger)] text-[var(--color-danger-fg)] text-sm flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 flex-shrink-0" />
              <span>{error}</span>
            </div>
            <button
              onClick={() => setError(null)}
              className="text-[var(--color-danger-fg)] hover:opacity-80"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* TAB 1: PENDING APPLICATIONS */}
        {activeTab === "applications" && (
          <div className="space-y-4">
            {/* Filters and Search Bar */}
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-fg-subtle)]" />
                <input
                  type="text"
                  placeholder="Search by name, email, niche, or city..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-sm bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-md)] focus:outline-none focus:border-[var(--color-border-focus)] text-[var(--color-fg)]"
                />
              </div>

              {allNiches.length > 0 && (
                <select
                  value={nicheFilter}
                  onChange={(e) => setNicheFilter(e.target.value)}
                  className="px-3 py-2 text-sm bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-md)] focus:outline-none focus:border-[var(--color-border-focus)] text-[var(--color-fg)]"
                >
                  <option value="">All Niches</option>
                  {allNiches.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Loading State */}
            {isLoading ? (
              <div className="space-y-4">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-32 rounded-[var(--radius-lg)] bg-[var(--color-surface)] border border-[var(--color-border)] animate-pulse"
                  />
                ))}
              </div>
            ) : filteredApplications.length === 0 ? (
              <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-12 text-center">
                <div className="w-12 h-12 rounded-full bg-[var(--color-canvas)] text-[var(--color-fg-muted)] mx-auto flex items-center justify-center mb-4">
                  <CheckCircle className="w-6 h-6 text-[var(--color-success)]" />
                </div>
                <h3 className="text-base font-bold text-[var(--color-fg)]">
                  No Pending Applications
                </h3>
                <p className="text-sm text-[var(--color-fg-muted)] mt-1 max-w-sm mx-auto">
                  {searchQuery || nicheFilter
                    ? "No applications matched your search criteria."
                    : "All mentor registration applications have been reviewed and approved."}
                </p>
              </div>
            ) : (
              /* List of Applications */
              <div className="space-y-4">
                {filteredApplications.map((app) => (
                  <div
                    key={app.id}
                    className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-[var(--shadow-sm)] hover:border-[var(--color-border-focus)] transition-colors"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                      {/* Left info column */}
                      <div className="space-y-3 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-[var(--color-fg)]">
                            {app.name}
                          </h3>
                          <StatusBadge status={app.mentor_status} />
                          {app.years_of_experience ? (
                            <span className="px-2 py-0.5 rounded text-2xs font-semibold bg-[var(--color-violet)]/10 text-[var(--color-violet)]">
                              {app.years_of_experience} yrs exp
                            </span>
                          ) : null}
                          <span className="text-xs text-[var(--color-fg-muted)] flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            Applied {formatDate(app.created_at)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--color-fg-muted)]">
                          <span>{app.email}</span>
                          {app.city && (
                            <span className="flex items-center gap-1">
                              <MapPin className="w-3 h-3" />
                              {app.city}
                            </span>
                          )}
                          {app.intro_video_url && (
                            <a
                              href={app.intro_video_url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[var(--color-violet)] hover:underline flex items-center gap-1"
                            >
                              Intro Video ↗
                            </a>
                          )}
                        </div>

                        {app.outcome_statement && (
                          <div className="p-2.5 rounded-[var(--radius-md)] bg-[var(--color-canvas)] border border-[var(--color-border)] text-xs text-[var(--color-fg)]">
                            <span className="font-semibold block text-[var(--color-fg-muted)] text-2xs uppercase">
                              Mentorship Outcome:
                            </span>
                            {app.outcome_statement}
                          </div>
                        )}

                        {app.bio && (
                          <p className="text-sm text-[var(--color-fg)] leading-relaxed line-clamp-3">
                            {app.bio}
                          </p>
                        )}

                        {/* Portfolio Links */}
                        {app.portfolio_links && app.portfolio_links.length > 0 && (
                          <div className="flex flex-wrap gap-2 text-xs">
                            <span className="text-2xs text-[var(--color-fg-muted)] uppercase font-semibold">
                              Proof Links:
                            </span>
                            {app.portfolio_links.map((link, idx) => (
                              <a
                                key={idx}
                                href={link}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[var(--color-violet)] hover:underline truncate max-w-xs"
                              >
                                {link}
                              </a>
                            ))}
                          </div>
                        )}

                        {/* Verification Checklist */}
                        <div className="mt-3 pt-3 border-t border-[var(--color-border)] space-y-2">
                          <span className="text-2xs font-bold uppercase tracking-wider text-[var(--color-fg-muted)] block">
                            Verification Checklist (Admin Audit Gate)
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                            {[
                              { key: "email_verified", label: "Email Verified", required: true },
                              { key: "identity_checked", label: "Identity Checked (CNIC)", required: true },
                              { key: "experience_reviewed", label: "Experience Reviewed", required: true },
                              { key: "intro_video_reviewed", label: "Intro Video Reviewed", required: false },
                              { key: "trial_session_passed", label: "Trial Session Passed", required: false },
                            ].map((chk) => {
                              const existing = app.checks?.find((c) => c.check_key === chk.key);
                              const currentStatus = existing?.status || "pending";
                              const isUpdating = updatingCheckKey === `${app.id}:${chk.key}`;

                              return (
                                <div
                                  key={chk.key}
                                  className={`p-2 rounded-[var(--radius-md)] border text-xs flex flex-col justify-between gap-1.5 ${
                                    currentStatus === "passed"
                                      ? "bg-[var(--color-success)]/5 border-[var(--color-success)]/30"
                                      : currentStatus === "failed"
                                      ? "bg-[var(--color-danger)]/5 border-[var(--color-danger)]/30"
                                      : "bg-[var(--color-canvas)] border-[var(--color-border)]"
                                  }`}
                                >
                                  <div className="flex items-center justify-between">
                                    <span className="font-semibold text-[var(--color-fg)]">
                                      {chk.label} {chk.required && <span className="text-[var(--color-danger)]">*</span>}
                                    </span>
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-2xs uppercase font-bold ${
                                        currentStatus === "passed"
                                          ? "text-[var(--color-success)] bg-[var(--color-success)]/10"
                                          : currentStatus === "failed"
                                          ? "text-[var(--color-danger)] bg-[var(--color-danger)]/10"
                                          : "text-[var(--color-amber)] bg-[var(--color-amber)]/10"
                                      }`}
                                    >
                                      {currentStatus}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1.5 pt-1">
                                    <button
                                      type="button"
                                      disabled={isUpdating}
                                      onClick={() => handleUpdateCheck(app.id, chk.key, "passed", "Verified by Super Admin")}
                                      className={`px-2 py-0.5 rounded text-2xs font-semibold transition-colors ${
                                        currentStatus === "passed"
                                          ? "bg-[var(--color-success)] text-white"
                                          : "bg-[var(--color-canvas)] border border-[var(--color-border)] text-[var(--color-fg)] hover:bg-[var(--color-success)] hover:text-white"
                                      }`}
                                    >
                                      Pass
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isUpdating}
                                      onClick={() => handleUpdateCheck(app.id, chk.key, "failed", "Verification check failed")}
                                      className={`px-2 py-0.5 rounded text-2xs font-semibold transition-colors ${
                                        currentStatus === "failed"
                                          ? "bg-[var(--color-danger)] text-white"
                                          : "bg-[var(--color-canvas)] border border-[var(--color-border)] text-[var(--color-fg)] hover:bg-[var(--color-danger)] hover:text-white"
                                      }`}
                                    >
                                      Fail
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isUpdating}
                                      onClick={() => handleUpdateCheck(app.id, chk.key, "pending")}
                                      className="px-2 py-0.5 rounded text-2xs font-semibold text-[var(--color-fg-muted)] hover:text-[var(--color-fg)]"
                                    >
                                      Reset
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Niches and Languages */}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {app.niches.map((niche) => (
                            <span
                              key={niche}
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[var(--radius-full)] text-2xs font-medium bg-[var(--color-accent-subtle)] text-[var(--color-accent)]"
                            >
                              <Tag className="w-3 h-3" />
                              {niche}
                            </span>
                          ))}

                          {app.languages.length > 0 && (
                            <span className="text-2xs text-[var(--color-fg-subtle)] ml-2">
                              Speaks: {app.languages.join(", ")}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Right Action buttons */}
                      {(() => {
                        const requiredKeys = ["email_verified", "identity_checked", "experience_reviewed"];
                        const allRequiredPassed = requiredKeys.every(
                          (k) => app.checks?.find((c) => c.check_key === k)?.status === "passed"
                        );

                        return (
                          <div className="flex sm:flex-row lg:flex-col items-stretch gap-2 shrink-0 pt-2 lg:pt-0 min-w-[180px]">
                            <button
                              onClick={() => handleApprove(app)}
                              disabled={approvingId === app.id || !allRequiredPassed}
                              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-[var(--color-fg-inverse)] bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] rounded-[var(--radius-md)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed shadow-[var(--shadow-sm)]"
                              title={!allRequiredPassed ? "Must pass Email, Identity, and Experience checks first" : undefined}
                            >
                              <CheckCircle className="w-4 h-4" />
                              {approvingId === app.id ? "Approving..." : "Approve Application"}
                            </button>
                            {!allRequiredPassed && (
                              <span className="text-3xs text-[var(--color-amber)] text-center leading-tight">
                                Requires Email, Identity & Experience passed
                              </span>
                            )}

                            <button
                              onClick={() => {
                                setDeclineTarget(app);
                                setDeclineReason("");
                              }}
                              disabled={approvingId === app.id}
                              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-[var(--color-danger-fg)] bg-[var(--color-surface)] border border-[var(--color-danger)] hover:bg-[var(--color-danger-subtle)] rounded-[var(--radius-md)] transition-colors disabled:opacity-50"
                            >
                              <XCircle className="w-4 h-4" />
                              Decline
                            </button>
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: TRACK RECORD & TIERS */}
        {activeTab === "tiers" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs text-[var(--color-fg-muted)]">
              <span>
                Active Mentors Overview: Showing server-computed stats and tiers (Task 100, 101)
              </span>
            </div>

            {isLoadingTiers ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-28 rounded-[var(--radius-lg)] bg-[var(--color-surface)] border border-[var(--color-border)] animate-pulse"
                  />
                ))}
              </div>
            ) : activeMentors.length === 0 ? (
              <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-12 text-center">
                <Info className="w-8 h-8 text-[var(--color-fg-muted)] mx-auto mb-2" />
                <h3 className="text-sm font-bold text-[var(--color-fg)]">No Active Mentors Found</h3>
                <p className="text-xs text-[var(--color-fg-muted)] mt-1">
                  Approved mentors will appear here with their live track record metrics.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {activeMentors.map((m) => {
                  const stats = mentorStatsMap[m.id];
                  return (
                    <div
                      key={m.id}
                      data-testid={`mentor-tier-row-${m.id}`}
                      className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-sm)] flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm text-[var(--color-fg)]">
                            {m.name}
                          </span>
                          <span className="text-xs text-[var(--color-fg-muted)]">({m.city})</span>
                          <MentorTierBadge
                            tier={stats?.effective_tier || stats?.tier}
                            isDemo={m.is_demo}
                            size="sm"
                          />
                          {stats?.tier_override && (
                            <span
                              className="px-2 py-0.5 rounded text-3xs font-semibold bg-[var(--color-violet)]/10 text-[var(--color-violet)] border border-[var(--color-violet)]/20"
                              title={`Admin Override: ${stats.tier_override_reason || "No reason recorded"}`}
                            >
                              Admin Override: {stats.tier_override}
                            </span>
                          )}
                          {stats?.suspicious_flag && (
                            <span
                              className="px-2 py-0.5 rounded text-3xs font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 flex items-center gap-1"
                              title={stats.suspicious_reasons?.join("; ")}
                            >
                              <AlertTriangle className="w-2.5 h-2.5" />
                              Flagged
                            </span>
                          )}
                        </div>

                        {/* Quick Stats Grid */}
                        <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--color-fg-muted)] pt-1">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                            <strong>{stats?.sessions_completed ?? 0}</strong> sessions (
                            {stats?.total_verified_minutes
                              ? Math.round(stats.total_verified_minutes / 60)
                              : 0}
                            h)
                          </span>
                          <span className="flex items-center gap-1">
                            <Users className="w-3.5 h-3.5 text-emerald-600" />
                            <strong>{stats?.unique_mentees_helped ?? 0}</strong> mentees
                          </span>
                          <span className="flex items-center gap-1">
                            <Repeat className="w-3.5 h-3.5 text-indigo-500" />
                            <strong>{Math.round((stats?.repeat_mentee_rate ?? 0) * 100)}%</strong> repeat
                          </span>
                          <span className="flex items-center gap-1">
                            <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                            <strong>{stats?.rating ? stats.rating.toFixed(1) : "—"}</strong> (
                            {stats?.review_count ?? 0} rev)
                          </span>
                        </div>
                      </div>

                      {/* Action Button: Override Tier */}
                      <div className="shrink-0 flex items-center gap-2">
                        <button
                          onClick={() => {
                            setOverrideTarget({
                              id: m.id,
                              name: m.name,
                              currentTier: stats?.tier,
                              currentOverride: stats?.tier_override,
                            });
                            setSelectedTier(stats?.effective_tier || "rising");
                            setOverrideReason(stats?.tier_override_reason || "");
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[var(--color-fg)] bg-[var(--color-surface-subtle)] border border-[var(--color-border)] hover:bg-[var(--color-surface-hover)] rounded-[var(--radius-md)] transition-colors"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          <span>Override Tier</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: ANTI-GAMING AUDIT */}
        {activeTab === "suspicious" && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-[var(--radius-md)] bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block">Anti-Gaming Rules &amp; Suspicious Heuristics</span>
                <span className="leading-relaxed opacity-95">
                  Flags mentors with matching private email domains to mentees, sudden bursts of &ge; 3
                  five-star reviews within 24 hours, or unverified session abuse. Seeded demo mentors are
                  strictly excluded from earning tiers.
                </span>
              </div>
            </div>

            {isLoadingSuspicious ? (
              <div className="space-y-3">
                {[1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-24 rounded-[var(--radius-lg)] bg-[var(--color-surface)] border border-[var(--color-border)] animate-pulse"
                  />
                ))}
              </div>
            ) : suspiciousMentors.length === 0 ? (
              <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-12 text-center">
                <ShieldCheck className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
                <h3 className="text-sm font-bold text-[var(--color-fg)]">
                  No Suspicious Patterns Detected
                </h3>
                <p className="text-xs text-[var(--color-fg-muted)] mt-1">
                  All mentor review patterns and email domain checks are clean.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {suspiciousMentors.map((s) => (
                  <div
                    key={s.mentor_id}
                    data-testid="suspicious-mentor-row"
                    className="rounded-[var(--radius-lg)] border border-amber-500/30 bg-[var(--color-surface)] p-4 shadow-[var(--shadow-sm)] space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                        <span className="font-bold text-sm text-[var(--color-fg)]">
                          Mentor ID: {s.mentor_id}
                        </span>
                        <MentorTierBadge tier={s.effective_tier || s.tier} size="sm" />
                      </div>

                      <button
                        onClick={() => {
                          setOverrideTarget({
                            id: s.mentor_id,
                            name: `Mentor ${s.mentor_id.slice(0, 8)}`,
                            currentTier: s.tier,
                            currentOverride: s.tier_override,
                          });
                          setSelectedTier("none");
                          setOverrideReason("Anti-gaming pattern audit investigation");
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-[var(--color-danger-fg)] bg-[var(--color-danger-subtle)] border border-[var(--color-danger)] rounded-[var(--radius-md)]"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        <span>Override Tier / Reset</span>
                      </button>
                    </div>

                    <div className="space-y-1">
                      <span className="text-2xs uppercase tracking-wider font-bold text-amber-700 dark:text-amber-400 block">
                        Flagged Reasons:
                      </span>
                      <ul className="list-disc list-inside text-xs text-[var(--color-fg)] space-y-0.5">
                        {s.suspicious_reasons?.map((reason, idx) => (
                          <li key={idx} className="text-amber-800 dark:text-amber-300">
                            {reason}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-2xs text-[var(--color-fg-muted)] pt-1 border-t border-[var(--color-border)]">
                      <span>Completed Sessions: <strong>{s.sessions_completed ?? 0}</strong></span>
                      <span>Verified Minutes: <strong>{s.total_verified_minutes ?? 0}m</strong></span>
                      <span>Rating: <strong>{s.rating ? s.rating.toFixed(1) : "—"}</strong> ({s.review_count ?? 0} rev)</span>
                      <span>Calculated Tier: <strong>{s.tier || "none"}</strong></span>
                      <span>Effective Tier: <strong>{s.effective_tier || "none"}</strong></span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tier Override Dialog (Task 101) */}
        {overrideTarget && (
          <div
            data-testid="tier-override-modal"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          >
            <div className="w-full max-w-md bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-lg)] p-6 shadow-xl space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--color-border)]">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-[var(--color-accent)]" />
                  <h3 className="text-base font-bold text-[var(--color-fg)]">
                    Override Mentor Tier
                  </h3>
                </div>
                <button
                  onClick={() => setOverrideTarget(null)}
                  className="text-[var(--color-fg-muted)] hover:text-[var(--color-fg)]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleConfirmOverride} className="space-y-4">
                <div className="text-xs text-[var(--color-fg-muted)]">
                  <span>Mentor: </span>
                  <strong className="text-[var(--color-fg)]">{overrideTarget.name}</strong>
                  {overrideTarget.currentTier && (
                    <span className="ml-2">
                      (Auto-computed: <em>{overrideTarget.currentTier}</em>)
                    </span>
                  )}
                </div>

                <FormField label="Assigned Tier" name="assigned_tier">
                  <select
                    id="assigned_tier"
                    value={selectedTier}
                    onChange={(e) => setSelectedTier(e.target.value)}
                    className="w-full p-2.5 text-sm bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-md)] focus:outline-none focus:border-[var(--color-border-focus)] text-[var(--color-fg)]"
                  >
                    <option value="none">None / Auto-Compute (Reset override)</option>
                    <option value="rising">Rising Talent</option>
                    <option value="trusted">Trusted Mentor</option>
                    <option value="top">Top Rated</option>
                  </select>
                </FormField>

                <FormField
                  label="Audit Justification Reason (Required)"
                  name="override_reason"
                  hint="Recorded in the append-only audit log and sent as an in-app notification to the mentor"
                >
                  <textarea
                    id="override_reason"
                    rows={3}
                    required
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    placeholder="e.g. Granted trusted status after manual review of offline credentials and portfolio."
                    className="w-full p-2.5 text-sm bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-md)] focus:outline-none focus:border-[var(--color-border-focus)] text-[var(--color-fg)]"
                  />
                </FormField>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-[var(--color-border)]">
                  <button
                    type="button"
                    onClick={() => setOverrideTarget(null)}
                    className="px-4 py-2 text-xs font-medium text-[var(--color-fg)] bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-md)] hover:bg-[var(--color-canvas)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingOverride}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[var(--color-fg-inverse)] bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] rounded-[var(--radius-md)] disabled:opacity-50"
                  >
                    <CheckCircle className="w-3.5 h-3.5" />
                    {isSubmittingOverride ? "Saving..." : "Save Tier Override"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Decline Reason Modal */}
        {declineTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-md bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-lg)] p-6 shadow-xl">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--color-border)]">
                <h3 className="text-base font-bold text-[var(--color-fg)]">
                  Decline Mentor Application
                </h3>
                <button
                  onClick={() => setDeclineTarget(null)}
                  className="text-[var(--color-fg-muted)] hover:text-[var(--color-fg)]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleConfirmDecline} className="mt-4 space-y-4">
                <p className="text-sm text-[var(--color-fg-muted)]">
                  Are you sure you want to decline the mentor application for{" "}
                  <strong className="text-[var(--color-fg)]">{declineTarget.name}</strong>?
                  They will be able to update and resubmit their application.
                </p>

                <FormField
                  label="Decline Reason (Optional)"
                  name="decline_reason"
                  hint="Provide feedback to help the applicant understand what is missing"
                >
                  <textarea
                    id="decline-reason"
                    rows={3}
                    value={declineReason}
                    onChange={(e) => setDeclineReason(e.target.value)}
                    placeholder="e.g. Please provide more details on your industry experience or complete your profile bio."
                    className="w-full p-2.5 text-sm bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-md)] focus:outline-none focus:border-[var(--color-border-focus)] text-[var(--color-fg)]"
                  />
                </FormField>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-[var(--color-border)]">
                  <button
                    type="button"
                    onClick={() => setDeclineTarget(null)}
                    className="px-4 py-2 text-xs font-medium text-[var(--color-fg)] bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-md)] hover:bg-[var(--color-canvas)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingDecline}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[var(--color-danger)] hover:opacity-90 rounded-[var(--radius-md)] disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {isSubmittingDecline ? "Declining..." : "Confirm Decline"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
