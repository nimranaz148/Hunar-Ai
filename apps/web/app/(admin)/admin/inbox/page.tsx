"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { LoadingState } from "@/components/ui/LoadingState";
import { ErrorState } from "@/components/ui/ErrorState";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  AuthService,
  AdminMessagesService,
  MessagesService,
  AdminConversationStatusRequest,
  type ConversationSummary,
  type MessageOut,
} from "@/lib/api";
import {
  Inbox,
  Send,
  CheckCircle,
  RotateCcw,
  LifeBuoy,
  ArrowLeft,
  X,
} from "lucide-react";

function formatRelativeDate(isoString?: string | null): string {
  if (!isoString) return "";
  try {
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return "";
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return "Yesterday";
    return `${diffDays}d ago`;
  } catch {
    return "";
  }
}

export default function AdminInboxPage() {
  const [userName, setUserName] = useState<string>("Super Admin");
  const [statusFilter, setStatusFilter] = useState<string>("open");
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [selectedConv, setSelectedConv] = useState<ConversationSummary | null>(null);
  const [messages, setMessages] = useState<MessageOut[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [messagesLoading, setMessagesLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [replyText, setReplyText] = useState<string>("");
  const [sending, setSending] = useState<boolean>(false);
  const [toast, setToast] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    AuthService.getMeApiV1AuthMeGet()
      .then((u: { name?: string }) => {
        if (u) setUserName(u.name || "Super Admin");
      })
      .catch(() => undefined);
  }, []);

  const loadInbox = useCallback(
    () =>
      AdminMessagesService.adminConversationsApiV1AdminChatConversationsGet({
        type: "support",
        status: statusFilter === "all" ? null : (statusFilter as "open" | "resolved" | "closed"),
      }),
    [statusFilter]
  );

  const applyInbox = useCallback((data: ConversationSummary[]) => {
    setConversations(data);
    setError(null);
    // Functional update: depending on selectedConv here re-created the fetch on every
    // refresh and refetched in a loop.
    setSelectedConv((prev) => (prev ? (data.find((c) => c.id === prev.id) ?? prev) : prev));
  }, []);

  const inboxError = (err: unknown) =>
    err instanceof Error ? err.message : "Failed to load support inbox";

  // Refresh after an action. Callers that want a spinner set loading first.
  const fetchInbox = useCallback(async () => {
    try {
      applyInbox(await loadInbox());
    } catch (err: unknown) {
      setError(inboxError(err));
    } finally {
      setLoading(false);
    }
  }, [loadInbox, applyInbox]);

  useEffect(() => {
    let ignore = false;
    loadInbox()
      .then((data) => {
        if (!ignore) applyInbox(data);
      })
      .catch((err: unknown) => {
        if (!ignore) setError(inboxError(err));
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [loadInbox, applyInbox]);

  const selectedConvId = selectedConv?.id;
  useEffect(() => {
    if (!selectedConvId) return;
    let ignore = false;
    MessagesService.getMessagesApiV1ConversationsConversationIdMessagesGet({
      conversationId: selectedConvId,
      limit: 50,
    })
      .then((page) => {
        if (!ignore) setMessages(page.items);
      })
      .catch(() => undefined)
      .finally(() => {
        if (ignore) return;
        setMessagesLoading(false);
        setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
      });
    return () => {
      ignore = true;
    };
  }, [selectedConvId]);

  const selectConversation = (conv: ConversationSummary | null) => {
    if (conv?.id !== selectedConv?.id) {
      setMessages([]);
      setMessagesLoading(conv !== null);
    }
    setSelectedConv(conv);
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConv || !replyText.trim() || sending) return;

    const text = replyText.trim();
    setReplyText("");
    setSending(true);

    try {
      const msg = await MessagesService.sendMessageApiV1ConversationsConversationIdMessagesPost({
        conversationId: selectedConv.id,
        requestBody: { body: text },
      });
      setMessages((prev) => [...prev, msg]);
      setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
      fetchInbox();
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : "Failed to send reply";
      setToast({ text: errorMsg, type: "error" });
    } finally {
      setSending(false);
    }
  };

  const handleUpdateStatus = async (newStatus: AdminConversationStatusRequest.status) => {
    if (!selectedConv) return;
    try {
      const updated = await AdminMessagesService.adminStatusApiV1AdminChatConversationsConversationIdPatch({
        conversationId: selectedConv.id,
        requestBody: { status: newStatus },
      });
      setSelectedConv(updated);
      setToast({ text: `Support ticket marked as ${newStatus}.`, type: "success" });
      fetchInbox();
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : "Failed to update ticket status";
      setToast({ text: errorMsg, type: "error" });
    }
  };

  return (
    <AppShell role="super_admin" userName={userName} pageTitle="Support Inbox">
      <div className="mx-auto flex h-[calc(100vh-140px)] min-h-[500px] max-w-6xl flex-col overflow-hidden rounded-[var(--radius-md)] border-2 border-[var(--color-ink)] bg-[var(--color-surface)] shadow-[4px_4px_0px_0px_var(--color-ink)]">
        {toast && (
          <div
            className={`flex items-center justify-between px-4 py-2 text-sm font-medium ${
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

        <div className="grid h-full min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
          {/* Support Ticket List */}
          <div
            className={`flex h-full min-h-0 flex-col border-r-2 border-[var(--color-ink)] bg-[var(--color-cream)] lg:col-span-4 ${
              selectedConv ? "hidden lg:flex" : "flex"
            }`}
          >
            <div className="border-b-2 border-[var(--color-ink)] p-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg text-[var(--color-ink)]">Support Tickets</h2>
                <span className="font-label rounded bg-[var(--color-marigold)] px-2 py-0.5 text-xs font-bold text-[var(--color-ink)]">
                  {conversations.length}
                </span>
              </div>

              {/* Status Filter Tabs */}
              <div className="mt-2.5 flex rounded border border-[var(--color-ink)] bg-[var(--color-surface)] p-0.5">
                {(["open", "resolved", "closed", "all"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => {
                      if (tab !== statusFilter) setLoading(true);
                      setStatusFilter(tab);
                    }}
                    className={`font-label flex-1 rounded py-1 text-center text-xs capitalize ${
                      statusFilter === tab
                        ? "bg-[var(--color-violet)] text-white font-semibold"
                        : "text-[var(--color-ink)]/75 hover:bg-[var(--color-cream)]"
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto">
              {loading ? (
                <div className="p-6">
                  <LoadingState message="Loading tickets..." />
                </div>
              ) : error ? (
                <div className="p-4">
                  <ErrorState
                    message={error}
                    onRetry={() => {
                      setLoading(true);
                      void fetchInbox();
                    }}
                  />
                </div>
              ) : conversations.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={<Inbox className="h-8 w-8 text-[var(--color-violet)]" />}
                    title="No tickets found"
                    description={`No support conversations in ${statusFilter} state.`}
                  />
                </div>
              ) : (
                <div className="divide-y divide-[var(--color-ink)]/15">
                  {conversations.map((conv) => {
                    const isSelected = selectedConv?.id === conv.id;
                    const unread = conv.unread_count ?? 0;
                    return (
                      <button
                        key={conv.id}
                        type="button"
                        onClick={() => selectConversation(conv)}
                        className={`w-full text-left p-3.5 transition-colors cursor-pointer flex items-start gap-3 ${
                          isSelected
                            ? "bg-[var(--color-surface)] border-l-4 border-l-[var(--color-violet)]"
                            : "hover:bg-[var(--color-surface)]/60"
                        }`}
                      >
                        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--color-marigold)] text-[var(--color-ink)]">
                          <LifeBuoy className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-sm truncate text-[var(--color-ink)]">
                              {conv.title}
                            </span>
                            <span className="text-[11px] text-[var(--color-ink)]/60">
                              {formatRelativeDate(conv.last_message_at)}
                            </span>
                          </div>
                          <p className="truncate text-xs text-[var(--color-ink)]/75 mt-0.5">
                            {conv.last_message?.body || "Ticket opened"}
                          </p>
                          <div className="flex items-center gap-2 mt-1.5">
                            <span
                              className={`font-label rounded px-1.5 py-0.2 text-[10px] uppercase font-bold ${
                                conv.status === "open"
                                  ? "bg-[var(--color-magenta)] text-white"
                                  : conv.status === "resolved"
                                  ? "bg-[var(--color-marigold)] text-[var(--color-ink)]"
                                  : "bg-gray-200 text-gray-700"
                              }`}
                            >
                              {conv.status}
                            </span>
                            {unread > 0 && (
                              <span className="ml-auto inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--color-magenta)] px-1 text-[10px] font-bold text-white">
                                {unread}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Ticket Messages View */}
          <div
            className={`flex h-full min-h-0 flex-col bg-[var(--color-surface)] lg:col-span-8 ${
              !selectedConv ? "hidden lg:flex" : "flex"
            }`}
          >
            {selectedConv ? (
              <>
                <div className="flex items-center justify-between border-b-2 border-[var(--color-ink)] bg-[var(--color-cream)] px-4 py-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => selectConversation(null)}
                      className="rounded p-1 text-[var(--color-ink)] lg:hidden"
                    >
                      <ArrowLeft className="h-5 w-5" />
                    </button>
                    <div>
                      <h3 className="font-display text-base text-[var(--color-ink)]">
                        {selectedConv.title}
                      </h3>
                      <p className="text-[11px] text-[var(--color-ink)]/60">
                        Status: <strong className="uppercase">{selectedConv.status}</strong>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {selectedConv.status === "open" ? (
                      <button
                        type="button"
                        onClick={() => handleUpdateStatus(AdminConversationStatusRequest.status.RESOLVED)}
                        className="font-label inline-flex items-center gap-1 rounded border-2 border-[var(--color-ink)] bg-[var(--color-marigold)] px-2.5 py-1 text-xs font-bold text-[var(--color-ink)] hover:bg-black hover:text-white"
                      >
                        <CheckCircle className="h-3.5 w-3.5" />
                        <span>Mark Resolved</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleUpdateStatus(AdminConversationStatusRequest.status.OPEN)}
                        className="font-label inline-flex items-center gap-1 rounded border-2 border-[var(--color-ink)] bg-[var(--color-surface)] px-2.5 py-1 text-xs font-bold text-[var(--color-ink)] hover:bg-[var(--color-violet)] hover:text-white"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Reopen Ticket</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {messagesLoading ? (
                    <div className="py-12">
                      <LoadingState message="Loading conversation..." />
                    </div>
                  ) : messages.length === 0 ? (
                    <div className="py-12 text-center text-xs text-[var(--color-ink)]/60">
                      No messages yet.
                    </div>
                  ) : (
                    messages.map((msg) => {
                      const isMe = msg.sender_name?.toLowerCase().includes("admin") || false;
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}
                        >
                          <div className="max-w-[80%]">
                            <p className="text-[11px] font-semibold text-[var(--color-plum)] mb-0.5">
                              {msg.sender_name || (isMe ? "Support Agent" : "User")}
                            </p>
                            <div
                              className={`rounded-[var(--radius-md)] p-3 text-sm border ${
                                isMe
                                  ? "bg-[var(--color-violet)] text-white border-[var(--color-plum)]"
                                  : "bg-[var(--color-cream)] text-[var(--color-ink)] border-[var(--color-ink)]"
                              }`}
                            >
                              <p className="whitespace-pre-wrap">{msg.body}</p>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                <form
                  onSubmit={handleSendReply}
                  className="border-t-2 border-[var(--color-ink)] bg-[var(--color-cream)] p-3"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Reply to user as Support Admin..."
                      disabled={sending}
                      className="flex-1 rounded border-2 border-[var(--color-ink)] bg-[var(--color-surface)] px-3 py-2 text-sm focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={sending || !replyText.trim()}
                      className="font-label inline-flex items-center gap-1.5 rounded border-2 border-[var(--color-ink)] bg-[var(--color-violet)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 hover:bg-[var(--color-plum)]"
                    >
                      <Send className="h-4 w-4" />
                      <span>Reply</span>
                    </button>
                  </div>
                </form>
              </>
            ) : (
              <div className="grid h-full place-items-center p-8">
                <EmptyState
                  icon={<Inbox className="h-10 w-10 text-[var(--color-violet)]" />}
                  title="Select a support ticket"
                  description="Choose a ticket on the left to read customer messages and respond."
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
