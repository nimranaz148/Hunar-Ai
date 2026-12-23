"use client";

import React, { useState } from "react";
import { Star, X, CheckCircle, MessageSquare, ThumbsUp } from "lucide-react";
import { FeedbackService, FeedbackCreateRequest, type FeedbackResponse } from "@/lib/api";

export interface OneTapFeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
  context?: "session" | "day_7" | "general";
  bookingId?: string;
  title?: string;
  description?: string;
  onSubmitted?: (feedback: FeedbackResponse) => void;
}

const QUICK_TAGS: Record<string, string[]> = {
  session: [
    "Clear action items",
    "Helpful mentor",
    "Solved my problem",
    "Technical issue / audio",
    "Need follow-up",
  ],
  day_7: [
    "Easy to navigate",
    "Launch plan on track",
    "AI advice helpful",
    "Need more time",
    "Want more video guides",
  ],
  general: [
    "Great experience",
    "Urdu was easy to understand",
    "Slow loading",
    "Feature suggestion",
  ],
};

const RATING_LABELS: Record<number, string> = {
  1: "Needs improvement",
  2: "Fair",
  3: "Good",
  4: "Very helpful",
  5: "Excellent!",
};

export function OneTapFeedbackModal({
  isOpen,
  onClose,
  context = "session",
  bookingId,
  title,
  description,
  onSubmitted,
}: OneTapFeedbackModalProps) {
  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [comment, setComment] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isSuccess, setIsSuccess] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleTagToggle = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const combinedNotes = [
        selectedTags.length > 0 ? `Tags: ${selectedTags.join(", ")}` : "",
        comment.trim(),
      ]
        .filter(Boolean)
        .join(" | ");

      const apiContext =
        context === "day_7"
          ? FeedbackCreateRequest.context.DAY_7
          : context === "general"
          ? FeedbackCreateRequest.context.GENERAL
          : FeedbackCreateRequest.context.SESSION;

      const result = await FeedbackService.submitFeedbackApiV1FeedbackPost({
        requestBody: {
          context: apiContext,
          booking_id: bookingId || null,
          rating,
          text: combinedNotes || undefined,
        },
      });

      setIsSuccess(true);
      if (onSubmitted) {
        onSubmitted(result);
      }

      setTimeout(() => {
        setIsSuccess(false);
        onClose();
      }, 1400);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to record feedback. Please try again.";
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const defaultTitle =
    context === "session"
      ? "How was your mentoring session?"
      : context === "day_7"
      ? "How is your launch week going?"
      : "Give Us Feedback";

  const defaultDesc =
    context === "session"
      ? "Your 1-tap rating helps improve mentor sessions across Pakistan."
      : context === "day_7"
      ? "Tell us how the first 7 days went and what we can do better."
      : "Your suggestions help shape the Hunar community.";

  const activeTags = QUICK_TAGS[context] || QUICK_TAGS.general;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in"
    >
      <div className="relative w-full max-w-md rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-[var(--shadow-xl)] space-y-5">
        {/* Close Button */}
        <button
          onClick={onClose}
          aria-label="Close feedback modal"
          className="absolute top-4 right-4 p-1.5 rounded-full text-[var(--color-fg-subtle)] hover:text-[var(--color-fg)] hover:bg-[var(--color-surface-hover)] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {isSuccess ? (
          <div className="py-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 flex items-center justify-center mx-auto">
              <CheckCircle className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-[var(--color-fg)]">
              Shukriya! Feedback Submitted
            </h3>
            <p className="text-xs text-[var(--color-fg-muted)]">
              Your feedback helps make Hunar better for all home businesses.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <div className="flex items-center gap-2 text-[var(--color-accent)] font-semibold text-xs mb-1">
                <ThumbsUp className="w-3.5 h-3.5" />
                <span>1-Tap Feedback</span>
              </div>
              <h2
                id="feedback-modal-title"
                className="text-base font-bold text-[var(--color-fg)]"
              >
                {title || defaultTitle}
              </h2>
              <p className="text-xs text-[var(--color-fg-muted)] mt-1">
                {description || defaultDesc}
              </p>
            </div>

            {/* Interactive Stars */}
            <div className="space-y-1.5 text-center py-2 bg-[var(--color-surface-subtle)] rounded-[var(--radius-md)] border border-[var(--color-border)]">
              <div
                className="flex items-center justify-center gap-2"
                role="radiogroup"
                aria-label="Star Rating"
              >
                {[1, 2, 3, 4, 5].map((star) => {
                  const isFilled =
                    hoverRating !== null ? star <= hoverRating : star <= rating;
                  return (
                    <button
                      key={star}
                      type="button"
                      role="radio"
                      aria-checked={rating === star}
                      aria-label={`${star} star${star > 1 ? "s" : ""}`}
                      onClick={() => setRating(star)}
                      onMouseEnter={() => setHoverRating(star)}
                      onMouseLeave={() => setHoverRating(null)}
                      className="p-1 focus:outline-none focus:scale-110 transition-transform"
                    >
                      <Star
                        className={`w-7 h-7 transition-colors ${
                          isFilled
                            ? "text-amber-500 fill-amber-500"
                            : "text-[var(--color-border)]"
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
              <div className="text-xs font-semibold text-[var(--color-fg-muted)] h-4">
                {RATING_LABELS[hoverRating ?? rating]}
              </div>
            </div>

            {/* Quick Chips */}
            <div className="space-y-1.5">
              <label className="text-2xs font-semibold uppercase tracking-wider text-[var(--color-fg-subtle)]">
                What went well or what happened?
              </label>
              <div className="flex flex-wrap gap-1.5">
                {activeTags.map((tag) => {
                  const isSelected = selectedTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => handleTagToggle(tag)}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
                        isSelected
                          ? "bg-[var(--color-accent)] text-[var(--color-fg-inverse)] shadow-xs"
                          : "bg-[var(--color-surface-subtle)] text-[var(--color-fg-muted)] hover:bg-[var(--color-surface-hover)] border border-[var(--color-border)]"
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Comment Input */}
            <div className="space-y-1">
              <label
                htmlFor="feedback-comment"
                className="text-xs font-medium text-[var(--color-fg-subtle)]"
              >
                Any additional comments? (Optional)
              </label>
              <textarea
                id="feedback-comment"
                rows={2}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Koi tajveez ya batana chahti hain..."
                className="w-full px-3 py-2 text-xs rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-fg)] placeholder:text-[var(--color-fg-subtle)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
              />
            </div>

            {errorMessage && (
              <p className="text-xs text-[var(--color-error)] font-medium">
                {errorMessage}
              </p>
            )}

            {/* Actions */}
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium rounded-[var(--radius-md)] text-[var(--color-fg-muted)] hover:bg-[var(--color-surface-subtle)] transition-colors"
              >
                Skip
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 text-xs font-semibold rounded-[var(--radius-md)] bg-[var(--color-accent)] text-[var(--color-fg-inverse)] hover:bg-[var(--color-accent-hover)] transition-colors disabled:opacity-50 flex items-center gap-1.5"
              >
                {isSubmitting ? (
                  <span>Submitting...</span>
                ) : (
                  <>
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Submit Feedback</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
