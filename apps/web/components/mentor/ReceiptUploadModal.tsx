"use client";

import React, { useEffect, useState } from "react";
import {
  X,
  CreditCard,
  ShieldCheck,
  AlertCircle,
  Loader2,
  UploadCloud,
} from "lucide-react";
import {
  BookingsService,
  type BookingDetailResponse,
  type PaymentAccountsResponse,
  ApiError,
} from "@/lib/api";

type Channel = { value: string; label: string };

/** Payment channels the Super Admin has actually set up (System Settings). */
function channelsFor(accounts: PaymentAccountsResponse): Channel[] {
  const channels: Channel[] = [];
  if (accounts.jazzcash_number) {
    channels.push({
      value: "jazzcash",
      label: `JazzCash (${accounts.jazzcash_number})`,
    });
  }
  if (accounts.easypaisa_number) {
    channels.push({
      value: "easypaisa",
      label: `Easypaisa (${accounts.easypaisa_number})`,
    });
  }
  if (accounts.bank_name && accounts.bank_iban) {
    channels.push({
      value: "bank_transfer",
      label: `${accounts.bank_name} transfer`,
    });
  }
  return channels;
}

export interface ReceiptUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  booking: {
    id: string;
    mentor_name: string;
    service_title: string;
    amount_pkr: number;
  } | null;
  onSuccess: (updatedBooking: BookingDetailResponse) => void;
}

