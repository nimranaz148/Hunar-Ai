"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import {
  AuthService,
  AdminMessagesService,
  BroadcastRequest,
  type BroadcastResponse,
} from "@/lib/api";
import {
  Radio,
  Send,
  CheckCircle2,
  Info,
  X,
} from "lucide-react";

export default function AdminBroadcastPage() {
  const [userName, setUserName] = useState<string>("Super Admin");

  const [audience, setAudience] = useState<"everyone" | "role:entrepreneur" | "role:mentor" | "cohort">("everyone");
  const [cohortId, setCohortId] = useState<string>("");
  const [title, setTitle] = useState<string>("");
  const [body, setBody] = useState<string>("");

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [lastResult, setLastResult] = useState<BroadcastResponse | null>(null);
  const [lastAudience, setLastAudience] = useState<string>("");
  const [toast, setToast] = useState<{ text: string; type: "success" | "error" } | null>(null);

  useEffect(() => {
    AuthService.getMeApiV1AuthMeGet()
      .then((u: { name?: string }) => {
        if (u) setUserName(u.name || "Super Admin");
      })
      .catch(() => undefined);
  }, []);

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim() || submitting) return;

    let reqAudience = BroadcastRequest.audience.EVERYONE;
    let reqRole: "entrepreneur" | "mentor" | undefined = undefined;
    let reqProgramId: string | undefined = undefined;

    if (audience === "role:entrepreneur") {
      reqAudience = BroadcastRequest.audience.ROLE;
      reqRole = "entrepreneur";
    } else if (audience === "role:mentor") {
      reqAudience = BroadcastRequest.audience.ROLE;
      reqRole = "mentor";
    } else if (audience === "cohort") {
      reqAudience = BroadcastRequest.audience.COHORT;
      reqProgramId = cohortId.trim() || undefined;
    }

    setSubmitting(true);
    setToast(null);

    try {
      const res = await AdminMessagesService.adminBroadcastApiV1AdminChatBroadcastPost({
        requestBody: {
          audience: reqAudience,
          role: reqRole,
          program_id: reqProgramId,
          title: title.trim(),
          body: body.trim(),
        },
      });

      setLastResult(res);
      setLastAudience(audience);
      setTitle("");
      setBody("");
      setToast({
        text: `Broadcast sent successfully to ${res.recipients} users!`,
        type: "success",
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to send broadcast";
      setToast({ text: msg, type: "error" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell role="super_admin" userName={userName} pageTitle="System Broadcast">
      <div className="mx-auto max-w-4xl space-y-6">
        {toast && (
          <div
            className={`flex items-center justify-between rounded-[var(--radius-sm)] border-2 border-[var(--color-ink)] px-4 py-2.5 text-sm font-medium ${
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

        <div className="rounded-[var(--radius-md)] border-2 border-[var(--color-ink)] bg-[var(--color-surface)] p-6 shadow-[4px_4px_0px_0px_var(--color-ink)]">
          <div className="flex items-center gap-3 border-b-2 border-[var(--color-ink)] pb-4">
            <div className="grid h-10 w-10 place-items-center rounded-full bg-[var(--color-magenta)] text-white">
              <Radio className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-xl text-[var(--color-ink)]">Platform Announcement</h2>
              <p className="text-xs text-[var(--color-ink)]/75 mt-0.5">
                Send an official one-way announcement to everyone, a specific role, or a cohort.
                Recipients receive an in-app message and a notification alert.
              </p>
            </div>
          </div>

          <form onSubmit={handleSendBroadcast} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink)] mb-1">
                Target Audience:
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: "everyone", label: "Everyone" },
                  { id: "role:entrepreneur", label: "Entrepreneurs Only" },
                  { id: "role:mentor", label: "Mentors Only" },
                  { id: "cohort", label: "Specific Cohort" },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setAudience(item.id as typeof audience)}
                    className={`font-label rounded border-2 border-[var(--color-ink)] p-2 text-xs font-bold text-center cursor-pointer ${
                      audience === item.id
                        ? "bg-[var(--color-violet)] text-white"
                        : "bg-[var(--color-cream)] text-[var(--color-ink)] hover:bg-[var(--color-marigold)]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {audience === "cohort" && (
              <div>
                <label className="block text-xs font-semibold text-[var(--color-ink)] mb-1">
                  Cohort / Program ID (UUID):
                </label>
                <input
                  type="text"
                  value={cohortId}
                  onChange={(e) => setCohortId(e.target.value)}
                  placeholder="e.g. 11111111-1111-1111-1111-111111111111"
                  required
                  className="w-full rounded border-2 border-[var(--color-ink)] bg-[var(--color-surface)] p-2 text-sm"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink)] mb-1">
                Announcement Subject / Headline:
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Hunar Cohort Workshop Schedule Announced"
                maxLength={200}
                required
                className="w-full rounded border-2 border-[var(--color-ink)] bg-[var(--color-surface)] p-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--color-ink)] mb-1">
                Announcement Body:
              </label>
              <textarea
                rows={5}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Write the full announcement text here..."
                maxLength={2000}
                required
                className="w-full rounded border-2 border-[var(--color-ink)] bg-[var(--color-surface)] p-2 text-sm"
              />
              <div className="mt-1 flex justify-end text-[11px] text-[var(--color-ink)]/50">
                <span>{body.length}/2000 characters</span>
              </div>
            </div>

            <div className="rounded border border-[var(--color-ink)]/20 bg-[var(--color-cream)] p-3 text-xs text-[var(--color-ink)] flex items-start gap-2">
              <Info className="h-4 w-4 shrink-0 text-[var(--color-violet)] mt-0.5" />
              <span>
                Announcements are one-way system chats (read-only for users). Each announcement creates
                an audit log record and triggers notification alerts.
              </span>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={submitting || !title.trim() || !body.trim()}
                className="font-label inline-flex items-center gap-2 rounded border-2 border-[var(--color-ink)] bg-[var(--color-magenta)] px-5 py-2.5 text-sm font-bold text-white transition-transform active:translate-y-0.5 disabled:opacity-50 hover:bg-black cursor-pointer shadow-[2px_2px_0px_0px_var(--color-ink)]"
              >
                <Send className="h-4 w-4" />
                <span>{submitting ? "Broadcasting..." : "Send Broadcast Now"}</span>
              </button>
            </div>
          </form>
        </div>

        {/* Success Confirmation Card */}
        {lastResult && (
          <div className="rounded-[var(--radius-md)] border-2 border-[var(--color-ink)] bg-[var(--color-cream)] p-5 shadow-[4px_4px_0px_0px_var(--color-ink)]">
            <h3 className="font-display text-base text-[var(--color-ink)] flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-green-600" />
              Last Broadcast Summary
            </h3>
            <div className="mt-2 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded border border-[var(--color-ink)]/20 bg-[var(--color-surface)] p-2.5">
                <span className="text-[var(--color-ink)]/60 block">Recipients Reached:</span>
                <span className="font-display text-lg text-[var(--color-violet)]">
                  {lastResult.recipients} users
                </span>
              </div>
              <div className="rounded border border-[var(--color-ink)]/20 bg-[var(--color-surface)] p-2.5">
                <span className="text-[var(--color-ink)]/60 block">Target Audience:</span>
                <span className="font-semibold uppercase text-[var(--color-ink)]">
                  {lastAudience}
                </span>
              </div>
              <div className="rounded border border-[var(--color-ink)]/20 bg-[var(--color-surface)] p-2.5">
                <span className="text-[var(--color-ink)]/60 block">Status:</span>
                <span className="font-semibold text-green-700">Delivered</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
