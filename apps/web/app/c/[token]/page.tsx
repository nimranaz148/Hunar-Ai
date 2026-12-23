"use client";

import React, { useState, use } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Star,
  Package,
  ShieldCheck,
  AlertTriangle,
  Send,
  Sparkles,
  ShoppingBag,
} from "lucide-react";
import {
  ShopService,
  apiErrorDetail,
  apiErrorStatus,
  type CustomerConfirmResponse,
} from "@/lib/api";

interface ConfirmPageProps {
  params: Promise<{ token: string }> | { token: string };
}

export default function CustomerConfirmPage({ params }: ConfirmPageProps) {
  const [token, setToken] = useState<string>("");
  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [feedbackText, setFeedbackText] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmedResult, setConfirmedResult] = useState<CustomerConfirmResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  React.useEffect(() => {
    Promise.resolve(params).then((p) => {
      if (p?.token) setToken(p.token);
    });
  }, [params]);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const resolved = await Promise.resolve(params);
      const activeToken = token || resolved.token;

      const res = await ShopService.confirmOrderByCustomerApiV1ShopConfirmTokenPost({
        token: activeToken,
        requestBody: {
          rating: rating > 0 ? rating : undefined,
          feedback_text: feedbackText.trim() || undefined,
        },
      });
      setConfirmedResult(res);
    } catch (err: unknown) {
      const status = apiErrorStatus(err);
      if (status === 410) {
        setErrorMessage("This confirmation link has expired after 14 days.");
      } else if (status === 404) {
        setErrorMessage("This confirmation link is invalid or has already been used.");
      } else {
        setErrorMessage(
          apiErrorDetail(err, "Failed to confirm receipt. Please check your connection.")
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (confirmedResult) {
    return (
      <div className="min-h-screen bg-[var(--color-canvas)] py-16 px-4 flex flex-col items-center justify-center">
        <div
          data-testid="customer-confirmed-success"
          className="max-w-md w-full bg-[var(--color-surface)] border-2 border-[var(--color-ink)] rounded-[var(--radius-lg)] p-8 shadow-[var(--shadow-md)] text-center space-y-5 animate-in fade-in duration-300"
        >
          <div className="w-16 h-16 rounded-full bg-emerald-500/15 text-emerald-600 mx-auto flex items-center justify-center">
            <CheckCircle2 className="w-10 h-10" />
          </div>

          <div className="space-y-2">
            <span className="text-2xs uppercase tracking-widest font-bold text-emerald-700 dark:text-emerald-400">
              Delivery Verified
            </span>
            <h1 className="font-display text-3xl text-[var(--color-fg)]">
              Shukriya! Confirmation Recorded
            </h1>
            <p className="text-sm text-[var(--color-fg-muted)] leading-relaxed">
              Your confirmation for <strong>{confirmedResult.business_name}</strong> has been logged.
              You have helped verify her execution milestones on Hunar!
            </p>
          </div>

          <div className="p-3.5 rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)] border border-[var(--color-border)] text-xs text-[var(--color-fg-muted)] flex items-center gap-2 justify-center">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Verified Customer Record &bull; Single-use link consumed</span>
          </div>

          <Link
            href="/"
            className="inline-flex items-center justify-center w-full py-2.5 px-4 rounded-[var(--radius-md)] bg-[var(--color-accent)] text-[var(--color-fg-inverse)] font-bold text-xs hover:bg-[var(--color-accent-hover)] transition-colors"
          >
            Explore Hunar Home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--color-canvas)] py-12 px-4 flex flex-col items-center justify-center">
      <div className="max-w-md w-full bg-[var(--color-surface)] border-2 border-[var(--color-ink)] rounded-[var(--radius-lg)] p-6 sm:p-8 shadow-[var(--shadow-md)] space-y-6">
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-full bg-[var(--color-accent-subtle)] text-[var(--color-accent)] mx-auto flex items-center justify-center mb-1">
            <ShoppingBag className="w-6 h-6" />
          </div>
          <span className="text-2xs uppercase tracking-widest font-bold text-[var(--color-accent)]">
            Hunar Customer Verification
          </span>
          <h1 className="font-display text-2xl sm:text-3xl text-[var(--color-fg)]">
            Confirm Your Order Receipt
          </h1>
          <p className="text-xs text-[var(--color-fg-muted)] leading-relaxed">
            Please confirm that your order was delivered safely. Your confirmation credits the
            entrepreneur&apos;s verified track record.
          </p>
        </div>

        {errorMessage && (
          <div
            data-testid="confirm-error-message"
            className="p-3.5 rounded-[var(--radius-md)] bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs flex items-center gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Confirmation Form */}
        <form onSubmit={handleConfirm} className="space-y-5">
          {/* Rating */}
          <div className="space-y-2 text-center">
            <label className="text-xs font-semibold text-[var(--color-fg)] block">
              How would you rate your product &amp; delivery?
            </label>
            <div className="flex items-center justify-center gap-1.5 pt-1">
              {[1, 2, 3, 4, 5].map((star) => {
                const isFilled = (hoverRating ?? rating) >= star;
                return (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(null)}
                    className="p-1 focus:outline-none focus:scale-110 transition-transform"
                    aria-label={`Rate ${star} star${star > 1 ? "s" : ""}`}
                  >
                    <Star
                      className={`w-7 h-7 ${
                        isFilled
                          ? "text-amber-500 fill-amber-500"
                          : "text-[var(--color-border)] stroke-1"
                      }`}
                    />
                  </button>
                );
              })}
            </div>
            <span className="text-3xs text-[var(--color-fg-subtle)] block">
              {rating === 5 && "Excellent product & service"}
              {rating === 4 && "Great experience"}
              {rating === 3 && "Average"}
              {rating === 2 && "Could be better"}
              {rating === 1 && "Disappointed"}
            </span>
          </div>

          {/* Feedback note */}
          <div className="space-y-1.5">
            <label htmlFor="feedback-text" className="text-xs font-semibold text-[var(--color-fg)]">
              Words of appreciation or notes (Optional)
            </label>
            <textarea
              id="feedback-text"
              rows={3}
              value={feedbackText}
              onChange={(e) => setFeedbackText(e.target.value)}
              placeholder="e.g. Delicious fresh brownies, packaged beautifully! Will order again."
              className="w-full p-3 text-xs bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-md)] focus:outline-none focus:border-[var(--color-accent)] text-[var(--color-fg)]"
            />
          </div>

          {/* Big Confirm Button */}
          <button
            type="submit"
            disabled={isSubmitting}
            data-testid="confirm-receipt-btn"
            className="w-full py-3 px-5 rounded-[var(--radius-md)] bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-[var(--shadow-sm)] flex items-center justify-center gap-2 transition-all disabled:opacity-50"
          >
            <CheckCircle2 className="w-5 h-5" />
            <span>{isSubmitting ? "Confirming..." : "I Received It &bull; Confirm Receipt"}</span>
          </button>
        </form>

        <div className="pt-2 border-t border-[var(--color-border)] text-center text-3xs text-[var(--color-fg-subtle)] flex items-center justify-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
          <span>No account required &bull; Single-use token expires in 14 days</span>
        </div>
      </div>
    </div>
  );
}