export function ReceiptUploadModal({
  isOpen,
  onClose,
  booking,
  onSuccess,
}: ReceiptUploadModalProps): React.ReactElement | null {
  const [provider, setProvider] = useState<string>("");
  const [accounts, setAccounts] = useState<PaymentAccountsResponse | null>(
    null,
  );
  const [accountsFailed, setAccountsFailed] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let ignore = false;
    BookingsService.readPaymentAccountsApiV1BookingsPaymentAccountsGet()
      .then((data) => {
        if (ignore) return;
        setAccounts(data);
        setAccountsFailed(false);
      })
      .catch(() => {
        if (!ignore) setAccountsFailed(true);
      });
    return () => {
      ignore = true;
    };
  }, [isOpen]);

  const channels = accounts?.configured ? channelsFor(accounts) : [];
  const selectedProvider = channels.some((c) => c.value === provider)
    ? provider
    : (channels[0]?.value ?? "");
  const [referenceNo, setReferenceNo] = useState<string>("");
  const [receiptUrl, setReceiptUrl] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Reset when booking changes
  const currentBookingId = booking?.id;
  const [prevBookingId, setPrevBookingId] = useState<string | undefined>(
    currentBookingId,
  );
  if (currentBookingId !== prevBookingId) {
    setPrevBookingId(currentBookingId);
    setProvider("");
    setReferenceNo("");
    setReceiptUrl("");
    setErrorMessage(null);
  }

  if (!isOpen || !booking) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiptUrl.trim()) {
      setErrorMessage(
        "Please enter the URL or image link to your payment receipt screenshot.",
      );
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const note = `${selectedProvider.toUpperCase()} Ref: ${referenceNo.trim() || "N/A"}`;
      const updated =
        await BookingsService.uploadPaymentReceiptApiV1BookingsBookingIdReceiptPost(
          {
            bookingId: booking.id,
            requestBody: {
              receipt_url: receiptUrl.trim(),
              note,
            },
          },
        );

      onSuccess(updated);
      onClose();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setErrorMessage(
          typeof err.body?.detail === "string"
            ? err.body.detail
            : "Failed to submit receipt proof.",
        );
      } else if (err instanceof Error) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage(
          "An unexpected error occurred while submitting receipt.",
        );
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
      aria-labelledby="receipt-modal-title"
    >
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-lg)] p-6 max-w-lg w-full shadow-2xl space-y-5 animate-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
        {/* Modal Header */}
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-accent)] uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Manual Payment Mode</span>
            </div>
            <h3
              id="receipt-modal-title"
              className="text-lg font-bold text-[var(--color-fg)] mt-1"
            >
              Upload Payment Proof
            </h3>
            <p className="text-xs text-[var(--color-fg-muted)] mt-0.5">
              Booking for <strong>{booking.service_title}</strong> with{" "}
              {booking.mentor_name} ( Rs {booking.amount_pkr.toLocaleString()})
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

        {/* Hunar payment accounts, as set by the Super Admin */}
        {accountsFailed && (
          <div className="p-3 rounded-[var(--radius-md)] bg-[var(--color-danger-subtle)] text-[var(--color-danger)] text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            Could not load Hunar&apos;s payment details. Please close this and
            try again.
          </div>
        )}
        {!accountsFailed && accounts === null && (
          <div className="flex items-center gap-2 text-xs text-[var(--color-fg-muted)]">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading payment
            details...
          </div>
        )}
        {accounts !== null && !accounts.configured && (
          <div
            data-testid="payment-accounts-missing"
            className="p-3 rounded-[var(--radius-md)] bg-amber-500/10 border border-amber-500/30 text-amber-800 text-xs flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Manual payments are not set up yet, so there is no account to send
              money to. Please do not send any payment; contact Hunar support
              instead.
            </span>
          </div>
        )}
        {accounts?.configured && (
          <div className="p-3.5 rounded-[var(--radius-md)] bg-[var(--color-surface-hover)] border border-[var(--color-border)] space-y-2 text-xs">
            <p className="font-semibold text-[var(--color-fg)] flex items-center gap-1.5">
              <CreditCard className="w-4 h-4 text-[var(--color-accent)]" />
              Official Hunar Accounts:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-2xs">
              {(accounts.jazzcash_number || accounts.easypaisa_number) && (
                <div className="p-2.5 rounded bg-[var(--color-surface)] border border-[var(--color-border)]">
                  <span className="font-semibold block text-[var(--color-fg)]">
                    JazzCash / Easypaisa
                  </span>
                  {accounts.jazzcash_number && (
                    <span className="text-xs font-mono text-[var(--color-fg)] block mt-0.5">
                      JazzCash: {accounts.jazzcash_number}
                    </span>
                  )}
                  {accounts.easypaisa_number && (
                    <span className="text-xs font-mono text-[var(--color-fg)] block mt-0.5">
                      Easypaisa: {accounts.easypaisa_number}
                    </span>
                  )}
                  <span className="text-[var(--color-fg-subtle)] block">
                    Title: {accounts.account_title}
                  </span>
                </div>
              )}
              {accounts.bank_name && accounts.bank_iban && (
                <div className="p-2.5 rounded bg-[var(--color-surface)] border border-[var(--color-border)]">
                  <span className="font-semibold block text-[var(--color-fg)]">
                    {accounts.bank_name} (IBAN)
                  </span>
                  <span className="text-2xs font-mono text-[var(--color-fg)] break-all block mt-0.5">
                    {accounts.bank_iban}
                  </span>
                  <span className="text-[var(--color-fg-subtle)] block">
                    {accounts.account_title}
                  </span>
                </div>
              )}
            </div>
            <div className="p-2 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 text-2xs flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
              <span>
                <strong>100% Payment Guarantee:</strong> Payment is safely held
                by Hunar and only released to the mentor post session.
              </span>
            </div>
          </div>
        )}

        {/* Upload Form */}
        {accounts?.configured && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--color-fg)] block">
                Payment Channel
              </label>
              <select
                value={selectedProvider}
                onChange={(e) => setProvider(e.target.value)}
                className="w-full text-xs p-2.5 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-fg)] focus:outline-hidden focus:border-[var(--color-accent)]"
              >
                {channels.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--color-fg)] block">
                Transaction ID / Reference Number
              </label>
              <input
                type="text"
                required
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
                placeholder="e.g. TID-984729184 or Bank Transfer Ref"
                className="w-full text-xs p-2.5 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-fg)] focus:outline-hidden focus:border-[var(--color-accent)] font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--color-fg)] block">
                Receipt Screenshot URL / Image Link{" "}
                <span className="text-red-500">*</span>
              </label>
              <input
                type="url"
                required
                value={receiptUrl}
                onChange={(e) => setReceiptUrl(e.target.value)}
                placeholder="https://example.com/receipts/proof-123.jpg"
                className="w-full text-xs p-2.5 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-fg)] focus:outline-hidden focus:border-[var(--color-accent)] font-mono"
              />
              <span className="text-[10px] text-[var(--color-fg-subtle)] block">
                Upload screenshot to Imgur, Google Drive, or any image host and
                paste direct URL here.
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
                disabled={isSubmitting || !receiptUrl.trim()}
                className="px-4 py-2 text-xs font-semibold rounded-[var(--radius-md)] bg-[var(--color-accent)] text-[var(--color-fg-inverse)] hover:bg-[var(--color-accent-hover)] transition-colors flex items-center gap-1.5 shadow-[var(--shadow-sm)] disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Submitting...</span>
                  </>
                ) : (
                  <>
                    <UploadCloud className="w-3.5 h-3.5" />
                    <span>Submit Payment Proof</span>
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
