"use client";

import React, { useEffect, useState, useTransition, useCallback } from "react";
import {
  BarChart3,
  Calendar,
  DollarSign,
  Users,
  ShoppingBag,
  Eye,
  Plus,
  RefreshCw,
  AlertCircle,
  Sparkles,
  ChevronRight,
  CheckCircle2,
  Clock,
  ArrowUpRight,
  ArrowDownRight,
  X,
  Loader2,
  FileImage,
  Trash2,
} from "lucide-react";

function InstagramIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

function FacebookIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
    </svg>
  );
}
import { AppShell } from "@/components/layout/AppShell";
import { MetricsEntryModal } from "@/components/metrics/MetricsEntryModal";
import { PerformanceCharts } from "@/components/metrics/PerformanceCharts";
import { WeeklyReviewGateModal } from "@/components/metrics/WeeklyReviewGateModal";
import {
  BusinessService,
  ContentService,
  MetricsService,
  ProposalsService,
  BusinessResponse,
  MetricsSnapshotResponse,
  MetricsProgressResponse,
  MetricsChartsResponse,
  ProposalDetailResponse,
  ApiError,
} from "@/lib/api";

function buildFallbackCharts(
  bizId: string,
  items: MetricsSnapshotResponse[],
  days: number | null,
  platform: string
): MetricsChartsResponse {
  const filtered = items.filter((s) => {
    if (platform !== "all" && s.platform.toLowerCase() !== platform.toLowerCase()) return false;
    return true;
  });

  interface DailyAcc {
    date: string;
    views: number;
    reach: number;
    likes: number;
    comments: number;
    shares: number;
    saves: number;
    engagement: number;
    follower_delta: number;
    inquiries: number;
    orders: number;
    revenue_pkr: number;
  }

  const timelineMap: Record<string, DailyAcc> = {};
  let totalViews = 0;
  let totalReach = 0;
  let totalInquiries = 0;
  let totalOrders = 0;
  let totalRevenue = 0;
  let totalFollowerDelta = 0;
  let totalLikes = 0;
  let totalComments = 0;
  let totalShares = 0;
  let totalSaves = 0;

  const channelMap: Record<
    string,
    {
      platform: string;
      snapshots_count: number;
      views: number;
      reach: number;
      inquiries: number;
      orders: number;
      revenue_pkr: number;
      views_share_pct: number;
      revenue_share_pct: number;
    }
  > = {
    instagram: {
      platform: "instagram",
      snapshots_count: 0,
      views: 0,
      reach: 0,
      inquiries: 0,
      orders: 0,
      revenue_pkr: 0,
      views_share_pct: 0,
      revenue_share_pct: 0,
    },
    facebook: {
      platform: "facebook",
      snapshots_count: 0,
      views: 0,
      reach: 0,
      inquiries: 0,
      orders: 0,
      revenue_pkr: 0,
      views_share_pct: 0,
      revenue_share_pct: 0,
    },
  };

  filtered.forEach((s) => {
    totalViews += s.views;
    totalReach += s.reach;
    totalInquiries += s.inquiries;
    totalOrders += s.orders;
    totalRevenue += s.revenue_pkr;
    totalFollowerDelta += s.follower_delta;
    totalLikes += s.likes;
    totalComments += s.comments;
    totalShares += s.shares;
    totalSaves += s.saves;

    const d = s.period_end;
    if (!timelineMap[d]) {
      timelineMap[d] = {
        date: d,
        views: 0,
        reach: 0,
        likes: 0,
        comments: 0,
        shares: 0,
        saves: 0,
        engagement: 0,
        follower_delta: 0,
        inquiries: 0,
        orders: 0,
        revenue_pkr: 0,
      };
    }
    timelineMap[d].views += s.views;
    timelineMap[d].reach += s.reach;
    timelineMap[d].likes += s.likes;
    timelineMap[d].comments += s.comments;
    timelineMap[d].shares += s.shares;
    timelineMap[d].saves += s.saves;
    timelineMap[d].engagement += s.likes + s.comments + s.shares + s.saves;
    timelineMap[d].follower_delta += s.follower_delta;
    timelineMap[d].inquiries += s.inquiries;
    timelineMap[d].orders += s.orders;
    timelineMap[d].revenue_pkr += s.revenue_pkr;

    const p = s.platform.toLowerCase();
    if (!channelMap[p]) {
      channelMap[p] = {
        platform: p,
        snapshots_count: 0,
        views: 0,
        reach: 0,
        inquiries: 0,
        orders: 0,
        revenue_pkr: 0,
        views_share_pct: 0,
        revenue_share_pct: 0,
      };
    }
    channelMap[p].snapshots_count += 1;
    channelMap[p].views += s.views;
    channelMap[p].reach += s.reach;
    channelMap[p].inquiries += s.inquiries;
    channelMap[p].orders += s.orders;
    channelMap[p].revenue_pkr += s.revenue_pkr;
  });

  const channelsList = Object.values(channelMap).map((c) => ({
    ...c,
    views_share_pct: totalViews > 0 ? Math.round((c.views / totalViews) * 1000) / 10 : 0,
    revenue_share_pct: totalRevenue > 0 ? Math.round((c.revenue_pkr / totalRevenue) * 1000) / 10 : 0,
  }));

  const timelineList = Object.values(timelineMap).sort((a, b) => a.date.localeCompare(b.date));

  return {
    business_id: bizId,
    timeframe_days: days,
    start_date: timelineList[0]?.date || null,
    end_date: timelineList[timelineList.length - 1]?.date || null,
    summary: {
      total_views: totalViews,
      total_reach: totalReach,
      total_engagement: totalLikes + totalComments + totalShares + totalSaves,
      total_inquiries: totalInquiries,
      total_orders: totalOrders,
      total_revenue_pkr: totalRevenue,
      net_follower_delta: totalFollowerDelta,
      inquiry_to_order_rate_pct: totalInquiries > 0 ? Math.round((totalOrders / totalInquiries) * 1000) / 10 : 0,
      total_snapshots: filtered.length,
    },
    timeline: timelineList,
    channels: channelsList,
    top_content: [],
  };
}

