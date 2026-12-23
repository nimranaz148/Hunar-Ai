"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import Link from "next/link";
import { useRouter, useParams } from "next/navigation";
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  PhoneOff,
  MessageSquare,
  ShieldCheck,
  Signal,
  AlertTriangle,
  RotateCcw,
  Send,
  ExternalLink,
  PhoneCall,
  Clock,
  Sparkles,
  CheckCircle2,
  X,
  ChevronRight,
  UserCheck,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import {
  BookingsService,
  MessagesService,
  BookingDetailResponse,
  RoomTokenResponse,
  MessageOut,
  ConversationSummary,
  AuthService,
  ApiError,
  apiErrorDetail,
} from "@/lib/api";
import type { UserRole } from "@/lib/permissions";
import type {
  IAgoraRTCClient,
  ICameraVideoTrack,
  IMicrophoneAudioTrack,
} from "agora-rtc-sdk-ng";

const MAX_CONNECT_ATTEMPTS = 2;
const RETRY_DELAY_MS = 2000;

export default function SessionRoomPage() {
  const routeParams = useParams();
  const bookingId = (routeParams?.bookingId as string) || "";
  const router = useRouter();

  // Booking & Auth State
  const [booking, setBooking] = useState<BookingDetailResponse | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [currentUserRole, setCurrentUserRole] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [pageError, setPageError] = useState<string | null>(null);

  // Agora State
  const [roomToken, setRoomToken] = useState<RoomTokenResponse | null>(null);
  const [isJoined, setIsJoined] = useState<boolean>(false);
  // The other participant, as Agora reports them. Nothing is shown as connected until they are.
  const [remoteState, setRemoteState] = useState<"waiting" | "joined" | "left">("waiting");
  const [remoteSpeaking, setRemoteSpeaking] = useState<boolean>(false);
  // No Agora credentials on the server: the room works without live audio.
  const [isDemoRoom, setIsDemoRoom] = useState<boolean>(false);
  const [connectionQuality, setConnectionQuality] = useState<"excellent" | "good" | "reconnecting">("excellent");
  const [isMicOn, setIsMicOn] = useState<boolean>(true);
  const [isCameraOn, setIsCameraOn] = useState<boolean>(false);
  const [isFallbackMode, setIsFallbackMode] = useState<boolean>(false);

  // Live Session Presence & Stats
  const [verifiedMinutes, setVerifiedMinutes] = useState<number>(0);
  const [isDelivered, setIsDelivered] = useState<boolean>(false);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);

  // In-Room Chat Drawer State
  const [isChatOpen, setIsChatOpen] = useState<boolean>(false);
  const [chatConversation, setChatConversation] = useState<ConversationSummary | null>(null);
  const [messages, setMessages] = useState<MessageOut[]>([]);
  const [newMessageText, setNewMessageText] = useState<string>("");
  const [isSendingMessage, setIsSendingMessage] = useState<boolean>(false);
  const [unreadChatCount, setUnreadChatCount] = useState<number>(0);
  const chatScrollRef = useRef<HTMLDivElement>(null);

  // Media references
  const localVideoRef = useRef<HTMLDivElement>(null);
  const remoteVideoRef = useRef<HTMLDivElement>(null);
  const agoraClientRef = useRef<IAgoraRTCClient | null>(null);
  const localAudioTrackRef = useRef<IMicrophoneAudioTrack | null>(null);
  const localVideoTrackRef = useRef<ICameraVideoTrack | null>(null);
  // Refs, not state: changing them must not re-run the connect effect mid-connection.
  const connectAttemptsRef = useRef(0);
  const connectingRef = useRef(false);
  // Lets the retry timer call the latest initializeAgora.
  const initializeAgoraRef = useRef<() => Promise<void>>(async () => undefined);

  // 1. Initial Load: Booking details & Current User
  useEffect(() => {
    let isMounted = true;

    async function loadSession() {
      try {
        setIsLoading(true);
        setPageError(null);

        // Current user
        try {
          const user = await AuthService.getMeApiV1AuthMeGet();
          if (user && isMounted) {
            setCurrentUserId(user.id);
            setCurrentUserRole(user.role);
          }
        } catch {
          // Proceed even if me call fails
        }

        // Booking details
        const b = await BookingsService.getBookingDetailsApiV1BookingsBookingIdGet({
          bookingId,
        });
        if (!isMounted) return;
        setBooking(b);
        setVerifiedMinutes(b.verified_minutes || 0);
        setIsDelivered(b.delivered || false);

        // Load room token
        try {
          const tokenRes = await BookingsService.getBookingRoomTokenApiV1BookingsBookingIdRoomTokenPost({
            bookingId,
          });
          if (!isMounted) return;
          setRoomToken(tokenRes);
        } catch (tokenErr: unknown) {
          if (!isMounted) return;
          const msg = apiErrorDetail(tokenErr, "Failed to issue session token");
          // Check if join window error
          if (msg.includes("Join window")) {
            setPageError(msg);
            setIsLoading(false);
            return;
          }
          // Fallback to external meeting link
          setIsFallbackMode(true);
        }

        // Locate existing Phase 2 chat conversation for this booking
        try {
          const convList = await MessagesService.listMyConversationsApiV1ConversationsGet();
          const target = convList.find((c) => c.booking_id === bookingId);
          if (target && isMounted) {
            setChatConversation(target);
            const msgPage = await MessagesService.getMessagesApiV1ConversationsConversationIdMessagesGet({
              conversationId: target.id,
              limit: 50,
            });
            if (isMounted) {
              setMessages(msgPage.items || []);
            }
          }
        } catch (chatErr) {
          // Non-critical, chat will be disabled if unavailable
        }

        setIsLoading(false);
      } catch (err: unknown) {
        if (!isMounted) return;
        const msg = apiErrorDetail(err, "Could not load booking session");
        setPageError(msg);
        setIsLoading(false);
      }
    }

    loadSession();

    return () => {
      isMounted = false;
    };
  }, [bookingId]);

  // 2. Call Timer & Periodic Presence Sync
  useEffect(() => {
    if (isLoading || pageError || isFallbackMode) return;

    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    const presenceInterval = setInterval(async () => {
      try {
        const status = await BookingsService.getBookingRoomStatusApiV1BookingsBookingIdRoomStatusGet({
          bookingId,
        });
        setVerifiedMinutes(status.verified_minutes);
        setIsDelivered(status.delivered);
      } catch {
        // Silent background sync
      }
    }, 15000);

    return () => {
      clearInterval(timer);
      clearInterval(presenceInterval);
    };
  }, [bookingId, isLoading, pageError, isFallbackMode]);

  // 3. Connect to Agora RTC Channel (Audio-first by default)
  const initializeAgora = useCallback(async () => {
    if (!roomToken || typeof window === "undefined" || connectingRef.current) return;
    connectingRef.current = true;
    connectAttemptsRef.current += 1;

    try {
      const AgoraRTC = (await import("agora-rtc-sdk-ng")).default;

      // Handle mock/dev credentials or unconfigured Agora environment
      if (
        !roomToken.app_id ||
        roomToken.app_id.startsWith("mock") ||
        roomToken.token.startsWith("mock")
      ) {
        // Simulated room connection for local dev / testing
        setIsDemoRoom(true);
        setIsJoined(true);
        setConnectionQuality("excellent");
        // Record presence join on backend
        await BookingsService.postRoomPresenceApiV1BookingsBookingIdRoomPresencePost({
          bookingId,
          requestBody: { action: "join", source: "client" },
        });
        return;
      }

      // Live Agora RTC Client
      const client = AgoraRTC.createClient({ mode: "rtc", codec: "vp8" });
      agoraClientRef.current = client;

      // Quality monitoring
      client.on("network-quality", (stats) => {
        if (stats.downlinkNetworkQuality <= 2) {
          setConnectionQuality("excellent");
        } else if (stats.downlinkNetworkQuality <= 4) {
          setConnectionQuality("good");
        } else {
          setConnectionQuality("reconnecting");
        }
      });

      // The other participant's presence and voice, from Agora's own events.
      client.on("user-joined", () => setRemoteState("joined"));
      client.on("user-left", () => {
        setRemoteState(client.remoteUsers.length > 0 ? "joined" : "left");
        setRemoteSpeaking(false);
      });
      client.enableAudioVolumeIndicator();
      client.on("volume-indicator", (volumes) => {
        const localUid = client.uid;
        setRemoteSpeaking(volumes.some((v) => v.uid !== localUid && v.level > 5));
      });

      // Remote media subscriptions
      client.on("user-published", async (user, mediaType) => {
        setRemoteState("joined");
        await client.subscribe(user, mediaType);
        if (mediaType === "audio") {
          user.audioTrack?.play();
        }
        if (mediaType === "video" && remoteVideoRef.current) {
          user.videoTrack?.play(remoteVideoRef.current);
        }
      });

      // Join Channel
      await client.join(
        roomToken.app_id,
        roomToken.channel_name,
        roomToken.token,
        roomToken.uid
      );

      // Create Microphone Track (Audio-first on by default)
      const micTrack = await AgoraRTC.createMicrophoneAudioTrack();
      localAudioTrackRef.current = micTrack;
      await client.publish(micTrack);

      setIsJoined(true);
      setConnectionQuality("excellent");
      // Someone may already be in the room when we arrive.
      if (client.remoteUsers.length > 0) setRemoteState("joined");

      // Log Presence Join on server
      await BookingsService.postRoomPresenceApiV1BookingsBookingIdRoomPresencePost({
        bookingId,
        requestBody: { action: "join", source: "client" },
      });
    } catch (err) {
      console.error("Agora RTC Connection failed:", err);
      // Drop the half-open client before retrying or falling back.
      await agoraClientRef.current?.leave().catch(() => undefined);
      agoraClientRef.current = null;
      connectingRef.current = false;
      if (connectAttemptsRef.current >= MAX_CONNECT_ATTEMPTS) {
        setIsFallbackMode(true);
      } else {
        window.setTimeout(() => void initializeAgoraRef.current(), RETRY_DELAY_MS);
      }
      return;
    }
    connectingRef.current = false;
  }, [roomToken, bookingId]);

  useEffect(() => {
    initializeAgoraRef.current = initializeAgora;
  }, [initializeAgora]);

  // Join the Agora channel once a token is available. State changes happen in Agora's
  // async callbacks, after the connection attempt starts.
  useEffect(() => {
    if (!roomToken || isJoined || isFallbackMode) return;
    async function connect() {
      await initializeAgora();
    }
    void connect();
  }, [roomToken, isJoined, isFallbackMode, initializeAgora]);

  // Clean up media tracks and signal leave on unmount
  useEffect(() => {
    return () => {
      try {
        if (localAudioTrackRef.current) {
          localAudioTrackRef.current.close();
        }
        if (localVideoTrackRef.current) {
          localVideoTrackRef.current.close();
        }
        if (agoraClientRef.current) {
          agoraClientRef.current.leave();
        }
        BookingsService.postRoomPresenceApiV1BookingsBookingIdRoomPresencePost({
          bookingId,
          requestBody: { action: "leave", source: "client" },
        }).catch(() => {});
      } catch {
        // Cleanup safety
      }
    };
  }, [bookingId]);

  // Media Controls: Mic Toggle
  const toggleMic = async () => {
    if (localAudioTrackRef.current) {
      const willEnable = !isMicOn;
      await localAudioTrackRef.current.setEnabled(willEnable);
      setIsMicOn(willEnable);
    } else {
      setIsMicOn((prev) => !prev);
    }
  };

  // Media Controls: Camera Toggle
  const toggleCamera = async () => {
    try {
      if (!isCameraOn) {
        if (typeof window !== "undefined") {
          const AgoraRTC = (await import("agora-rtc-sdk-ng")).default;
          const cameraTrack = await AgoraRTC.createCameraVideoTrack();
          localVideoTrackRef.current = cameraTrack;
          if (agoraClientRef.current) {
            await agoraClientRef.current.publish(cameraTrack);
          }
          if (localVideoRef.current) {
            cameraTrack.play(localVideoRef.current);
          }
          setIsCameraOn(true);
        }
      } else {
        if (localVideoTrackRef.current) {
          if (agoraClientRef.current) {
            await agoraClientRef.current.unpublish(localVideoTrackRef.current);
          }
          localVideoTrackRef.current.close();
          localVideoTrackRef.current = null;
        }
        setIsCameraOn(false);
      }
    } catch (err) {
      console.error("Failed to toggle camera:", err);
    }
  };

  // Leave Call
  const handleLeaveCall = async () => {
    try {
      await BookingsService.postRoomPresenceApiV1BookingsBookingIdRoomPresencePost({
        bookingId,
        requestBody: { action: "leave", source: "client" },
      });
      if (agoraClientRef.current) {
        await agoraClientRef.current.leave();
      }
    } catch {
      // Continue navigation
    }
    const returnPath = currentUserRole === "mentor" ? "/mentor" : "/mentors/bookings";
    router.push(returnPath);
  };

  // In-Room Chat: Send message
  const handleSendChatMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessageText.trim() || !chatConversation || isSendingMessage) return;

    try {
      setIsSendingMessage(true);
      const sent = await MessagesService.sendMessageApiV1ConversationsConversationIdMessagesPost({
        conversationId: chatConversation.id,
        requestBody: { body: newMessageText.trim() },
      });
      setMessages((prev) => [...prev, sent]);
      setNewMessageText("");
      setTimeout(() => {
        chatScrollRef.current?.scrollTo({
          top: chatScrollRef.current.scrollHeight,
          behavior: "smooth",
        });
      }, 50);
    } catch (err) {
      console.error("Failed to send message:", err);
    } finally {
      setIsSendingMessage(false);
    }
  };

  // Format call timer
  const formatTimer = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  // Loading state
  if (isLoading) {
    return (
      <AppShell role={(currentUserRole as UserRole | null) || "entrepreneur"}>
        <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center">
          <div className="w-12 h-12 border-4 border-[var(--color-primary)] border-t-transparent rounded-full animate-spin mb-4" />
          <h2 className="text-xl font-bold text-[var(--color-fg)]">Entering Mentoring Room...</h2>
          <p className="text-sm text-[var(--color-fg-muted)] mt-1">
            Setting up your secure audio channel and presence checks.
          </p>
        </div>
      </AppShell>
    );
  }

  // Join Window or Authorization Error State
  if (pageError) {
    return (
      <AppShell role={(currentUserRole as UserRole | null) || "entrepreneur"}>
        <div className="max-w-md mx-auto my-12 p-6 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-lg)] shadow-sm text-center">
          <div className="w-12 h-12 bg-[var(--color-accent-subtle)] text-[var(--color-accent)] rounded-full flex items-center justify-center mx-auto mb-4">
            <Clock className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold text-[var(--color-fg)] mb-2">Room Unavailable</h2>
          <p className="text-sm text-[var(--color-fg-muted)] mb-6">{pageError}</p>
          <div className="space-y-3">
            <Link
              href={currentUserRole === "mentor" ? "/mentor" : "/mentors/bookings"}
              className="w-full inline-flex items-center justify-center py-2.5 px-4 bg-[var(--color-primary)] text-white font-medium rounded-[var(--radius-md)] hover:opacity-95"
            >
              Return to Bookings
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell role={(currentUserRole as UserRole | null) || "entrepreneur"}>
      <div className="relative min-h-[calc(100vh-5rem)] flex flex-col bg-[var(--color-bg)]">
        {/* Top Header Bar */}
        <header className="sticky top-0 z-20 bg-[var(--color-surface)]/95 backdrop-blur border-b border-[var(--color-border)] px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              href={currentUserRole === "mentor" ? "/mentor" : "/mentors/bookings"}
              className="text-xs text-[var(--color-fg-muted)] hover:text-[var(--color-fg)] flex items-center gap-1 font-medium"
            >
              ← Back
            </Link>
            <div className="h-4 w-px bg-[var(--color-border)]" />
            <div>
              <h1 className="text-sm font-bold text-[var(--color-fg)] truncate max-w-[180px] sm:max-w-xs">
                {booking?.service_title || "Mentoring Session"}
              </h1>
              <p className="text-xs text-[var(--color-fg-muted)]">
                {currentUserRole === "mentor" ? `With ${booking?.entrepreneur_name}` : `Mentor: ${booking?.mentor_name}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Privacy Protection Badge */}
            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-[var(--color-surface-elevated)] border border-[var(--color-border)] rounded-full text-xs text-[var(--color-fg-muted)]">
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--color-success)]" />
              <span>Not recorded</span>
            </div>

            {/* Connection Quality Indicator */}
            <div className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-[var(--color-surface-elevated)] border border-[var(--color-border)]">
              <Signal
                className={`w-3.5 h-3.5 ${
                  connectionQuality === "excellent"
                    ? "text-[var(--color-success)]"
                    : connectionQuality === "good"
                    ? "text-emerald-500"
                    : "text-amber-500 animate-pulse"
                }`}
              />
              <span className="capitalize text-[var(--color-fg)] font-medium hidden sm:inline">
                {connectionQuality}
              </span>
            </div>

            {/* Verified Overlap Counter */}
            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-purple-50 text-purple-700 border border-purple-200 rounded-full text-xs font-semibold">
              <Clock className="w-3.5 h-3.5" />
              <span>{verifiedMinutes}m verified</span>
            </div>
          </div>
        </header>

        {/* Main Stage & Layout */}
        <div className="flex-1 flex overflow-hidden">
          {/* Video / Audio Calling Stage */}
          <main className="flex-1 flex flex-col p-4 sm:p-6 relative">
            {/* Privacy Notice Banner */}
            <div className="w-full max-w-xl mx-auto mb-4 bg-emerald-50 border border-emerald-200 rounded-[var(--radius-md)] p-2.5 flex items-center justify-between text-xs text-emerald-800">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  <strong>Strictly Private:</strong> This session is peer-to-peer and unrecorded.
                </span>
              </div>
              <span className="text-[11px] font-mono bg-white/60 px-1.5 py-0.5 rounded border border-emerald-200">
                Live: {formatTimer(elapsedSeconds)}
              </span>
            </div>

            {/* Fallback Mode Alert Banner (after failed connects or when video fails) */}
            {isFallbackMode && (
              <div className="w-full max-w-xl mx-auto mb-4 bg-amber-50 border border-amber-200 rounded-[var(--radius-md)] p-4 text-amber-900 shadow-sm">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <h3 className="text-sm font-bold text-amber-900">
                      Connection Fallback Mode
                    </h3>
                    <p className="text-xs text-amber-800 mt-1">
                      Direct browser media connection could not be established. Please use the mentor’s backup meeting link or direct WhatsApp contact below:
                    </p>

                    <div className="mt-3 flex flex-wrap gap-2">
                      {booking?.meeting_url ? (
                        <a
                          href={booking.meeting_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 text-white text-xs font-semibold rounded hover:bg-amber-700"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Open External Meeting Link</span>
                        </a>
                      ) : (
                        <span className="text-xs text-amber-700 italic">No external link provided yet</span>
                      )}

                      {booking?.phone_contact && (
                        <a
                          href={`tel:${booking.phone_contact}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-amber-300 text-amber-800 text-xs font-semibold rounded hover:bg-amber-100"
                        >
                          <PhoneCall className="w-3.5 h-3.5" />
                          <span>{booking.phone_contact}</span>
                        </a>
                      )}

                      <Link
                        href="/messages"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-amber-300 text-amber-800 text-xs font-semibold rounded hover:bg-amber-100"
                      >
                        Report a Problem
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Media Stage Canvas */}
            <div className="flex-1 flex items-center justify-center relative min-h-[360px] bg-[var(--color-surface-elevated)] border border-[var(--color-border)] rounded-[var(--radius-xl)] overflow-hidden shadow-inner p-6">
              {/* Audio-First Avatar Call Visualizer */}
              {!isCameraOn ? (
                <div className="flex flex-col items-center justify-center text-center">
                  <div className="relative">
                    <div className="w-28 h-28 sm:w-36 sm:h-36 rounded-full bg-[var(--color-accent-subtle)] border-4 border-[var(--color-accent)] flex items-center justify-center shadow-lg">
                      <span className="text-3xl sm:text-4xl font-extrabold text-[var(--color-accent)]">
                        {currentUserRole === "mentor"
                          ? booking?.entrepreneur_name?.charAt(0) || "E"
                          : booking?.mentor_name?.charAt(0) || "M"}
                      </span>
                    </div>
                    {/* Pulsing indicator while the other participant is speaking */}
                    {remoteSpeaking && (
                      <span className="absolute -top-1 -right-1 flex h-5 w-5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--color-success)] opacity-75" />
                        <span className="relative inline-flex rounded-full h-5 w-5 bg-[var(--color-success)]" />
                      </span>
                    )}
                  </div>

                  <h2 className="mt-4 text-lg sm:text-xl font-bold text-[var(--color-fg)]">
                    {currentUserRole === "mentor" ? booking?.entrepreneur_name : booking?.mentor_name}
                  </h2>
                  <p
                    data-testid="remote-status"
                    className="text-xs text-[var(--color-fg-muted)] mt-1 flex items-center gap-1.5"
                  >
                    <span
                      className={`w-2 h-2 rounded-full inline-block ${
                        !isDemoRoom && remoteState === "joined"
                          ? "bg-[var(--color-success)]"
                          : "bg-[var(--color-fg-subtle)]"
                      }`}
                    />
                    {isDemoRoom
                      ? "Demo room — live audio is not configured"
                      : remoteState === "joined"
                        ? remoteSpeaking
                          ? "Connected — speaking"
                          : "Connected"
                        : remoteState === "left"
                          ? "Left the room"
                          : `Waiting for ${
                              (currentUserRole === "mentor"
                                ? booking?.entrepreneur_name
                                : booking?.mentor_name) || "the other participant"
                            } to join…`}
                  </p>

                  {/* Delivery Milestone Banner */}
                  {isDelivered && (
                    <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-100 text-emerald-800 text-xs font-semibold rounded-full">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      Session Delivered (Over 50% attended)
                    </div>
                  )}
                </div>
              ) : (
                /* Video Enabled Viewport */
                <div className="w-full h-full relative flex items-center justify-center">
                  <div ref={remoteVideoRef} className="w-full h-full rounded-lg bg-black object-cover" />
                  {/* Local Video Inset PiP */}
                  <div
                    ref={localVideoRef}
                    className="absolute bottom-4 right-4 w-28 h-36 sm:w-36 sm:h-48 bg-neutral-900 border-2 border-white rounded-lg overflow-hidden shadow-lg"
                  />
                </div>
              )}
            </div>

            {/* Bottom Floating Control Bar */}
            <div className="mt-4 flex items-center justify-center gap-3 sm:gap-4 py-3 px-6 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-full shadow-lg max-w-md mx-auto w-full">
              {/* Mic Toggle */}
              <button
                onClick={toggleMic}
                title={isMicOn ? "Mute Microphone" : "Unmute Microphone"}
                aria-label={isMicOn ? "Mute microphone" : "Unmute microphone"}
                className={`p-3 rounded-full transition-all ${
                  isMicOn
                    ? "bg-[var(--color-surface-elevated)] hover:bg-[var(--color-border)] text-[var(--color-fg)]"
                    : "bg-red-500 text-white hover:bg-red-600"
                }`}
              >
                {isMicOn ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
              </button>

              {/* Camera Toggle */}
              <button
                onClick={toggleCamera}
                title={isCameraOn ? "Turn Camera Off" : "Turn Camera On"}
                aria-label={isCameraOn ? "Turn off camera" : "Turn on camera"}
                className={`p-3 rounded-full transition-all ${
                  isCameraOn
                    ? "bg-[var(--color-accent)] text-white hover:opacity-95"
                    : "bg-[var(--color-surface-elevated)] hover:bg-[var(--color-border)] text-[var(--color-fg)]"
                }`}
              >
                {isCameraOn ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
              </button>

              {/* In-Room Chat Drawer Toggle */}
              <button
                onClick={() => setIsChatOpen(!isChatOpen)}
                title="Open In-Room Chat"
                aria-label="Open session chat"
                className={`relative p-3 rounded-full transition-all ${
                  isChatOpen
                    ? "bg-[var(--color-primary)] text-white"
                    : "bg-[var(--color-surface-elevated)] hover:bg-[var(--color-border)] text-[var(--color-fg)]"
                }`}
              >
                <MessageSquare className="w-5 h-5" />
                {unreadChatCount > 0 && !isChatOpen && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                    {unreadChatCount}
                  </span>
                )}
              </button>

              {/* Fallback Meeting Link Toggle */}
              <button
                onClick={() => setIsFallbackMode(!isFallbackMode)}
                title="Meeting Link Fallback"
                aria-label="Meeting Link Fallback"
                className={`p-3 rounded-full transition-all ${
                  isFallbackMode
                    ? "bg-amber-500 text-white"
                    : "bg-[var(--color-surface-elevated)] hover:bg-[var(--color-border)] text-[var(--color-fg)]"
                }`}
              >
                <span className="sr-only">Meeting Link Fallback</span>
                <PhoneCall className="w-5 h-5" />
              </button>

              {/* End / Leave Session */}
              <button
                onClick={handleLeaveCall}
                title="Leave Call"
                aria-label="Leave call"
                className="p-3 rounded-full bg-red-600 hover:bg-red-700 text-white transition-all ml-2"
              >
                <PhoneOff className="w-5 h-5" />
              </button>
            </div>
          </main>

          {/* In-Room Chat Drawer / Sidebar (reusing Phase 2 conversation) */}
          {isChatOpen && (
            <aside className="w-full sm:w-80 md:w-96 bg-[var(--color-surface)] border-l border-[var(--color-border)] flex flex-col h-full absolute sm:relative inset-y-0 right-0 z-30 shadow-2xl sm:shadow-none">
              {/* Chat Header */}
              <div className="p-3 border-b border-[var(--color-border)] flex items-center justify-between bg-[var(--color-surface-elevated)]">
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[var(--color-primary)]" />
                  <span className="text-xs font-bold text-[var(--color-fg)]">In-Room Chat</span>
                  <span className="text-[10px] text-[var(--color-fg-muted)]">
                    ({messages.length} msgs)
                  </span>
                </div>
                <button
                  onClick={() => setIsChatOpen(false)}
                  aria-label="Close in-room chat"
                  className="p-1 text-[var(--color-fg-muted)] hover:text-[var(--color-fg)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Message List */}
              <div
                ref={chatScrollRef}
                className="flex-1 overflow-y-auto p-4 space-y-3 text-xs bg-[var(--color-bg)]"
              >
                {messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center text-[var(--color-fg-muted)] p-4">
                    <MessageSquare className="w-8 h-8 stroke-1 text-[var(--color-fg-subtle)] mb-2" />
                    <p className="font-medium">No messages yet</p>
                    <p className="text-[11px] mt-1">
                      Share notes, pricing numbers, or WhatsApp links during the call.
                    </p>
                  </div>
                ) : (
                  messages.map((m) => {
                    const isMe = m.sender_id === currentUserId;
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}
                      >
                        <div className="flex items-center gap-1.5 mb-1 px-1">
                          <span className="text-[10px] font-semibold text-[var(--color-fg-muted)]">
                            {isMe ? "You" : m.sender_name}
                          </span>
                          <span className="text-[9px] text-[var(--color-fg-subtle)]">
                            {new Date(m.created_at).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                        <div
                          className={`max-w-[85%] rounded-[var(--radius-lg)] p-2.5 text-xs ${
                            isMe
                              ? "bg-[var(--color-primary)] text-white rounded-tr-none"
                              : "bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-fg)] rounded-tl-none shadow-sm"
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words">{m.body}</p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Chat Input Box */}
              <form
                onSubmit={handleSendChatMessage}
                className="p-3 border-t border-[var(--color-border)] bg-[var(--color-surface)] flex gap-2"
              >
                <input
                  type="text"
                  value={newMessageText}
                  onChange={(e) => setNewMessageText(e.target.value)}
                  placeholder="Type a note or link..."
                  className="flex-1 px-3 py-2 text-xs bg-[var(--color-bg)] border border-[var(--color-border)] rounded-[var(--radius-md)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
                />
                <button
                  type="submit"
                  disabled={!newMessageText.trim() || isSendingMessage}
                  className="px-3 py-2 bg-[var(--color-primary)] text-white rounded-[var(--radius-md)] hover:opacity-95 disabled:opacity-50 text-xs font-semibold flex items-center justify-center"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </aside>
          )}
        </div>
      </div>
    </AppShell>
  );
}
