"use client";

import React, { useEffect, useState, useRef, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { LoadingState } from "@/components/ui/LoadingState";
import { ErrorState } from "@/components/ui/ErrorState";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  AuthService,
  MessagesService,
  API_URL,
  type ConversationSummary,
  type MessageOut,
} from "@/lib/api";
import type { UserRole } from "@/lib/permissions";
import {
  MessageSquare,
  Send,
  AlertTriangle,
  Ban,
  LifeBuoy,
  ArrowLeft,
  Shield,
  Clock,
  Sparkles,
  Info,
  Calendar,
  Radio,
  CheckCircle2,
  X,
} from "lucide-react";

function formatMessageTime(isoString: string): string {
  try {
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return "";
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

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
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString("en-PK", { month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

function MessagesContent() {
  const searchParams = useSearchParams();
  const initialBookingId = searchParams.get("bookingId");
  const initialSupport = searchParams.get("support");
  const initialConversationId = searchParams.get("conversationId");

  const [role, setRole] = useState<UserRole>("entrepreneur");
  const [userName, setUserName] = useState<string>("User");
  const [currentUserId, setCurrentUserId] = useState<string>("");

  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [selectedConversation, setSelectedConversation] = useState<ConversationSummary | null>(null);
  const [messages, setMessages] = useState<MessageOut[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [messagesLoading, setMessagesLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [inputBody, setInputBody] = useState<string>("");
  const [sending, setSending] = useState<boolean>(false);

  // Modals
  const [showReportModal, setShowReportModal] = useState<boolean>(false);
  const [reportReason, setReportReason] = useState<string>("");
  const [reporting, setReporting] = useState<boolean>(false);
  const [showBlockModal, setShowBlockModal] = useState<boolean>(false);
  const [blocking, setBlocking] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  // Load user details
  useEffect(() => {
    AuthService.getMeApiV1AuthMeGet()
      .then((user) => {
        if (user) {
          setRole(user.role as UserRole);
          setUserName(user.name || "User");
          setCurrentUserId(user.id);
        }
      })
      .catch(() => undefined);
  }, []);

  // Fetch all conversations
  const fetchConversations = useCallback(async (selectId?: string) => {
    try {
      const data = await MessagesService.listMyConversationsApiV1ConversationsGet();
      setConversations(data);
      setError(null);

      // Functional update: depending on selectedConversation here re-created this callback
      // on every refresh, which re-ran the initial-load effect in a loop.
      setSelectedConversation((prev) => {
        if (selectId) {
          const found = data.find((c) => c.id === selectId);
          if (found) return found;
        }
        if (prev) return data.find((c) => c.id === prev.id) ?? prev;
        if (data.length > 0 && typeof window !== "undefined" && window.innerWidth >= 1024) {
          return data[0];
        }
        return prev;
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load conversations";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial load & handle search params (booking / support / direct conversation)
  useEffect(() => {
    let ignore = false;

    async function init() {
      try {
        if (initialBookingId) {
          try {
            const bookingConv = await MessagesService.bookingConversationApiV1BookingsBookingIdConversationPost({
              bookingId: initialBookingId,
            });
            if (!ignore) {
              await fetchConversations(bookingConv.id);
              return;
            }
          } catch {
            // If booking conversation couldn't be loaded, fallback to normal list
          }
        } else if (initialSupport) {
          try {
            const supportConv = await MessagesService.contactSupportApiV1ConversationsSupportPost();
            if (!ignore) {
              await fetchConversations(supportConv.id);
              return;
            }
          } catch {
            // fallback
          }
        }

        if (!ignore) {
          await fetchConversations(initialConversationId ?? undefined);
        }
      } catch {
        if (!ignore) setLoading(false);
      }
    }

    init();
    return () => {
      ignore = true;
    };
  }, [initialBookingId, initialSupport, initialConversationId, fetchConversations]);

  const selectedConversationId = selectedConversation?.id;
  useEffect(() => {
    if (!selectedConversationId) return;
    let ignore = false;

    // Load history, then mark it read.
    MessagesService.getMessagesApiV1ConversationsConversationIdMessagesGet({
      conversationId: selectedConversationId,
      limit: 50,
    })
      .then((page) => {
        if (ignore) return;
        setMessages(page.items);
        if (page.items.length > 0) {
          MessagesService.markReadApiV1ConversationsConversationIdReadPost({
            conversationId: selectedConversationId,
          }).catch(() => undefined);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (ignore) return;
        setMessagesLoading(false);
        setTimeout(scrollToBottom, 100);
      });

    // Set up SSE stream for real-time messages
    let eventSource: EventSource | null = null;
    try {
      const streamUrl = `${API_URL}/api/v1/conversations/${selectedConversationId}/stream`;
      eventSource = new EventSource(streamUrl, { withCredentials: true });

      eventSource.onmessage = (event) => {
        try {
          const newMsg: MessageOut = JSON.parse(event.data);
          setMessages((prev) => {
            if (prev.some((m) => m.id === newMsg.id)) return prev;
            return [...prev, newMsg];
          });
          setTimeout(scrollToBottom, 50);
        } catch {
          // ignore parse errors
        }
      };
    } catch {
      // EventSource not supported or failed
    }

    return () => {
      ignore = true;
      if (eventSource) {
        eventSource.close();
      }
    };
  }, [selectedConversationId]);

  const selectConversation = (conv: ConversationSummary | null) => {
    if (conv?.id !== selectedConversation?.id) {
      setMessages([]);
      setMessagesLoading(conv !== null);
    }
    setSelectedConversation(conv);
  };

  // Send a message
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedConversation || !inputBody.trim() || sending) return;

    const text = inputBody.trim();
    setInputBody("");
    setSending(true);

    try {
      const sent = await MessagesService.sendMessageApiV1ConversationsConversationIdMessagesPost({
        conversationId: selectedConversation.id,
        requestBody: { body: text },
      });

      setMessages((prev) => {
        if (prev.some((m) => m.id === sent.id)) return prev;
        return [...prev, sent];
      });
      setTimeout(scrollToBottom, 50);

      // Refresh conversations list to update snippet
      fetchConversations(selectedConversation.id);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to send message";
      setStatusMessage({ text: msg, type: "error" });
    } finally {
      setSending(false);
    }
  };

  // Contact support action
  const handleContactSupport = async () => {
    try {
      const conv = await MessagesService.contactSupportApiV1ConversationsSupportPost();
      await fetchConversations(conv.id);
      setSelectedConversation(conv);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to open support chat";
      setStatusMessage({ text: msg, type: "error" });
    }
  };

  // Submit report
  const handleReport = async () => {
    if (!selectedConversation || !reportReason.trim()) return;
    setReporting(true);
    try {
      await MessagesService.reportApiV1ReportsPost({
        requestBody: {
          conversation_id: selectedConversation.id,
          reason: reportReason.trim(),
        },
      });
      setShowReportModal(false);
      setReportReason("");
      setStatusMessage({ text: "Report submitted to Hunar administration.", type: "success" });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not submit report";
      setStatusMessage({ text: msg, type: "error" });
    } finally {
      setReporting(false);
    }
  };

  // Block user
  const handleBlock = async () => {
    if (!selectedConversation) return;
    const other = selectedConversation.participants?.find((p) => p.user_id !== currentUserId);
    if (!other) {
      setStatusMessage({ text: "Could not find participant to block.", type: "error" });
      return;
    }
    setBlocking(true);
    try {
      await MessagesService.blockApiV1BlocksPost({
        requestBody: {
          user_id: other.user_id,
        },
      });
      setShowBlockModal(false);
      setStatusMessage({ text: "User has been blocked. Conversation ended.", type: "success" });
      await fetchConversations();
      setSelectedConversation(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to block user";
      setStatusMessage({ text: msg, type: "error" });
    } finally {
      setBlocking(false);
    }
  };

  return (
    <AppShell role={role} userName={userName} pageTitle="Messages">
      <div className="mx-auto flex h-[calc(100vh-140px)] min-h-[500px] max-w-6xl flex-col overflow-hidden rounded-[var(--radius-md)] border-2 border-[var(--color-ink)] bg-[var(--color-surface)] shadow-[4px_4px_0px_0px_var(--color-ink)]">
        {/* Toast alert banner */}
        {statusMessage && (
          <div
            className={`flex items-center justify-between px-4 py-2 text-sm font-medium ${
              statusMessage.type === "success"
                ? "bg-[var(--color-marigold)] text-[var(--color-ink)]"
                : "bg-[var(--color-magenta)] text-white"
            }`}
          >
            <span>{statusMessage.text}</span>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              className="text-current hover:opacity-75"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="grid h-full min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
          {/* Conversation List Column (Hidden on mobile if a conversation is selected) */}
          <div
            className={`flex h-full min-h-0 flex-col border-r-2 border-[var(--color-ink)] bg-[var(--color-cream)] lg:col-span-4 ${
              selectedConversation ? "hidden lg:flex" : "flex"
            }`}
          >
            <div className="flex items-center justify-between border-b-2 border-[var(--color-ink)] p-3">
              <h2 className="font-display text-lg tracking-wide text-[var(--color-ink)]">Inbox</h2>
              <button
                type="button"
                onClick={handleContactSupport}
                className="font-label inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--color-ink)] bg-[var(--color-surface)] px-2.5 py-1 text-xs text-[var(--color-ink)] hover:bg-[var(--color-violet)] hover:text-white"
              >
                <LifeBuoy className="h-3.5 w-3.5" />
                <span>Support</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto">
              {loading ? (
                <div className="p-6">
                  <LoadingState message="Loading conversations..." />
                </div>
              ) : error ? (
                <div className="p-4">
                  <ErrorState
                    message={error}
                    onRetry={() => {
                      setLoading(true);
                      void fetchConversations();
                    }}
                  />
                </div>
              ) : conversations.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={<MessageSquare className="h-8 w-8 text-[var(--color-violet)]" />}
                    title="No messages yet"
                    description="Your chat with booked mentors and Hunar support will appear here."
                  />
                  <div className="mt-4 text-center">
                    <button
                      type="button"
                      onClick={handleContactSupport}
                      className="font-label rounded-[var(--radius-md)] border-2 border-[var(--color-ink)] bg-[var(--color-violet)] px-4 py-2 text-sm text-white hover:bg-[var(--color-plum)]"
                    >
                      Chat with Hunar Support
                    </button>
                  </div>
                </div>
              ) : (
                <div className="divide-y divide-[var(--color-ink)]/15">
                  {conversations.map((conv) => {
                    const isSelected = selectedConversation?.id === conv.id;
                    const isAnnouncement = conv.type === "announcement";
                    const isSupport = conv.type === "support";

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
                        <div
                          className={`grid h-10 w-10 shrink-0 place-items-center rounded-full border border-[var(--color-ink)] text-sm font-bold ${
                            isAnnouncement
                              ? "bg-[var(--color-magenta)] text-white"
                              : isSupport
                              ? "bg-[var(--color-marigold)] text-[var(--color-ink)]"
                              : "bg-[var(--color-lilac)] text-[var(--color-plum)]"
                          }`}
                        >
                          {isAnnouncement ? (
                            <Radio className="h-5 w-5" />
                          ) : isSupport ? (
                            <LifeBuoy className="h-5 w-5" />
                          ) : (
                            <MessageSquare className="h-5 w-5" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-semibold text-sm truncate text-[var(--color-ink)]">
                              {conv.title}
                            </span>
                            <span className="text-[11px] text-[var(--color-ink)]/60 shrink-0">
                              {formatRelativeDate(conv.last_message_at)}
                            </span>
                          </div>

                          <p className="truncate text-xs text-[var(--color-ink)]/75 mt-0.5">
                            {conv.last_message?.body || "Conversation started"}
                          </p>

                          <div className="flex items-center gap-1.5 mt-1.5">
                            <span className="font-label rounded bg-[var(--color-ink)]/10 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-[var(--color-ink)]">
                              {conv.type}
                            </span>
                            {(conv.unread_count ?? 0) > 0 && (
                              <span className="ml-auto inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--color-magenta)] px-1 text-[10px] font-bold text-white">
                                {conv.unread_count}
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

          {/* Active Chat Thread Column */}
          <div
            className={`flex h-full min-h-0 flex-col bg-[var(--color-surface)] lg:col-span-8 ${
              !selectedConversation ? "hidden lg:flex" : "flex"
            }`}
          >
            {selectedConversation ? (
              <>
                {/* Thread Header */}
                <div className="flex items-center justify-between border-b-2 border-[var(--color-ink)] bg-[var(--color-cream)] px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => selectConversation(null)}
                      className="rounded p-1 text-[var(--color-ink)] hover:bg-[var(--color-surface)] lg:hidden"
                      aria-label="Back to conversations"
                    >
                      <ArrowLeft className="h-5 w-5" />
                    </button>
                    <div>
                      <h3 className="font-display text-base text-[var(--color-ink)] leading-tight">
                        {selectedConversation.title}
                      </h3>
                      <p className="text-[11px] text-[var(--color-ink)]/60 capitalize">
                        {selectedConversation.type} chat &bull; Status: {selectedConversation.status}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {selectedConversation.type === "booking" && (
                      <>
                        <button
                          type="button"
                          onClick={() => setShowReportModal(true)}
                          className="font-label inline-flex items-center gap-1 rounded border border-[var(--color-ink)] bg-[var(--color-surface)] px-2 py-1 text-xs text-[var(--color-ink)] hover:bg-[var(--color-magenta)] hover:text-white"
                          title="Report conversation"
                        >
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Report</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowBlockModal(true)}
                          className="font-label inline-flex items-center gap-1 rounded border border-[var(--color-ink)] bg-[var(--color-surface)] px-2 py-1 text-xs text-[var(--color-ink)] hover:bg-black hover:text-white"
                          title="Block user"
                        >
                          <Ban className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Block</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Safety / Compliance Notice */}
                {selectedConversation.notice && (
                  <div className="flex items-center gap-2 bg-[var(--color-marigold)]/30 border-b border-[var(--color-ink)]/20 px-4 py-2 text-xs text-[var(--color-ink)]">
                    <Shield className="h-4 w-4 shrink-0 text-[var(--color-plum)]" />
                    <span>{selectedConversation.notice}</span>
                  </div>
                )}

                {/* Message Bubble List */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {messagesLoading && messages.length === 0 ? (
                    <div className="py-12">
                      <LoadingState message="Loading messages..." />
                    </div>
                  ) : messages.length === 0 ? (
                    <div className="py-12 text-center text-xs text-[var(--color-ink)]/60">
                      No messages yet. Send a message to start the conversation.
                    </div>
                  ) : (
                    messages.map((msg) => {
                      const isMe = msg.sender_id === currentUserId;
                      const isSystem = msg.kind === "system";

                      if (isSystem) {
                        return (
                          <div key={msg.id} className="flex justify-center my-2">
                            <span className="font-label inline-flex items-center gap-1.5 rounded-full border border-[var(--color-ink)]/20 bg-[var(--color-cream)] px-3 py-1 text-xs text-[var(--color-ink)]/75">
                              <Info className="h-3.5 w-3.5" />
                              {msg.body}
                            </span>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}
                        >
                          <div className="max-w-[80%] sm:max-w-[70%]">
                            {!isMe && msg.sender_name && (
                              <p className="text-[11px] font-semibold text-[var(--color-plum)] mb-0.5 ml-1">
                                {msg.sender_name}
                              </p>
                            )}
                            <div
                              className={`rounded-[var(--radius-md)] p-3 text-sm border ${
                                isMe
                                  ? "bg-[var(--color-violet)] text-white border-[var(--color-plum)] rounded-br-none"
                                  : "bg-[var(--color-cream)] text-[var(--color-ink)] border-[var(--color-ink)] rounded-bl-none"
                              }`}
                            >
                              <p className="whitespace-pre-wrap leading-relaxed">{msg.body}</p>
                            </div>
                            <p
                              className={`text-[10px] text-[var(--color-ink)]/50 mt-1 ${
                                isMe ? "text-right mr-1" : "ml-1"
                              }`}
                            >
                              {formatMessageTime(msg.created_at)}
                            </p>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Input Bar */}
                {selectedConversation.can_reply ? (
                  <form
                    onSubmit={handleSendMessage}
                    className="border-t-2 border-[var(--color-ink)] bg-[var(--color-cream)] p-3"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={inputBody}
                        onChange={(e) => setInputBody(e.target.value)}
                        placeholder="Type your message... (Enter to send)"
                        maxLength={2000}
                        disabled={sending}
                        className="flex-1 rounded-[var(--radius-sm)] border-2 border-[var(--color-ink)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-ink)] placeholder-[var(--color-ink)]/40 focus:outline-none focus:ring-2 focus:ring-[var(--color-violet)]"
                      />
                      <button
                        type="submit"
                        disabled={sending || !inputBody.trim()}
                        className="font-label inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border-2 border-[var(--color-ink)] bg-[var(--color-violet)] px-4 py-2 text-sm font-semibold text-white transition-transform active:translate-y-0.5 disabled:opacity-50 hover:bg-[var(--color-plum)] cursor-pointer"
                      >
                        <Send className="h-4 w-4" />
                        <span className="hidden sm:inline">Send</span>
                      </button>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--color-ink)]/50 px-1">
                      <span>Rate limit: 20 msgs / min</span>
                      <span>{inputBody.length}/2000</span>
                    </div>
                  </form>
                ) : (
                  <div className="border-t-2 border-[var(--color-ink)] bg-[var(--color-cream)] p-3 text-center text-xs text-[var(--color-ink)]/60">
                    This conversation is read-only.
                  </div>
                )}
              </>
            ) : (
              <div className="grid h-full place-items-center p-8">
                <EmptyState
                  icon={<MessageSquare className="h-10 w-10 text-[var(--color-violet)]" />}
                  title="Select a conversation"
                  description="Choose a conversation from the left to read messages or reply."
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Report Modal */}
      {showReportModal && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-[var(--radius-md)] border-2 border-[var(--color-ink)] bg-[var(--color-surface)] p-5 shadow-[4px_4px_0px_0px_var(--color-ink)]">
            <h3 className="font-display text-lg text-[var(--color-ink)] flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-[var(--color-magenta)]" />
              Report Conversation
            </h3>
            <p className="mt-2 text-xs text-[var(--color-ink)]/75">
              Please explain why you are reporting this conversation. Hunar administration will review
              the chat logs to take appropriate action.
            </p>
            <textarea
              rows={4}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Reason for report (minimum 3 characters)..."
              className="mt-3 w-full rounded border-2 border-[var(--color-ink)] p-2 text-sm"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowReportModal(false)}
                className="font-label rounded border border-[var(--color-ink)] px-3 py-1.5 text-xs hover:bg-[var(--color-cream)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleReport}
                disabled={reporting || reportReason.trim().length < 3}
                className="font-label rounded border-2 border-[var(--color-ink)] bg-[var(--color-magenta)] px-3 py-1.5 text-xs text-white disabled:opacity-50 hover:bg-black"
              >
                {reporting ? "Submitting..." : "Submit Report"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Block Modal */}
      {showBlockModal && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-[var(--radius-md)] border-2 border-[var(--color-ink)] bg-[var(--color-surface)] p-5 shadow-[4px_4px_0px_0px_var(--color-ink)]">
            <h3 className="font-display text-lg text-[var(--color-ink)] flex items-center gap-2">
              <Ban className="h-5 w-5 text-black" />
              Block User
            </h3>
            <p className="mt-2 text-xs text-[var(--color-ink)]/75">
              Are you sure you want to block this user? This will permanently end the conversation
              and prevent them from messaging you on Hunar.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowBlockModal(false)}
                className="font-label rounded border border-[var(--color-ink)] px-3 py-1.5 text-xs hover:bg-[var(--color-cream)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleBlock}
                disabled={blocking}
                className="font-label rounded border-2 border-[var(--color-ink)] bg-black px-3 py-1.5 text-xs text-white disabled:opacity-50 hover:bg-[var(--color-magenta)]"
              >
                {blocking ? "Blocking..." : "Confirm Block"}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

export default function MessagesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[500px] items-center justify-center p-8">
          <LoadingState message="Loading messages..." />
        </div>
      }
    >
      <MessagesContent />
    </Suspense>
  );
}
