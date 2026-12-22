"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, Shield, Lock, Trash2, FileText, CheckCircle2 } from "lucide-react";

export default function TermsPage() {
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
          <h1 className="font-display text-4xl text-[var(--color-ink)]">Terms of Service</h1>
          <p className="text-sm text-[var(--color-ink)]/75 mt-1">
            Last updated: October 31, 2026 &bull; Plain statements explaining how Hunar works.
          </p>
        </div>

        <section className="space-y-4 rounded-[var(--radius-md)] border-2 border-[var(--color-ink)] bg-[var(--color-surface)] p-6 shadow-[4px_4px_0px_0px_var(--color-ink)]">
          <h2 className="font-display text-xl text-[var(--color-ink)] flex items-center gap-2">
            <Shield className="h-5 w-5 text-[var(--color-violet)]" />
            1. In-App Messaging & Communication Privacy
          </h2>
          <p className="text-sm leading-relaxed text-[var(--color-ink)]/85">
            Communication between mentors and entrepreneurs is protected and kept private within Hunar.
            Before an official booking is confirmed or paid, external contact links and telephone numbers
            are masked so that booking guarantees and payment protection remain valid.
          </p>
          <div className="rounded border-2 border-[var(--color-ink)]/20 bg-[var(--color-cream)] p-4 text-xs leading-relaxed space-y-2">
            <p className="font-semibold text-[var(--color-ink)]">Admin Access Policy:</p>
            <p>
              Hunar administrators may only review mentor-mentee chat logs when a participant files an
              official safety report or flags abusive behavior. Every single administrative review of a
              conversation is logged with an immutable reason in our audit ledger.
            </p>
          </div>
        </section>

        <section className="space-y-4 rounded-[var(--radius-md)] border-2 border-[var(--color-ink)] bg-[var(--color-surface)] p-6 shadow-[4px_4px_0px_0px_var(--color-ink)]">
          <h2 className="font-display text-xl text-[var(--color-ink)] flex items-center gap-2">
            <Lock className="h-5 w-5 text-[var(--color-magenta)]" />
            2. Video & Audio Mentorship Sessions
          </h2>
          <p className="text-sm leading-relaxed text-[var(--color-ink)]/85">
            Mentorship video and audio calls take place inside secure, encrypted rooms.
          </p>
          <ul className="space-y-2 text-sm text-[var(--color-ink)]/85">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-green-600 mt-0.5" />
              <span><strong>Never Recorded:</strong> Hunar does not record, record-store, or transcribe live video or audio sessions.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-green-600 mt-0.5" />
              <span><strong>Audio First:</strong> Camera participation is always optional. You may conduct 1:1 sessions via voice only.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-green-600 mt-0.5" />
              <span><strong>Delivered Sessions:</strong> Sessions are considered delivered when both mentor and mentee are present for at least 50% of the scheduled slot.</span>
            </li>
          </ul>
        </section>

        <section className="space-y-4 rounded-[var(--radius-md)] border-2 border-[var(--color-ink)] bg-[var(--color-surface)] p-6 shadow-[4px_4px_0px_0px_var(--color-ink)]">
          <h2 className="font-display text-xl text-[var(--color-ink)] flex items-center gap-2">
            <Trash2 className="h-5 w-5 text-[var(--color-marigold)]" />
            3. Account & Data Ownership
          </h2>
          <p className="text-sm leading-relaxed text-[var(--color-ink)]/85">
            Your home-business ideas, product details, and marketing plans belong entirely to you. You can
            request a copy of your stored data or request complete account deletion at any time from our{" "}
            <Link href="/privacy" className="font-bold underline text-[var(--color-violet)]">
              Privacy Page
            </Link>
            .
          </p>
        </section>
      </main>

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