export default function PerformanceMetricsPage() {
  const [, startTransition] = useTransition();

  const [business, setBusiness] = useState<BusinessResponse | null>(null);
  const [snapshots, setSnapshots] = useState<MetricsSnapshotResponse[]>([]);
  const [progress, setProgress] = useState<MetricsProgressResponse | null>(null);
  const [recentPosts, setRecentPosts] = useState<
    Array<{ id: string; day: number; format: string; hook: string }>
  >([]);

  // Performance Charts (F-016) state
  const [chartsData, setChartsData] = useState<MetricsChartsResponse | null>(null);
  const [chartsDays, setChartsDays] = useState<number | null>(30);
  const [chartsPlatform, setChartsPlatform] = useState<string>("all");
  const [isChartsLoading, setIsChartsLoading] = useState<boolean>(false);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [platformFilter, setPlatformFilter] = useState<"all" | "instagram" | "facebook">("all");

  // Modal & Drawer State
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [selectedSnapshot, setSelectedSnapshot] = useState<MetricsSnapshotResponse | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Human Gate 3 (F-017) Weekly Review State
  const [isGateModalOpen, setIsGateModalOpen] = useState<boolean>(false);
  const [activeProposal, setActiveProposal] = useState<ProposalDetailResponse | null>(null);
  const [isTriggeringCoach, setIsTriggeringCoach] = useState<boolean>(false);

  const fetchCharts = useCallback(
    async (bizId: string, daysVal: number | null, platVal: string, baseSnapshots: MetricsSnapshotResponse[]) => {
      setIsChartsLoading(true);
      try {
        const data =
          await MetricsService.getMetricsChartsApiV1BusinessesBusinessIdMetricsChartsGet({
            businessId: bizId,
            days: daysVal,
            platform: platVal !== "all" ? platVal : null,
          });
        setChartsData(data);
      } catch {
        setChartsData(buildFallbackCharts(bizId, baseSnapshots, daysVal, platVal));
      } finally {
        setIsChartsLoading(false);
      }
    },
    []
  );

  const loadData = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) setIsRefreshing(true);
    else setIsLoading(true);
    setError(null);

    try {
      // 1. Fetch current business
      const biz = await BusinessService.getCurrentUserBusinessApiV1BusinessesGet();
      setBusiness(biz);

      if (biz?.id) {
        // 2. Fetch metrics snapshots, coaching progress, and charts concurrently
        const [snapshotsRes, progressRes] = await Promise.all([
          MetricsService.listBusinessMetricsApiV1BusinessesBusinessIdMetricsGet({
            businessId: biz.id,
            page: 1,
            pageSize: 50,
          }),
          MetricsService.getCoachingProgressApiV1BusinessesBusinessIdMetricsProgressGet({
            businessId: biz.id,
          }),
        ]);

        const loadedSnapshots = snapshotsRes.items || [];
        setSnapshots(loadedSnapshots);
        setProgress(progressRes);

        // Fetch charts
        try {
          const cData =
            await MetricsService.getMetricsChartsApiV1BusinessesBusinessIdMetricsChartsGet({
              businessId: biz.id,
              days: chartsDays,
              platform: chartsPlatform !== "all" ? chartsPlatform : null,
            });
          setChartsData(cData);
        } catch {
          setChartsData(buildFallbackCharts(biz.id, loadedSnapshots, chartsDays, chartsPlatform));
        }

        // 3. Optionally fetch content items for post linkage dropdown
        try {
          const cal =
            await ContentService.getCalendarApiV1BusinessesBusinessIdContentCalendarGet({
              businessId: biz.id,
            });
          if (cal?.items) {
            setRecentPosts(
              cal.items.map((item) => ({
                id: item.id,
                day: item.day,
                format: item.format,
                hook: item.hook,
              }))
            );
          }
        } catch {
          // Non-blocking if calendar is not yet generated
        }

        // 4. Fetch latest weekly review proposal if any
        try {
          const prop =
            await ProposalsService.getLatestWeeklyReviewApiV1BusinessesBusinessIdWeeklyReviewLatestGet({
              businessId: biz.id,
            });
          setActiveProposal(prop);
        } catch {
          // Non-blocking
        }
      }
    } catch (err) {
      const apiErr = err as ApiError;
      const msg =
        (apiErr.body as { detail?: string })?.detail ||
        apiErr.message ||
        "Failed to load business metrics.";
      setError(msg);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [chartsDays, chartsPlatform]);

  useEffect(() => {
    let isMounted = true;
    Promise.resolve().then(() => {
      if (isMounted) {
        loadData();
      }
    });
    return () => {
      isMounted = false;
    };
  }, [loadData]);

  const handleSnapshotSuccess = (newSnapshot: MetricsSnapshotResponse) => {
    startTransition(() => {
      setSnapshots((prev) => [newSnapshot, ...prev]);
      if (progress) {
        const updatedDays = Math.min(3, progress.total_days_logged + 1);
        setProgress({
          ...progress,
          total_days_logged: updatedDays,
          threshold_met: updatedDays >= 3,
          latest_snapshot_date: newSnapshot.period_end,
        });
      }
    });
    if (business?.id) {
      fetchCharts(business.id, chartsDays, chartsPlatform, [newSnapshot, ...snapshots]);
    }
    setToastMessage("Metrics snapshot recorded successfully!");
    setTimeout(() => setToastMessage(null), 4000);
  };

  const handleDaysChange = (newDays: number | null) => {
    setChartsDays(newDays);
    if (business?.id) {
      fetchCharts(business.id, newDays, chartsPlatform, snapshots);
    }
  };

  const handleChartsPlatformChange = (newPlat: string) => {
    setChartsPlatform(newPlat);
    if (business?.id) {
      fetchCharts(business.id, chartsDays, newPlat, snapshots);
    }
  };

  const handleDeleteScreenshot = async () => {
    if (!business || !selectedSnapshot) return;
    try {
      const updated = await MetricsService.deleteMetricScreenshotApiV1BusinessesBusinessIdMetricsSnapshotIdScreenshotDelete({
        businessId: business.id,
        snapshotId: selectedSnapshot.id,
      });
      setSelectedSnapshot(updated);
      setSnapshots((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setToastMessage("Screenshot reference removed.");
      setTimeout(() => setToastMessage(null), 3000);
    } catch (err) {
      console.error("Failed to delete screenshot:", err);
    }
  };

  const handleTriggerWeeklyCoach = async () => {
    if (!business?.id) return;
    setIsTriggeringCoach(true);
    try {
      const prop =
        await ProposalsService.triggerWeeklyReviewApiV1BusinessesBusinessIdWeeklyReviewTriggerPost({
          businessId: business.id,
        });
      setActiveProposal(prop);
      setIsGateModalOpen(true);
    } catch (err) {
      const apiErr = err as ApiError;
      const msg =
        (apiErr.body as { detail?: string })?.detail ||
        apiErr.message ||
        "Failed to trigger weekly review.";
      setToastMessage(msg);
      setTimeout(() => setToastMessage(null), 4000);
    } finally {
      setIsTriggeringCoach(false);
    }
  };

  const handleProposalApproved = (updated: ProposalDetailResponse) => {
    setActiveProposal(updated);
    setIsGateModalOpen(false);
    setToastMessage("Weekly strategy approved! Upcoming draft content updated.");
    setTimeout(() => setToastMessage(null), 4000);
  };

  const handleProposalRejected = (updated: ProposalDetailResponse) => {
    setActiveProposal(updated);
    setIsGateModalOpen(false);
    setToastMessage("Weekly Coach feedback recorded.");
    setTimeout(() => setToastMessage(null), 4000);
  };

  const filteredSnapshots = snapshots.filter((s) => {
    if (platformFilter === "all") return true;
    return s.platform.toLowerCase() === platformFilter;
  });

  // Calculate aggregates
  const totalRevenue = snapshots.reduce((acc, s) => acc + (s.revenue_pkr || 0), 0);
  const totalViews = snapshots.reduce((acc, s) => acc + (s.views || 0), 0);
  const totalInquiries = snapshots.reduce((acc, s) => acc + (s.inquiries || 0), 0);
  const totalOrders = snapshots.reduce((acc, s) => acc + (s.orders || 0), 0);
  const totalFollowerDelta = snapshots.reduce((acc, s) => acc + (s.follower_delta || 0), 0);

  const daysLogged = progress?.total_days_logged || 0;
  const isThresholdMet = progress?.threshold_met || daysLogged >= 3;

  return (
    <AppShell role="entrepreneur" pageTitle="Marketing & Sales Performance">
      <div className="max-w-7xl mx-auto space-y-6 pb-12">
        {/* Toast Alert */}
        {toastMessage && (
          <div
            role="status"
            className="fixed top-5 right-5 z-50 p-4 rounded-[var(--radius-md)] bg-emerald-600 text-white flex items-center gap-2.5 text-xs font-semibold animate-in slide-in-from-top-3"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[var(--color-border)]">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-accent)]">
                Performance Analytics
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 border border-amber-500/20">
                Phase 4
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-[var(--color-fg)] mt-1">
              Marketing &amp; Sales Performance
            </h1>
            <p className="text-xs sm:text-sm text-[var(--color-fg-muted)] mt-0.5">
              Log manual social engagement, customer DMs, and sales to guide your Weekly AI Coach.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => loadData(true)}
              disabled={isRefreshing || isLoading}
              className="p-2 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-fg-muted)] hover:text-[var(--color-fg)] hover:bg-[var(--color-surface-hover)] transition-colors disabled:opacity-50 cursor-pointer"
              aria-label="Refresh data"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? "animate-spin" : ""}`} />
            </button>

            <button
              onClick={() => setIsModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[var(--radius-md)] bg-[var(--color-accent)] text-[var(--color-fg-inverse)] text-xs font-semibold hover:bg-[var(--color-accent-hover)] transition-all shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Log Metrics</span>
            </button>
          </div>
        </div>

        {/* Error Alert */}
        {error && (
          <div
            role="alert"
            className="p-4 rounded-[var(--radius-md)] bg-[var(--color-danger-subtle)] border border-[var(--color-danger-border)] text-xs text-[var(--color-danger)] flex items-start gap-3"
          >
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">Unable to load metrics</p>
              <p>{error}</p>
            </div>
          </div>
        )}

        {/* 3-Day Weekly Coach Threshold Banner (PRD §10 W-004) */}
        <div className="p-4 sm:p-5 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                  isThresholdMet
                    ? "bg-emerald-500/10 text-emerald-600"
                    : "bg-[var(--color-accent-subtle)] text-[var(--color-accent)]"
                }`}
              >
                {isThresholdMet ? (
                  <Sparkles className="w-5 h-5 fill-current" />
                ) : (
                  <Clock className="w-5 h-5" />
                )}
              </div>
              <div>
                <h3 className="text-sm font-bold text-[var(--color-fg)]">
                  {isThresholdMet
                    ? "Weekly AI Coach Unlocked & Ready"
                    : "Weekly Coach Needs 3 Days of Logged Metrics"}
                </h3>
                <p className="text-xs text-[var(--color-fg-muted)] mt-0.5 leading-relaxed">
                  {isThresholdMet
                    ? `You have logged ${daysLogged} days of performance data. Weekly Coach (Human Gate 3) can now analyze engagement and recommend adjustments.`
                    : `The Weekly Coach needs at least 3 different days of metrics (${daysLogged}/3 done) before it can suggest content and pricing changes.`}
                </p>
              </div>
            </div>

            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold shrink-0 ${
                isThresholdMet
                  ? "bg-emerald-500/10 text-emerald-600 border border-emerald-500/20"
                  : "bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20"
              }`}
            >
              {isThresholdMet ? "Ready for Gate 3" : `${daysLogged} / 3 Days Logged`}
            </span>
          </div>

          {/* Progress Bar */}
          <div className="w-full bg-[var(--color-canvas)] h-2 rounded-full overflow-hidden border border-[var(--color-border)]">
            <div
              className={`h-full transition-all duration-500 ${
                isThresholdMet ? "bg-emerald-500" : "bg-[var(--color-accent)]"
              }`}
              style={{ width: `${Math.min(100, (daysLogged / 3) * 100)}%` }}
            />
          </div>

          {/* Gate 3 Action Trigger (PRD §10 W-004, F-017) */}
          {isThresholdMet && (
            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-[var(--color-border)]/50">
              <div className="flex items-center gap-2 text-xs text-[var(--color-fg-muted)]">
                <Sparkles className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                <span>
                  {activeProposal?.status === "pending"
                    ? "Weekly AI Coach drafted recommendations awaiting your review."
                    : activeProposal?.status === "approved"
                    ? `Strategy approved on ${activeProposal.decided_at ? new Date(activeProposal.decided_at).toLocaleDateString() : "recently"}.`
                    : activeProposal?.status === "rejected"
                    ? "Strategy revision requested. You can regenerate with new insights."
                    : "Generate your weekly content & pricing diagnostic."}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {activeProposal && (
                  <button
                    onClick={() => setIsGateModalOpen(true)}
                    className="px-3.5 py-1.5 rounded-[var(--radius-md)] border border-purple-500/30 text-purple-700 dark:text-purple-300 text-xs font-semibold hover:bg-purple-500/10 transition-colors cursor-pointer"
                  >
                    View Strategy ({activeProposal.status})
                  </button>
                )}

                <button
                  onClick={handleTriggerWeeklyCoach}
                  disabled={isTriggeringCoach}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-[var(--radius-md)] bg-purple-600 text-white text-xs font-bold hover:bg-purple-700 transition-colors shadow-xs disabled:opacity-50 cursor-pointer"
                >
                  {isTriggeringCoach ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Analyzing Performance...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>{activeProposal ? "Regenerate Review" : "Run Weekly AI Coach (Gate 3)"}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 4 Core Summary KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="p-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xs space-y-1">
            <span className="text-[11px] font-medium text-[var(--color-fg-muted)] uppercase tracking-wider block">
              Total Revenue Logged
            </span>
            <div className="text-lg sm:text-2xl font-bold text-[var(--color-fg)]">
              Rs {totalRevenue.toLocaleString()}
            </div>
            <span className="text-[11px] text-emerald-600 font-medium flex items-center gap-0.5">
              <DollarSign className="w-3 h-3" />
              <span>Simulated Cashflow</span>
            </span>
          </div>

          <div className="p-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xs space-y-1">
            <span className="text-[11px] font-medium text-[var(--color-fg-muted)] uppercase tracking-wider block">
              Total Views / Reach
            </span>
            <div className="text-lg sm:text-2xl font-bold text-[var(--color-fg)]">
              {totalViews.toLocaleString()}
            </div>
            <span className="text-[11px] text-[var(--color-fg-subtle)] font-medium flex items-center gap-0.5">
              <Eye className="w-3 h-3 text-[var(--color-accent)]" />
              <span>Social Impressions</span>
            </span>
          </div>

          <div className="p-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xs space-y-1">
            <span className="text-[11px] font-medium text-[var(--color-fg-muted)] uppercase tracking-wider block">
              Inquiries &amp; Orders
            </span>
            <div className="text-lg sm:text-2xl font-bold text-[var(--color-fg)]">
              {totalOrders} / {totalInquiries}
            </div>
            <span className="text-[11px] text-indigo-600 font-medium flex items-center gap-0.5">
              <ShoppingBag className="w-3 h-3" />
              <span>
                {totalInquiries > 0
                  ? `${Math.round((totalOrders / totalInquiries) * 100)}% conversion`
                  : "0% conversion"}
              </span>
            </span>
          </div>

          <div className="p-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xs space-y-1">
            <span className="text-[11px] font-medium text-[var(--color-fg-muted)] uppercase tracking-wider block">
              Net Follower Delta
            </span>
            <div className="text-lg sm:text-2xl font-bold text-[var(--color-fg)] flex items-center gap-1">
              <span>{totalFollowerDelta > 0 ? `+${totalFollowerDelta}` : totalFollowerDelta}</span>
              {totalFollowerDelta >= 0 ? (
                <ArrowUpRight className="w-4 h-4 text-emerald-600" />
              ) : (
                <ArrowDownRight className="w-4 h-4 text-red-600" />
              )}
            </div>
            <span className="text-[11px] text-[var(--color-fg-subtle)] font-medium flex items-center gap-0.5">
              <Users className="w-3 h-3 text-[var(--color-accent)]" />
              <span>Audience Growth</span>
            </span>
          </div>
        </div>

        {/* Visual Analytics & Performance Charts (Task 49 / F-016) */}
        {chartsData && (
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-accent)]">
                    Analytics &amp; Trends
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/10 text-purple-600 border border-purple-500/20">
                    Phase 4
                  </span>
                </div>
                <h2 className="text-base sm:text-lg font-bold text-[var(--color-fg)] mt-0.5">
                  Performance Charts &amp; Conversion Analytics
                </h2>
              </div>
            </div>

            <PerformanceCharts
              chartsData={chartsData}
              days={chartsDays}
              onDaysChange={handleDaysChange}
              selectedPlatform={chartsPlatform}
              onPlatformChange={handleChartsPlatformChange}
              isLoading={isChartsLoading}
            />
          </div>
        )}

        {/* Platform Filter Tabs & Table Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-[var(--color-border)]">
          <div className="flex items-center gap-1.5 p-1 rounded-[var(--radius-md)] bg-[var(--color-canvas)] border border-[var(--color-border)] self-start">
            <button
              onClick={() => setPlatformFilter("all")}
              className={`px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-sm)] transition-all cursor-pointer ${
                platformFilter === "all"
                  ? "bg-[var(--color-surface)] text-[var(--color-fg)] shadow-xs border border-[var(--color-border)]"
                  : "text-[var(--color-fg-muted)] hover:text-[var(--color-fg)]"
              }`}
            >
              All Channels ({snapshots.length})
            </button>
            <button
              onClick={() => setPlatformFilter("instagram")}
              className={`px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-sm)] transition-all flex items-center gap-1.5 cursor-pointer ${
                platformFilter === "instagram"
                  ? "bg-[var(--color-surface)] text-pink-600 dark:text-pink-400 shadow-xs border border-[var(--color-border)]"
                  : "text-[var(--color-fg-muted)] hover:text-[var(--color-fg)]"
              }`}
            >
              <InstagramIcon className="w-3.5 h-3.5" />
              <span>Instagram</span>
            </button>
            <button
              onClick={() => setPlatformFilter("facebook")}
              className={`px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-sm)] transition-all flex items-center gap-1.5 cursor-pointer ${
                platformFilter === "facebook"
                  ? "bg-[var(--color-surface)] text-blue-600 dark:text-blue-400 shadow-xs border border-[var(--color-border)]"
                  : "text-[var(--color-fg-muted)] hover:text-[var(--color-fg)]"
              }`}
            >
              <FacebookIcon className="w-3.5 h-3.5" />
              <span>Facebook</span>
            </button>
          </div>

          <span className="text-xs text-[var(--color-fg-subtle)]">
            Showing {filteredSnapshots.length} snapshot{filteredSnapshots.length === 1 ? "" : "s"}
          </span>
        </div>

        {/* Snapshots Ledger */}
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-20 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-lg)] animate-pulse"
              />
            ))}
          </div>
        ) : filteredSnapshots.length === 0 ? (
          <div className="p-12 text-center border border-dashed border-[var(--color-border)] rounded-[var(--radius-lg)] bg-[var(--color-surface)] space-y-3">
            <div className="w-12 h-12 rounded-full bg-[var(--color-accent-subtle)] text-[var(--color-accent)] mx-auto flex items-center justify-center">
              <BarChart3 className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-[var(--color-fg)]">
              No performance metrics recorded yet
            </h3>
            <p className="text-xs text-[var(--color-fg-muted)] max-w-md mx-auto leading-relaxed">
              Log your daily Instagram views, Facebook posts, WhatsApp inquiries, and customer orders to build data for your Weekly AI Review.
            </p>
            <button
              onClick={() => setIsModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-[var(--radius-md)] bg-[var(--color-accent)] text-[var(--color-fg-inverse)] hover:bg-[var(--color-accent-hover)] transition-all shadow-xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Log Your First Snapshot</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredSnapshots.map((item) => {
              const isInsta = item.platform.toLowerCase() === "instagram";
              return (
                <div
                  key={item.id}
                  className="p-4 sm:p-5 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xs hover:border-[var(--color-accent)]/50 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          isInsta
                            ? "bg-pink-500/10 text-pink-600 dark:text-pink-400 border border-pink-500/20"
                            : "bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20"
                        }`}
                      >
                        {isInsta ? <InstagramIcon className="w-3 h-3" /> : <FacebookIcon className="w-3 h-3" />}
                        <span className="capitalize">{item.platform}</span>
                      </span>

                      <span className="text-xs font-semibold text-[var(--color-fg)] flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-[var(--color-accent)]" />
                        <span>
                          {new Date(item.period_start).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                          })}
                          {" — "}
                          {new Date(item.period_end).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </span>
                      </span>

                      {item.content_item_title ? (
                        <span className="text-[11px] font-medium text-[var(--color-fg-muted)] bg-[var(--color-canvas)] px-2 py-0.5 rounded border border-[var(--color-border)] truncate max-w-xs">
                          {item.content_item_title}
                        </span>
                      ) : (
                        <span className="text-[10px] text-[var(--color-fg-subtle)] italic">
                          Channel Overview
                        </span>
                      )}

                      {/* Source Provenance Badge (v3 P8 Task 108) */}
                      {item.source === "screenshot" && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/20">
                          <FileImage className="w-2.5 h-2.5" />
                          <span>Screenshot</span>
                        </span>
                      )}
                      {item.source === "order" && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                          <ShoppingBag className="w-2.5 h-2.5" />
                          <span>Verified Order</span>
                        </span>
                      )}
                      {item.source === "meta_api" && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/20">
                          <span>Meta API</span>
                        </span>
                      )}
                      {(!item.source || item.source === "manual") && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-zinc-500/10 text-zinc-700 dark:text-zinc-300 border border-zinc-500/20">
                          <span>Manual</span>
                        </span>
                      )}
                    </div>

                    {/* Metric Stats Row */}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--color-fg-muted)] pt-1">
                      <span>
                        <strong className="text-[var(--color-fg)] font-semibold font-mono">
                          {item.views.toLocaleString()}
                        </strong>{" "}
                        views
                      </span>
                      <span>
                        <strong className="text-[var(--color-fg)] font-semibold font-mono">
                          {item.likes.toLocaleString()}
                        </strong>{" "}
                        likes
                      </span>
                      <span>
                        <strong className="text-[var(--color-fg)] font-semibold font-mono">
                          {item.comments.toLocaleString()}
                        </strong>{" "}
                        comments
                      </span>
                      <span>
                        <strong className="text-[var(--color-fg)] font-semibold font-mono">
                          {item.inquiries.toLocaleString()}
                        </strong>{" "}
                        DMs
                      </span>
                      <span>
                        <strong className="text-[var(--color-fg)] font-semibold font-mono">
                          {item.orders.toLocaleString()}
                        </strong>{" "}
                        orders
                      </span>
                    </div>
                  </div>

                  {/* Revenue & Action */}
                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-[var(--color-border)]">
                    <div className="text-right">
                      <span className="text-[10px] text-[var(--color-fg-subtle)] uppercase tracking-wider block">
                        Sales Revenue
                      </span>
                      <span className="text-sm font-bold text-emerald-600 font-mono">
                        Rs {item.revenue_pkr.toLocaleString()}
                      </span>
                    </div>

                    <button
                      onClick={() => setSelectedSnapshot(item)}
                      className="px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-md)] border border-[var(--color-border)] hover:bg-[var(--color-surface-hover)] text-[var(--color-fg)] transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      <span>Details</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Slide-over Detail Drawer */}
        {selectedSnapshot && (
          <div className="fixed inset-0 z-50 overflow-hidden bg-black/40 flex justify-end">
            <div className="w-full max-w-md bg-[var(--color-surface)] h-full shadow-2xl border-l border-[var(--color-border)] flex flex-col justify-between overflow-y-auto animate-in slide-in-from-right duration-200">
              <div className="p-6 border-b border-[var(--color-border)] flex items-start justify-between">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-accent)]">
                    Snapshot Details
                  </span>
                  <h2 className="text-lg font-bold text-[var(--color-fg)] mt-1 capitalize">
                    {selectedSnapshot.platform} Metrics
                  </h2>
                  <p className="text-xs text-[var(--color-fg-muted)]">
                    {selectedSnapshot.period_start} to {selectedSnapshot.period_end}
                  </p>
                  <div className="flex items-center gap-1.5 mt-2">
                    <span className="text-[10px] text-[var(--color-fg-muted)] uppercase tracking-wider font-semibold">Source:</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[var(--color-canvas)] border border-[var(--color-border)] text-[var(--color-fg)]">
                      {selectedSnapshot.source || "manual"}
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedSnapshot(null)}
                  className="p-1 rounded-[var(--radius-sm)] text-[var(--color-fg-subtle)] hover:text-[var(--color-fg)] hover:bg-[var(--color-surface-hover)]"
                  aria-label="Close detail"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-5 flex-1">
                {/* Screenshot Reference Box (v3 P8 Task 108) */}
                {selectedSnapshot.screenshot_url && (
                  <div className="p-3 rounded-[var(--radius-md)] bg-[var(--color-canvas)] border border-[var(--color-border)] flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <FileImage className="w-4 h-4 text-sky-600" />
                      <div>
                        <span className="text-xs font-semibold text-[var(--color-fg)] block">Attached Screenshot</span>
                        <span className="text-[10px] text-[var(--color-fg-muted)]">Private audit reference</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleDeleteScreenshot}
                      className="text-xs text-[var(--color-danger)] hover:underline flex items-center gap-1 cursor-pointer font-medium"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete screenshot</span>
                    </button>
                  </div>
                )}

                {selectedSnapshot.content_item_title && (
                  <div className="p-3 rounded-[var(--radius-md)] bg-[var(--color-canvas)] border border-[var(--color-border)] space-y-1">
                    <span className="text-[10px] text-[var(--color-fg-muted)] uppercase tracking-wider block">
                      Linked Post
                    </span>
                    <span className="text-xs font-semibold text-[var(--color-fg)]">
                      {selectedSnapshot.content_item_title}
                    </span>
                  </div>
                )}

                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-[var(--color-fg)] uppercase tracking-wider">
                    Engagement Breakdown
                  </h4>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded bg-[var(--color-canvas)] border border-[var(--color-border)]">
                      <span className="text-[10px] text-[var(--color-fg-muted)] block">Views</span>
                      <strong className="text-sm font-bold font-mono">{selectedSnapshot.views.toLocaleString()}</strong>
                    </div>
                    <div className="p-2.5 rounded bg-[var(--color-canvas)] border border-[var(--color-border)]">
                      <span className="text-[10px] text-[var(--color-fg-muted)] block">Reach</span>
                      <strong className="text-sm font-bold font-mono">{selectedSnapshot.reach.toLocaleString()}</strong>
                    </div>
                    <div className="p-2.5 rounded bg-[var(--color-canvas)] border border-[var(--color-border)]">
                      <span className="text-[10px] text-[var(--color-fg-muted)] block">Likes</span>
                      <strong className="text-sm font-bold font-mono">{selectedSnapshot.likes.toLocaleString()}</strong>
                    </div>
                    <div className="p-2.5 rounded bg-[var(--color-canvas)] border border-[var(--color-border)]">
                      <span className="text-[10px] text-[var(--color-fg-muted)] block">Comments</span>
                      <strong className="text-sm font-bold font-mono">{selectedSnapshot.comments.toLocaleString()}</strong>
                    </div>
                    <div className="p-2.5 rounded bg-[var(--color-canvas)] border border-[var(--color-border)]">
                      <span className="text-[10px] text-[var(--color-fg-muted)] block">Shares</span>
                      <strong className="text-sm font-bold font-mono">{selectedSnapshot.shares.toLocaleString()}</strong>
                    </div>
                    <div className="p-2.5 rounded bg-[var(--color-canvas)] border border-[var(--color-border)]">
                      <span className="text-[10px] text-[var(--color-fg-muted)] block">Saves</span>
                      <strong className="text-sm font-bold font-mono">{selectedSnapshot.saves.toLocaleString()}</strong>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-[var(--color-fg)] uppercase tracking-wider">
                    Conversions &amp; Growth
                  </h4>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded bg-[var(--color-canvas)] border border-[var(--color-border)]">
                      <span className="text-[10px] text-[var(--color-fg-muted)] block">Follower Net Change</span>
                      <strong className="text-sm font-bold font-mono">
                        {selectedSnapshot.follower_delta > 0
                          ? `+${selectedSnapshot.follower_delta}`
                          : selectedSnapshot.follower_delta}
                      </strong>
                    </div>
                    <div className="p-2.5 rounded bg-[var(--color-canvas)] border border-[var(--color-border)]">
                      <span className="text-[10px] text-[var(--color-fg-muted)] block">Customer DMs</span>
                      <strong className="text-sm font-bold font-mono">{selectedSnapshot.inquiries}</strong>
                    </div>
                    <div className="p-2.5 rounded bg-[var(--color-canvas)] border border-[var(--color-border)]">
                      <span className="text-[10px] text-[var(--color-fg-muted)] block">Orders Confirmed</span>
                      <strong className="text-sm font-bold font-mono">{selectedSnapshot.orders}</strong>
                    </div>
                    <div className="p-2.5 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                      <span className="text-[10px] block">Sales Revenue</span>
                      <strong className="text-sm font-bold font-mono">
                        Rs {selectedSnapshot.revenue_pkr.toLocaleString()}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-6 border-t border-[var(--color-border)] bg-[var(--color-surface)]">
                <button
                  onClick={() => setSelectedSnapshot(null)}
                  className="w-full py-2 border border-[var(--color-border)] rounded-[var(--radius-md)] text-xs font-semibold text-[var(--color-fg)] hover:bg-[var(--color-surface-hover)] transition-colors"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal Entry Form */}
        {business && (
          <MetricsEntryModal
            isOpen={isModalOpen}
            businessId={business.id}
            recentContentItems={recentPosts}
            onClose={() => setIsModalOpen(false)}
            onSuccess={handleSnapshotSuccess}
          />
        )}

        {/* Weekly Review Approval (Gate 3) Modal */}
        {business && (
          <WeeklyReviewGateModal
            isOpen={isGateModalOpen}
            businessId={business.id}
            proposal={activeProposal}
            onClose={() => setIsGateModalOpen(false)}
            onApproved={handleProposalApproved}
            onRejected={handleProposalRejected}
          />
        )}
      </div>
    </AppShell>
  );
}
