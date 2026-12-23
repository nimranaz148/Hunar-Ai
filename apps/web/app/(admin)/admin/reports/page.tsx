"use client";

import React, { useEffect, useState, useCallback } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { LoadingState } from "@/components/ui/LoadingState";
import { ErrorState } from "@/components/ui/ErrorState";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  AuthService,
  AdminMessagesService,
  MessagesService,
  ResolveReportRequest,
  type ReportOut,
  type MessageOut,
} from "@/lib/api";
import {
  AlertTriangle,
  ShieldAlert,
  Eye,
  CheckCircle,
  X,
} from "lucide-react";

export default function AdminReportsPage() {
  const [userName, setUserName] = useState<string>("Super Admin");
  const [reports, setReports] = useState<ReportOut[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("open");
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Review modal state
  const [activeReport, setActiveReport] = useState<ReportOut | null>(null);
  const [accessReason, setAccessReason] = useState<string>("");
  const [reviewMessages, setReviewMessages] = useState<MessageOut[] | null>(null);
  const [loadingMessages, setLoadingMessages] = useState<boolean>(false);

  // Resolution modal state
  const [resolvingReport, setResolvingReport] = useState<ReportOut | null>(null);
  const [resolveAction, setResolveAction] = useState<ResolveReportRequest.action>(
    ResolveReportRequest.action.DISMISS
  );
  const [resolveNote, setResolveNote] = useState<string>("");
  const [submittingResolution, setSubmittingResolution] = useState<boolean>(false);

  const [toast, setToast] = useState<{ text: string; type: "success" | "error" } | null>(null);

  useEffect(() => {
    AuthService.getMeApiV1AuthMeGet()
      .then((u: { name?: string }) => {
        if (u) setUserName(u.name || "Super Admin");
      })
      .catch(() => undefined);
  }, []);

  const loadReports = useCallback(
    () =>
      AdminMessagesService.adminReportsApiV1AdminChatReportsGet({
        status: statusFilter === "all" ? null : (statusFilter as "open" | "resolved"),
      }),
    [statusFilter]
  );
  const reportsError = (err: unknown) =>
    err instanceof Error ? err.message : "Failed to load reports";

  // Refresh after an action. Callers that want a spinner set loading first.
  const fetchReports = useCallback(async () => {
    try {
      setReports(await loadReports());
      setError(null);
    } catch (err: unknown) {
      setError(reportsError(err));
    } finally {
      setLoading(false);
    }
  }, [loadReports]);

  useEffect(() => {
    let ignore = false;
    loadReports()
      .then((data) => {
        if (ignore) return;
        setReports(data);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!ignore) setError(reportsError(err));
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [loadReports]);

  // Read conversation with audited reason
  const handleReadConversation = async () => {
    if (!activeReport || !accessReason.trim()) return;
    setLoadingMessages(true);
    try {
      const page = await MessagesService.getMessagesApiV1ConversationsConversationIdMessagesGet({
        conversationId: activeReport.conversation_id,
        reason: accessReason.trim(),
        limit: 50,
      });
      setReviewMessages(page.items);
      setToast({ text: "Conversation loaded. Access logged to audit trail.", type: "success" });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not access conversation";
      setToast({ text: msg, type: "error" });
    } finally {
      setLoadingMessages(false);
    }
  };

  // Submit report resolution
  const handleResolve = async () => {
    if (!resolvingReport || !resolveNote.trim()) return;
    setSubmittingResolution(true);
    try {
      await AdminMessagesService.adminResolveApiV1AdminChatReportsReportIdResolvePost({
        reportId: resolvingReport.id,
        requestBody: {
          action: resolveAction,
          note: resolveNote.trim(),
        },
      });
      setResolvingReport(null);
      setResolveNote("");
      setActiveReport(null);
      setReviewMessages(null);
      setToast({ text: `Report resolved (${resolveAction}).`, type: "success" });
      fetchReports();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to resolve report";
      setToast({ text: msg, type: "error" });
    } finally {
      setSubmittingResolution(false);
    }
  };

  return (
    <AppShell role="super_admin" userName={userName} pageTitle="Chat Safety Reports">
      <div className="mx-auto max-w-6xl space-y-5">
        {toast && (
          <div
            className={`flex items-center justify-between rounded-[var(--radius-sm)] border-2 border-[var(--color-ink)] px-4 py-2 text-sm font-medium ${
              toast.type === "success"
                ? "bg-[var(--color-marigold)] text-[var(--color-ink)]"
                : "bg-[var(--color-magenta)] text-white"
            }`}
          >
            <span>{toast.text}</span>
            <button type="button" onClick={() => setToast(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="rounded-[var(--radius-md)] border-2 border-[var(--color-ink)] bg-[var(--color-surface)] p-5 shadow-[4px_4px_0px_0px_var(--color-ink)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-2 border-[var(--color-ink)] pb-4">
            <div>
              <h2 className="font-display text-xl text-[var(--color-ink)] flex items-center gap-2">
                <ShieldAlert className="h-6 w-6 text-[var(--color-magenta)]" />
                Moderation Queue
              </h2>
              <p className="text-xs text-[var(--color-ink)]/75 mt-0.5">
                Investigate user harassment or policy violations. Every admin conversation review is logged with reason.
              </p>
            </div>

            <div className="flex rounded border border-[var(--color-ink)] bg-[var(--color-cream)] p-0.5">
              {(["open", "resolved", "all"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    if (tab !== statusFilter) setLoading(true);
                    setStatusFilter(tab);
                  }}
                  className={`font-label px-3 py-1 text-xs capitalize ${
                    statusFilter === tab
                      ? "bg-[var(--color-violet)] text-white font-semibold rounded"
                      : "text-[var(--color-ink)]/75 hover:bg-[var(--color-surface)]"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4">
            {loading ? (
              <div className="py-12">
                <LoadingState message="Loading safety reports..." />
              </div>
            ) : error ? (
              <ErrorState
                message={error}
                onRetry={() => {
                  setLoading(true);
                  void fetchReports();
                }}
              />
            ) : reports.length === 0 ? (
              <div className="py-12">
                <EmptyState
                  icon={<AlertTriangle className="h-8 w-8 text-[var(--color-marigold)]" />}
                  title="No reports found"
                  description={`No safety reports in ${statusFilter} state.`}
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className="border-b-2 border-[var(--color-ink)] bg-[var(--color-cream)] text-xs font-label uppercase text-[var(--color-ink)]">
                      <th className="p-3">Reported At</th>
                      <th className="p-3">Reporter</th>
                      <th className="p-3">Reason</th>
                      <th className="p-3">Status</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-ink)]/20">
                    {reports.map((report) => (
                      <tr key={report.id} className="hover:bg-[var(--color-cream)]/50">
                        <td className="p-3 text-xs text-[var(--color-ink)]/70 whitespace-nowrap">
                          {new Date(report.created_at).toLocaleString("en-PK")}
                        </td>
                        <td className="p-3 font-semibold text-[var(--color-ink)]">
                          {report.reporter_name || "Anonymous User"}
                        </td>
                        <td className="p-3 text-xs text-[var(--color-ink)] max-w-xs truncate">
                          {report.reason}
                        </td>
                        <td className="p-3">
                          <span
                            className={`font-label rounded px-2 py-0.5 text-[10px] uppercase font-bold ${
                              report.status === "open"
                                ? "bg-[var(--color-magenta)] text-white"
                                : "bg-[var(--color-marigold)] text-[var(--color-ink)]"
                            }`}
                          >
                            {report.status}
                          </span>
                        </td>
                        <td className="p-3 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveReport(report);
                              setAccessReason(`Investigating report #${report.id.slice(0, 8)}: ${report.reason.slice(0, 40)}`);
                              setReviewMessages(null);
                            }}
                            className="font-label inline-flex items-center gap-1 rounded border border-[var(--color-ink)] bg-[var(--color-surface)] px-2.5 py-1 text-xs text-[var(--color-ink)] hover:bg-[var(--color-violet)] hover:text-white"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Read Chat</span>
                          </button>

                          {report.status === "open" && (
                            <button
                              type="button"
                              onClick={() => {
                                setResolvingReport(report);
                                setResolveAction(ResolveReportRequest.action.WARN);
                                setResolveNote("");
                              }}
                              className="font-label inline-flex items-center gap-1 rounded border-2 border-[var(--color-ink)] bg-[var(--color-marigold)] px-2.5 py-1 text-xs font-bold text-[var(--color-ink)] hover:bg-black hover:text-white"
                            >
                              <CheckCircle className="h-3.5 w-3.5" />
                              <span>Resolve</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Audited Conversation Review Drawer / Modal */}
      {activeReport && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4">
          <div className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-[var(--radius-md)] border-2 border-[var(--color-ink)] bg-[var(--color-surface)] shadow-[6px_6px_0px_0px_var(--color-ink)]">
            <div className="flex items-center justify-between border-b-2 border-[var(--color-ink)] bg-[var(--color-cream)] p-4">
              <div>
                <h3 className="font-display text-lg text-[var(--color-ink)] flex items-center gap-2">
                  <ShieldAlert className="h-5 w-5 text-[var(--color-magenta)]" />
                  Audited Chat Review
                </h3>
                <p className="text-xs text-[var(--color-ink)]/70">
                  Report reason: <span className="font-medium">{activeReport.reason}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveReport(null);
                  setReviewMessages(null);
                }}
                className="text-[var(--color-ink)] hover:opacity-75"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-4 flex-1 overflow-y-auto space-y-3">
              {!reviewMessages ? (
                <div className="space-y-3">
                  <div className="rounded border-2 border-[var(--color-magenta)] bg-[var(--color-magenta)]/10 p-3 text-xs text-[var(--color-ink)]">
                    <p className="font-bold">⚠️ Access Control Notice</p>
                    <p className="mt-1">
                      Mentor-mentee chats are confidential. To read this conversation, you must supply
                      an audit reason. This action will be logged in the immutable audit ledger.
                    </p>
                  </div>
                  <label className="block text-xs font-semibold text-[var(--color-ink)]">
                    Official Reason for Access:
                  </label>
                  <input
                    type="text"
                    value={accessReason}
                    onChange={(e) => setAccessReason(e.target.value)}
                    className="w-full rounded border-2 border-[var(--color-ink)] p-2 text-sm"
                  />
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setActiveReport(null)}
                      className="font-label rounded border border-[var(--color-ink)] px-3 py-1.5 text-xs"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleReadConversation}
                      disabled={loadingMessages || !accessReason.trim()}
                      className="font-label rounded border-2 border-[var(--color-ink)] bg-[var(--color-violet)] px-4 py-1.5 text-xs font-bold text-white disabled:opacity-50 hover:bg-[var(--color-plum)]"
                    >
                      {loadingMessages ? "Logging & Loading..." : "Acknowledge & View Chat"}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  {reviewMessages.length === 0 ? (
                    <p className="text-center text-xs text-[var(--color-ink)]/60 py-6">
                      No messages recorded in this conversation.
                    </p>
                  ) : (
                    reviewMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`p-2.5 rounded border ${
                          msg.kind === "system"
                            ? "bg-gray-100 text-gray-700 text-center text-xs"
                            : "bg-[var(--color-cream)] border-[var(--color-ink)] text-sm"
                        }`}
                      >
                        <div className="flex justify-between text-[11px] text-[var(--color-ink)]/60 font-semibold mb-1">
                          <span>{msg.sender_name || "User"}</span>
                          <span>{new Date(msg.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                        </div>
                        <p className="whitespace-pre-wrap">{msg.body}</p>
                      </div>
                    ))
                  )}

                  {activeReport.status === "open" && (
                    <div className="pt-4 border-t border-[var(--color-ink)]/20 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setResolvingReport(activeReport);
                          setResolveAction(ResolveReportRequest.action.WARN);
                          setResolveNote("");
                        }}
                        className="font-label rounded border-2 border-[var(--color-ink)] bg-[var(--color-marigold)] px-3 py-1.5 text-xs font-bold text-[var(--color-ink)] hover:bg-black hover:text-white"
                      >
                        Proceed to Resolution
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Resolution Modal */}
      {resolvingReport && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-[var(--radius-md)] border-2 border-[var(--color-ink)] bg-[var(--color-surface)] p-5 shadow-[6px_6px_0px_0px_var(--color-ink)]">
            <h3 className="font-display text-lg text-[var(--color-ink)] flex items-center gap-2">
              <CheckCircle className="h-5 w-5 text-[var(--color-marigold)]" />
              Resolve Safety Report
            </h3>

            <div className="mt-3 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--color-ink)] mb-1">
                  Enforcement Action:
                </label>
                <select
                  value={resolveAction}
                  onChange={(e) => setResolveAction(e.target.value as ResolveReportRequest.action)}
                  className="w-full rounded border-2 border-[var(--color-ink)] bg-[var(--color-surface)] p-2 text-sm"
                >
                  <option value="warn">Warn User (Issue policy warning notice)</option>
                  <option value="suspend">Suspend User (Block account access immediately)</option>
                  <option value="dismiss">Dismiss (No violation found)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--color-ink)] mb-1">
                  Resolution Note (Audited):
                </label>
                <textarea
                  rows={3}
                  value={resolveNote}
                  onChange={(e) => setResolveNote(e.target.value)}
                  placeholder="Explain the reason for this action..."
                  className="w-full rounded border-2 border-[var(--color-ink)] p-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResolvingReport(null)}
                  className="font-label rounded border border-[var(--color-ink)] px-3 py-1.5 text-xs hover:bg-[var(--color-cream)]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleResolve}
                  disabled={submittingResolution || !resolveNote.trim()}
                  className="font-label rounded border-2 border-[var(--color-ink)] bg-[var(--color-violet)] px-4 py-1.5 text-xs font-bold text-white disabled:opacity-50 hover:bg-[var(--color-plum)]"
                >
                  {submittingResolution ? "Submitting..." : "Apply Resolution"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
