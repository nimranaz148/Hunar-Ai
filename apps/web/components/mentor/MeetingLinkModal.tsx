"use client";

import React, { useState } from "react";
import {
  X,
  Video,
  PhoneCall,
  AlertCircle,
  Loader2,
  ExternalLink,
  ShieldCheck,
} from "lucide-react";
import { BookingsService, type BookingDetailResponse, ApiError } from "@/lib/api";

export interface MeetingLinkModalProps {
  isOpen: boolean;
  onClose: () => void;
  booking: {
    id: string;
    entrepreneur_name: string;
    service_title: string;
    meeting_url?: string | null;
    phone_contact?: string | null;
  } | null;
  onSuccess: (updatedBooking: BookingDetailResponse) => void;
}

export function MeetingLinkModal({
  isOpen,
  onClose,
  booking,
  onSuccess,
}: MeetingLinkModalProps): React.ReactElement | null {
  const [meetingUrl, setMeetingUrl] = useState<string>(booking?.meeting_url || "");
  const [phoneContact, setPhoneContact] = useState<string>(booking?.phone_contact || "");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Sync state if booking changes
  const currentBookingId = booking?.id;
  const [prevBookingId, setPrevBookingId] = useState<string | undefined>(currentBookingId);
  if (currentBookingId !== prevBookingId) {
    setPrevBookingId(currentBookingId);
    setMeetingUrl(booking?.meeting_url || "");
    setPhoneContact(booking?.phone_contact || "");
    setErrorMessage(null);
  }

  if (!isOpen || !booking) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!meetingUrl.trim() && !phoneContact.trim()) {
      setErrorMessage("Please provide either a video meeting link or a backup phone contact.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const updated =
        await BookingsService.updateBookingMeetingLinkApiV1BookingsBookingIdMeetingLinkPatch({
          bookingId: booking.id,
          requestBody: {
            meeting_url: meetingUrl.trim() || undefined,
            phone_contact: phoneContact.trim() || undefined,
          },
        });

      onSuccess(updated);
      onClose();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setErrorMessage(
          typeof err.body?.detail === "string"
            ? err.body.detail
            : "Failed to update session meeting information."
        );
      } else if (err instanceof Error) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage("An unexpected error occurred while saving meeting details.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-labelledby="meeting-link-modal-title"
    >
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-lg)] p-6 max-w-lg w-full shadow-2xl space-y-5 animate-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-accent)] uppercase tracking-wider">
              <Video className="w-4 h-4 text-emerald-600" />
              <span>Session Connectivity</span>
            </div>
            <h3
              id="meeting-link-modal-title"
              className="text-lg font-bold text-[var(--color-fg)] mt-1"
            >
              Session Meeting Link &amp; Fallback
            </h3>
            <p className="text-xs text-[var(--color-fg-muted)] mt-0.5">
              For mentee <strong>{booking.entrepreneur_name}</strong> • {booking.service_title}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-[var(--radius-sm)] text-[var(--color-fg-subtle)] hover:text-[var(--color-fg)] hover:bg-[var(--color-surface-hover)] transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[var(--color-fg)] block">
              Google Meet or Zoom Link
            </label>
            <input
              type="url"
              value={meetingUrl}
              onChange={(e) => setMeetingUrl(e.target.value)}
              placeholder="https://meet.google.com/abc-defg-hij or Zoom URL"
              className="w-full text-xs p-2.5 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-fg)] focus:outline-hidden focus:border-[var(--color-accent)] font-mono"
            />
            <span className="text-[10px] text-[var(--color-fg-subtle)] block">
              The mentee will see a &ldquo;Join Video Session&rdquo; button pointing to this URL.
            </span>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[var(--color-fg)] block">
              Backup Phone / WhatsApp Number
            </label>
            <input
              type="tel"
              value={phoneContact}
              onChange={(e) => setPhoneContact(e.target.value)}
              placeholder="+92 300 1234567"
              className="w-full text-xs p-2.5 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-fg)] focus:outline-hidden focus:border-[var(--color-accent)] font-mono"
            />
            <span className="text-[10px] text-[var(--color-fg-subtle)] block">
              Direct contact if either participant encounters video connection or internet drops.
            </span>
          </div>

          {errorMessage && (
            <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-600 text-xs rounded-[var(--radius-md)] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[var(--color-border)]">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium border border-[var(--color-border)] rounded-[var(--radius-md)] text-[var(--color-fg)] hover:bg-[var(--color-surface-hover)] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-semibold rounded-[var(--radius-md)] bg-[var(--color-accent)] text-[var(--color-fg-inverse)] hover:bg-[var(--color-accent-hover)] transition-colors flex items-center gap-1.5 shadow-[var(--shadow-sm)] disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Video className="w-3.5 h-3.5" />
                  <span>Save Meeting Information</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
