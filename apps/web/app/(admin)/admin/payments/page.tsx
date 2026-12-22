"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { formatDate } from "@/lib/format";
import {
  AdminService,
  ApiError,
  type ManualPaymentItemResponse,
  type PaymentLedgerItemResponse,
} from "@/lib/api";
import {
  CreditCard,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  X,
  Send,
  ExternalLink,
  DollarSign,
  Clock,
  ArrowDownLeft,
  ArrowUpRight,
  ShieldAlert,
} from "lucide-react";

export default function AdminPaymentsPage() {
  const [activeTab, setActiveTab] = useState<"payments" | "ledger">("payments");
  const [payments, setPayments] = useState<ManualPaymentItemResponse[]>([]);
  const [ledger, setLedger] = useState<PaymentLedgerItemResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Modals state
  const [viewingReceiptUrl, setViewingReceiptUrl] = useState<string | null>(null);
  const [rejectingBooking, setRejectingBooking] = useState<ManualPaymentItemResponse | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [payoutBooking, setPayoutBooking] = useState<ManualPaymentItemResponse | null>(null);
  const [payoutRef, setPayoutRef] = useState("");
  const [payoutNote, setPayoutNote] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [refreshKey, setRefreshKey] = useState(0);
  const triggerRefresh = () => {
    setIsLoading(true);
    setRefreshKey((k) => k + 1);
  };

  useEffect(() => {
    let ignore = false;
    Promise.all([
      AdminService.listPaymentsAdminApiV1AdminPaymentsGet().catch(() => []),
      AdminService.getPaymentLedgerAdminApiV1AdminPaymentsLedgerGet().catch(() => []),
    ]).then(([paymentsData, ledgerData]) => {
      if (!ignore) {
        setPayments(paymentsData);
        setLedger(ledgerData);
        setIsLoading(false);
      }
    });

    return () => {
      ignore = true;
    };
  }, [refreshKey]);

  // Handlers
  const handleConfirm = async (booking: ManualPaymentItemResponse) => {
    setIsSubmitting(true);
    setError(null);
    try {
      await AdminService.confirmPaymentAdminApiV1AdminPaymentsBookingIdConfirmPost({
        bookingId: booking.booking_id,
        requestBody: { note: "Verified manually by admin" },
      });
      setSuccessMsg(`Payment for booking ${booking.booking_id.slice(0, 8)} confirmed.`);
      triggerRefresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to confirm payment.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectingBooking || !rejectReason.trim()) return;
    setIsSubmitting(true);
    setError(null);
    try {
      await AdminService.rejectPaymentAdminApiV1AdminPaymentsBookingIdRejectPost({
        bookingId: rejectingBooking.booking_id,
        requestBody: { reason: rejectReason.trim() },
      });
      setSuccessMsg(`Receipt for ${rejectingBooking.booking_id.slice(0, 8)} rejected.`);
      setRejectingBooking(null);
      setRejectReason("");
      triggerRefresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to reject receipt.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payoutBooking || !payoutRef.trim()) return;
    setIsSubmitting(true);
    setError(null);
    try {
      await AdminService.markPayoutAdminApiV1AdminPaymentsBookingIdPayoutPost({
        bookingId: payoutBooking.booking_id,
        requestBody: { reference: payoutRef.trim(), note: payoutNote.trim() || undefined },
      });
      setSuccessMsg(`Payout reference recorded for ${payoutBooking.booking_id.slice(0, 8)}.`);
      setPayoutBooking(null);
      setPayoutRef("");
      setPayoutNote("");
      triggerRefresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to record payout.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Metrics
  const pendingReceiptsCount = payments.filter((p) => p.receipt_status === "pending").length;
  const totalHeldAmount = payments
    .filter((p) => p.payment_status === "held")
    .reduce((acc, p) => acc + p.amount_pkr, 0);
  const totalPayoutsAmount = ledger
    .filter((l) => l.kind === "payout")
    .reduce((acc, l) => acc + l.amount_pkr, 0);

  return (
    <AppShell
      role="super_admin"
      userName="Super Admin"
      pageTitle="Payments & Ledger"
      actions={
        <button
          onClick={triggerRefresh}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--color-fg)] bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-md)] hover:bg-[var(--color-canvas)] transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      }
    >
      <div className="space-y-6">
        {/* KPI Stats Banner */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-5 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-sm)]">
            <span className="text-xs font-medium text-[var(--color-fg-muted)]">Pending Receipts</span>
            <div className="flex items-center justify-between mt-2">
              <span className="text-2xl font-bold text-[var(--color-amber)]">{pendingReceiptsCount}</span>
              <Clock className="w-5 h-5 text-[var(--color-amber)]" />
            </div>
          </div>
          <div className="p-5 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-sm)]">
            <span className="text-xs font-medium text-[var(--color-fg-muted)]">Active Payment Holds</span>
            <div className="flex items-center justify-between mt-2">
              <span className="text-2xl font-bold text-[var(--color-violet)]">PKR {totalHeldAmount.toLocaleString()}</span>
              <DollarSign className="w-5 h-5 text-[var(--color-violet)]" />
            </div>
          </div>
          <div className="p-5 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-sm)]">
            <span className="text-xs font-medium text-[var(--color-fg-muted)]">Disbursed Payouts</span>
            <div className="flex items-center justify-between mt-2">
              <span className="text-2xl font-bold text-[var(--color-success)]">PKR {totalPayoutsAmount.toLocaleString()}</span>
              <CheckCircle2 className="w-5 h-5 text-[var(--color-success)]" />
            </div>
          </div>
        </div>

        {/* Feedback alerts */}
        {successMsg && (
          <div className="p-4 rounded-[var(--radius-md)] bg-[var(--color-success-subtle)] border border-[var(--color-success)] text-[var(--color-success-fg)] text-sm flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>{successMsg}</span>
            </div>
            <button onClick={() => setSuccessMsg(null)}>
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {error && (
          <div className="p-4 rounded-[var(--radius-md)] bg-[var(--color-danger-subtle)] border border-[var(--color-danger)] text-[var(--color-danger-fg)] text-sm flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>{error}</span>
            </div>
            <button onClick={() => setError(null)}>
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Tabs */}
        <div className="flex border-b border-[var(--color-border)]">
          <button
            onClick={() => setActiveTab("payments")}
            className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
              activeTab === "payments"
                ? "border-[var(--color-violet)] text-[var(--color-violet)]"
                : "border-transparent text-[var(--color-fg-muted)] hover:text-[var(--color-fg)]"
            }`}
          >
            Manual Payments & Receipts ({payments.length})
          </button>
          <button
            onClick={() => setActiveTab("ledger")}
            className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
              activeTab === "ledger"
                ? "border-[var(--color-violet)] text-[var(--color-violet)]"
                : "border-transparent text-[var(--color-fg-muted)] hover:text-[var(--color-fg)]"
            }`}
          >
            Payment Ledger ({ledger.length})
          </button>
        </div>

        {/* Tab 1: Manual Payments */}
        {activeTab === "payments" && (
          <div className="space-y-4">
            {isLoading ? (
              <div className="p-12 text-center text-[var(--color-fg-muted)]">Loading payments...</div>
            ) : payments.length === 0 ? (
              <div className="p-12 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] text-center">
                <CreditCard className="w-10 h-10 text-[var(--color-fg-muted)] mx-auto mb-3" />
                <h3 className="text-base font-bold text-[var(--color-fg)]">No Manual Payments Found</h3>
                <p className="text-sm text-[var(--color-fg-muted)] mt-1">
                  Bookings created in manual pilot mode will appear here for payment proof review.
                </p>
              </div>
            ) : (
              <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden shadow-[var(--shadow-sm)]">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[var(--color-canvas)] border-b border-[var(--color-border)] text-xs text-[var(--color-fg-muted)] uppercase tracking-wider">
                      <tr>
                        <th className="px-4 py-3">Booking / Service</th>
                        <th className="px-4 py-3">Mentee & Mentor</th>
                        <th className="px-4 py-3">Amount</th>
                        <th className="px-4 py-3">Receipt Status</th>
                        <th className="px-4 py-3">Hold Status</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border)]">
                      {payments.map((p) => (
                        <tr key={p.booking_id} className="hover:bg-[var(--color-canvas)]/50 transition-colors">
                          <td className="px-4 py-3">
                            <span className="font-semibold text-[var(--color-fg)] block">{p.service_title}</span>
                            <span className="text-xs text-[var(--color-fg-muted)] font-mono">
                              ID: {p.booking_id.slice(0, 8)}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <span className="text-[var(--color-fg)] block">Mentee: {p.entrepreneur_name}</span>
                            <span className="text-[var(--color-fg-muted)]">Mentor: {p.mentor_name}</span>
                          </td>
                          <td className="px-4 py-3 font-semibold text-[var(--color-fg)]">
                            PKR {p.amount_pkr.toLocaleString()}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded text-2xs font-semibold ${
                                p.receipt_status === "confirmed"
                                  ? "bg-[var(--color-success)]/10 text-[var(--color-success)]"
                                  : p.receipt_status === "rejected"
                                  ? "bg-[var(--color-danger)]/10 text-[var(--color-danger)]"
                                  : p.receipt_status === "pending"
                                  ? "bg-[var(--color-amber)]/10 text-[var(--color-amber)]"
                                  : "bg-[var(--color-fg-muted)]/10 text-[var(--color-fg-muted)]"
                              }`}
                            >
                              {p.receipt_status.toUpperCase()}
                            </span>
                            {p.receipt_url && (
                              <button
                                onClick={() => setViewingReceiptUrl(p.receipt_url || null)}
                                className="block text-2xs text-[var(--color-violet)] hover:underline mt-1"
                              >
                                View Proof
                              </button>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span className="text-xs text-[var(--color-fg)] font-medium">
                              {p.payment_status || "pending"}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right space-x-2">
                            {p.receipt_status === "pending" && (
                              <>
                                <button
                                  onClick={() => handleConfirm(p)}
                                  disabled={isSubmitting}
                                  className="px-2.5 py-1 text-xs font-semibold bg-[var(--color-success)] text-white hover:bg-[var(--color-success)]/90 rounded transition-colors"
                                >
                                  Confirm
                                </button>
                                <button
                                  onClick={() => {
                                    setRejectingBooking(p);
                                    setRejectReason("");
                                  }}
                                  disabled={isSubmitting}
                                  className="px-2.5 py-1 text-xs font-semibold bg-[var(--color-danger)]/10 text-[var(--color-danger)] hover:bg-[var(--color-danger)] hover:text-white rounded transition-colors"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                            {p.booking_status === "completed" && p.payment_status === "held" && (
                              <button
                                onClick={() => {
                                  setPayoutBooking(p);
                                  setPayoutRef("");
                                  setPayoutNote("");
                                }}
                                disabled={isSubmitting}
                                className="px-2.5 py-1 text-xs font-semibold bg-[var(--color-violet)] text-white hover:bg-[var(--color-plum)] rounded transition-colors"
                              >
                                Mark Payout
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Payment Ledger */}
        {activeTab === "ledger" && (
          <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden shadow-[var(--shadow-sm)]">
            <div className="p-4 border-b border-[var(--color-border)] bg-[var(--color-canvas)] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[var(--color-fg)]">Append-Only Payments Audit Ledger</h3>
                <p className="text-xs text-[var(--color-fg-muted)]">
                  Cryptographically tracked financial events: charges, refunds, and payouts.
                </p>
              </div>
            </div>
            {ledger.length === 0 ? (
              <div className="p-12 text-center text-[var(--color-fg-muted)]">No ledger entries recorded yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[var(--color-canvas)] border-b border-[var(--color-border)] text-xs text-[var(--color-fg-muted)] uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3">ID</th>
                      <th className="px-4 py-3">Booking ID</th>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3">Amount (PKR)</th>
                      <th className="px-4 py-3">Fee</th>
                      <th className="px-4 py-3">Reference</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {ledger.map((entry) => (
                      <tr key={entry.id} className="hover:bg-[var(--color-canvas)]/50 transition-colors font-mono text-xs">
                        <td className="px-4 py-3 text-[var(--color-fg-muted)]">#{entry.id}</td>
                        <td className="px-4 py-3 text-[var(--color-fg)]">{entry.booking_id.slice(0, 8)}...</td>
                        <td className="px-4 py-3 font-semibold uppercase">
                          <span
                            className={`inline-flex items-center gap-1 ${
                              entry.kind === "charge"
                                ? "text-[var(--color-violet)]"
                                : entry.kind === "payout"
                                ? "text-[var(--color-success)]"
                                : "text-[var(--color-amber)]"
                            }`}
                          >
                            {entry.kind === "charge" ? <ArrowDownLeft className="w-3.5 h-3.5" /> : <ArrowUpRight className="w-3.5 h-3.5" />}
                            {entry.kind}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-bold text-[var(--color-fg)]">
                          PKR {entry.amount_pkr.toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-[var(--color-fg-muted)]">PKR {entry.fee_pkr}</td>
                        <td className="px-4 py-3 text-[var(--color-fg)]">{entry.reference || "—"}</td>
                        <td className="px-4 py-3 uppercase text-[var(--color-success)] font-semibold">{entry.status}</td>
                        <td className="px-4 py-3 text-[var(--color-fg-muted)]">{formatDate(entry.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* View Receipt Modal */}
        {viewingReceiptUrl && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-lg)] p-5 max-w-lg w-full space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[var(--color-fg)]">Payment Proof Screenshot</h3>
                <button onClick={() => setViewingReceiptUrl(null)} className="text-[var(--color-fg-muted)] hover:text-[var(--color-fg)]">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="border border-[var(--color-border)] rounded-[var(--radius-md)] p-2 bg-[var(--color-canvas)] text-center">
                <img
                  src={viewingReceiptUrl}
                  alt="Payment receipt proof"
                  className="max-h-96 mx-auto rounded object-contain"
                  onError={(e) => {
                    // Fallback if URL is key or placeholder
                    (e.target as HTMLElement).style.display = "none";
                  }}
                />
                <p className="text-xs text-[var(--color-fg-muted)] mt-2 font-mono break-all">{viewingReceiptUrl}</p>
              </div>
              <div className="flex justify-end">
                <button
                  onClick={() => setViewingReceiptUrl(null)}
                  className="px-4 py-2 text-xs font-semibold bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-md)] text-[var(--color-fg)]"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Reject Receipt Modal */}
        {rejectingBooking && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <form onSubmit={handleReject} className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-lg)] p-5 max-w-md w-full space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[var(--color-fg)]">Reject Payment Receipt</h3>
                <button type="button" onClick={() => setRejectingBooking(null)} className="text-[var(--color-fg-muted)]">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-xs text-[var(--color-fg-muted)]">
                Provide a reason for rejecting this receipt (e.g. illegible screenshot, wrong account number).
              </p>
              <textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Enter rejection reason..."
                required
                rows={3}
                className="w-full p-2.5 text-sm bg-[var(--color-canvas)] border border-[var(--color-border)] rounded-[var(--radius-md)] text-[var(--color-fg)] focus:outline-none focus:border-[var(--color-border-focus)]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRejectingBooking(null)}
                  className="px-4 py-2 text-xs font-semibold border border-[var(--color-border)] rounded-[var(--radius-md)] text-[var(--color-fg)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !rejectReason.trim()}
                  className="px-4 py-2 text-xs font-semibold bg-[var(--color-danger)] text-white rounded-[var(--radius-md)] hover:bg-[var(--color-danger)]/90 disabled:opacity-50"
                >
                  Confirm Rejection
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Payout Reference Modal */}
        {payoutBooking && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <form onSubmit={handlePayout} className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-lg)] p-5 max-w-md w-full space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[var(--color-fg)]">Record Mentor Payout</h3>
                <button type="button" onClick={() => setPayoutBooking(null)} className="text-[var(--color-fg-muted)]">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-xs text-[var(--color-fg-muted)]">
                Confirm bank transfer or JazzCash disbursement of PKR {payoutBooking.amount_pkr.toLocaleString()} to {payoutBooking.mentor_name}.
              </p>
              <div>
                <label className="block text-xs font-medium text-[var(--color-fg)] mb-1">
                  Bank / JazzCash Reference Number
                </label>
                <input
                  type="text"
                  value={payoutRef}
                  onChange={(e) => setPayoutRef(e.target.value)}
                  placeholder="e.g. TID-98273618 or TRX-PK-0192"
                  required
                  className="w-full p-2.5 text-sm bg-[var(--color-canvas)] border border-[var(--color-border)] rounded-[var(--radius-md)] text-[var(--color-fg)] focus:outline-none focus:border-[var(--color-border-focus)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--color-fg)] mb-1">Note (Optional)</label>
                <input
                  type="text"
                  value={payoutNote}
                  onChange={(e) => setPayoutNote(e.target.value)}
                  placeholder="e.g. Transferred via Meezan netbanking"
                  className="w-full p-2.5 text-sm bg-[var(--color-canvas)] border border-[var(--color-border)] rounded-[var(--radius-md)] text-[var(--color-fg)] focus:outline-none focus:border-[var(--color-border-focus)]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPayoutBooking(null)}
                  className="px-4 py-2 text-xs font-semibold border border-[var(--color-border)] rounded-[var(--radius-md)] text-[var(--color-fg)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !payoutRef.trim()}
                  className="px-4 py-2 text-xs font-semibold bg-[var(--color-violet)] text-white rounded-[var(--radius-md)] hover:bg-[var(--color-plum)] disabled:opacity-50"
                >
                  Save Payout Reference
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </AppShell>
  );
}
