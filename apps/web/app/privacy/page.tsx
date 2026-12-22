"use client";

import React, { useState } from "react";
import Link from "next/link";
import { MessagesService, DataRequest } from "@/lib/api";
import {
  ArrowLeft,
  Shield,
  Download,
  Trash2,
  CheckCircle2,
} from "lucide-react";

export default function PrivacyPage() {
  const [dataNotes, setDataNotes] = useState<string>("");
  const [dataSubmitting, setDataSubmitting] = useState<boolean>(false);
  const [dataSuccess, setDataSuccess] = useState<boolean>(false);

  const [deleteConfirm, setDeleteConfirm] = useState<string>("");
  const [deleteReason, setDeleteReason] = useState<string>("");
  const [deleteSubmitting, setDeleteSubmitting] = useState<boolean>(false);
  const [deleteSuccess, setDeleteSuccess] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleDataRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setDataSubmitting(true);
    setErrorMsg(null);
    try {
      await MessagesService.dataRequestApiV1AccountDataRequestPost({
        requestBody: {
          kind: DataRequest.kind.EXPORT,
          note: dataNotes.trim() || undefined,
        },
      });
      setDataSuccess(true);
      setDataNotes("");
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to submit data export request");
    } finally {
      setDataSubmitting(false);
    }
  };

  const handleDeleteRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deleteConfirm.trim().toUpperCase() !== "DELETE") {
      setErrorMsg('Please type "DELETE" exactly to confirm your request.');
      return;
    }

    setDeleteSubmitting(true);
    setErrorMsg(null);
    try {
      await MessagesService.dataRequestApiV1AccountDataRequestPost({
        requestBody: {
          kind: DataRequest.kind.DELETE,
          note: deleteReason.trim() ? `Reason: ${deleteReason.trim()}` : undefined,
        },
      });
      setDeleteSuccess(true);
      setDeleteReason("");
      setDeleteConfirm("");
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to submit account deletion request");
    } finally {
      setDeleteSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--color-canvas)] text-[var(--color-fg)]">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b-2 border-[var(--color-ink)] bg-[var(--color-cream)] px-6 py-4">
        <div className="mx-auto flex max-w-4xl items-center justify-between">
          <Link
            href="/"
            className="font-display text-2xl tracking-wide text-[var(--color-ink)] hover:opacity-80"
          >
            HUNAR<span className="text-[var(--color-magenta)]">.</span>
          </Link>
          <Link
            href="/login"
            className="font-label rounded border-2 border-[var(--color-ink)] bg-[var(--color-violet)] px-4 py-1.5 text-xs font-bold text-white hover:bg-[var(--color-plum)]"
          >
            Sign In
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-4xl px-6 py-10 space-y-8">
        <div className="border-b-2 border-[var(--color-ink)] pb-4">
          <Link
            href="/"
            className="font-label inline-flex items-center gap-1.5 text-xs text-[var(--color-plum)] hover:underline mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Home
          </Link>
          <h1 className="font-display text-4xl text-[var(--color-ink)]">Privacy Policy</h1>
          <p className="text-sm text-[var(--color-ink)]/75 mt-1">
            Last updated: October 31, 2026 &bull; How your personal and business data is handled.
          </p>
        </div>

        {errorMsg && (
          <div className="rounded-[var(--radius-sm)] border-2 border-[var(--color-ink)] bg-[var(--color-magenta)] p-3 text-sm text-white">
            {errorMsg}
          </div>
        )}

        <section className="space-y-3 rounded-[var(--radius-md)] border-2 border-[var(--color-ink)] bg-[var(--color-surface)] p-6 shadow-[4px_4px_0px_0px_var(--color-ink)]">
          <h2 className="font-display text-xl text-[var(--color-ink)] flex items-center gap-2">
            <Shield className="h-5 w-5 text-[var(--color-violet)]" />
            Plain Statements on Privacy
          </h2>
          <ul className="space-y-2.5 text-sm leading-relaxed text-[var(--color-ink)]/85">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-green-600 mt-0.5" />
              <span><strong>No Secret Recording:</strong> Live video and audio calls are peer-to-peer and never recorded.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-green-600 mt-0.5" />
              <span><strong>Audited Messages:</strong> Conversations are private. Admins can only view messages if a safety report is submitted, and every access is permanently logged.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-green-600 mt-0.5" />
              <span><strong>No Identification Storage:</strong> Government ID (CNIC) checks for mentors are reviewed manually and never saved on disk or server storage.</span>
            </li>
          </ul>
        </section>

        {/* Export Data Form */}
        <section className="rounded-[var(--radius-md)] border-2 border-[var(--color-ink)] bg-[var(--color-surface)] p-6 shadow-[4px_4px_0px_0px_var(--color-ink)]">
          <div className="flex items-center gap-2">
            <Download className="h-5 w-5 text-[var(--color-violet)]" />
            <h2 className="font-display text-xl text-[var(--color-ink)]">Export My Data</h2>
          </div>
          <p className="mt-1 text-xs text-[var(--color-ink)]/75">
            Submit a request to receive an archive of your profile, products, marketing calendars, and metrics snapshots.
          </p>

          {dataSuccess ? (
            <div className="mt-4 rounded border-2 border-green-600 bg-green-50 p-4 text-xs text-green-900 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-green-600 shrink-0" />
              <span>Your data export request has been recorded. Our team will prepare your data archive within 48 hours.</span>
            </div>
          ) : (
            <form onSubmit={handleDataRequest} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--color-ink)] mb-1">
                  Additional Notes (Optional):
                </label>
                <textarea
                  rows={2}
                  value={dataNotes}
                  onChange={(e) => setDataNotes(e.target.value)}
                  placeholder="Specify particular date ranges or details if desired..."
                  className="w-full rounded border-2 border-[var(--color-ink)] p-2 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={dataSubmitting}
                className="font-label rounded border-2 border-[var(--color-ink)] bg-[var(--color-violet)] px-4 py-2 text-xs font-bold text-white disabled:opacity-50 hover:bg-[var(--color-plum)] cursor-pointer"
              >
                {dataSubmitting ? "Submitting Request..." : "Request Data Export"}
              </button>
            </form>
          )}
        </section>

        {/* Delete Account Form */}
        <section className="rounded-[var(--radius-md)] border-2 border-red-600 bg-red-50/50 p-6 shadow-[4px_4px_0px_0px_var(--color-ink)]">
          <div className="flex items-center gap-2">
            <Trash2 className="h-5 w-5 text-red-600" />
            <h2 className="font-display text-xl text-red-950">Delete My Account</h2>
          </div>
          <p className="mt-1 text-xs text-red-900/80">
            Requesting account deletion will queue your account, business profile, and generated plans for permanent purge.
            This action cannot be undone.
          </p>

          {deleteSuccess ? (
            <div className="mt-4 rounded border-2 border-red-600 bg-red-100 p-4 text-xs text-red-900 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-red-600 shrink-0" />
              <span>Your account deletion request has been submitted to system administration.</span>
            </div>
          ) : (
            <form onSubmit={handleDeleteRequest} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-red-950 mb-1">
                  Reason for leaving (Optional):
                </label>
                <textarea
                  rows={2}
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  placeholder="Tell us why you are deleting your account..."
                  className="w-full rounded border-2 border-[var(--color-ink)] bg-white p-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-red-950 mb-1">
                  Type <strong>DELETE</strong> to confirm:
                </label>
                <input
                  type="text"
                  value={deleteConfirm}
                  onChange={(e) => setDeleteConfirm(e.target.value)}
                  placeholder="DELETE"
                  required
                  className="w-full max-w-xs rounded border-2 border-[var(--color-ink)] bg-white p-2 text-xs uppercase"
                />
              </div>

              <button
                type="submit"
                disabled={deleteSubmitting || deleteConfirm.trim().toUpperCase() !== "DELETE"}
                className="font-label rounded border-2 border-[var(--color-ink)] bg-red-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-50 hover:bg-black cursor-pointer"
              >
                {deleteSubmitting ? "Queueing Deletion..." : "Permanently Delete Account"}
              </button>
            </form>
          )}
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t-2 border-[var(--color-ink)] bg-[var(--color-cream)] py-6 text-center text-xs text-[var(--color-ink)]/75">
        <div className="flex justify-center gap-4 mb-2">
          <Link href="/terms" className="underline font-semibold">Terms of Service</Link>
          <Link href="/privacy" className="underline font-semibold">Privacy Policy</Link>
        </div>
        <p>&copy; {new Date().getFullYear()} Hunar. Built for Pakistani home-business women.</p>
      </footer>
    </div>
  );
}
