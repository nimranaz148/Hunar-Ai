import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { ReceiptUploadModal } from "@/components/mentor/ReceiptUploadModal";
import { MeetingLinkModal } from "@/components/mentor/MeetingLinkModal";
import { BookingsService } from "@/lib/api";

describe("Phase V3 Frontend Components (Tasks 86-88)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("ReceiptUploadModal (Task 87)", () => {
    const configuredAccounts = {
      configured: true,
      account_title: "Hunar Tech (Pvt) Ltd",
      jazzcash_number: "0300-1234567",
      easypaisa_number: "",
      bank_name: "Meezan Bank",
      bank_iban: "PK36MEZN0001234567890123",
    };

    beforeEach(() => {
      vi.spyOn(BookingsService, "readPaymentAccountsApiV1BookingsPaymentAccountsGet").mockResolvedValue(
        configuredAccounts as never
      );
    });

    const mockBooking = {
      id: "booking-101",
      mentor_name: "Fatima Mentor",
      service_title: "1-on-1 Growth Consultation",
      amount_pkr: 5000,
    };

    it("renders payment account details and the payment-hold guarantee", async () => {
      render(
        <ReceiptUploadModal
          isOpen={true}
          booking={mockBooking}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
        />
      );

      expect(screen.getByText("Upload Payment Proof")).toBeInTheDocument();
      // Accounts come from System Settings, never hard-coded placeholders.
      expect(await screen.findByText("JazzCash: 0300-1234567")).toBeInTheDocument();
      expect(screen.getByText("PK36MEZN0001234567890123")).toBeInTheDocument();
      expect(screen.queryByText(/Easypaisa:/)).not.toBeInTheDocument();
      // ADR 0003: "escrow" is renamed "payment hold"; the modal says "Payment Guarantee".
      expect(screen.getByText(/100% Payment Guarantee/)).toBeInTheDocument();
    });

    it("blocks payment when no accounts are set up", async () => {
      vi.spyOn(BookingsService, "readPaymentAccountsApiV1BookingsPaymentAccountsGet").mockResolvedValue({
        configured: false,
      } as never);
      render(
        <ReceiptUploadModal isOpen={true} booking={mockBooking} onClose={vi.fn()} onSuccess={vi.fn()} />
      );

      expect(await screen.findByTestId("payment-accounts-missing")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Submit Payment Proof/i })).not.toBeInTheDocument();
      expect(screen.queryByText(/0300-/)).not.toBeInTheDocument();
    });

    it("submits receipt proof URL and reference note successfully", async () => {
      const onSuccess = vi.fn();
      const onClose = vi.fn();

      const uploadSpy = vi
        .spyOn(
          BookingsService,
          "uploadPaymentReceiptApiV1BookingsBookingIdReceiptPost"
        )
        .mockResolvedValueOnce({
          id: "booking-101",
          receipt_status: "submitted",
          receipt_url: "https://proofs.com/receipt-1.jpg",
          status: "requested",
        } as never);

      render(
        <ReceiptUploadModal
          isOpen={true}
          booking={mockBooking}
          onClose={onClose}
          onSuccess={onSuccess}
        />
      );

      fireEvent.change(
        await screen.findByPlaceholderText(/TID-984729184/),
        { target: { value: "JC-99887766" } }
      );
      fireEvent.change(
        screen.getByPlaceholderText(/https:\/\/example.com\/receipts/),
        { target: { value: "https://proofs.com/receipt-1.jpg" } }
      );

      fireEvent.click(screen.getByRole("button", { name: /Submit Payment Proof/i }));

      await waitFor(() => {
        expect(uploadSpy).toHaveBeenCalledWith({
          bookingId: "booking-101",
          requestBody: {
            receipt_url: "https://proofs.com/receipt-1.jpg",
            note: "JAZZCASH Ref: JC-99887766",
          },
        });
        expect(onSuccess).toHaveBeenCalled();
        expect(onClose).toHaveBeenCalled();
      });
    });
  });

  describe("MeetingLinkModal (Task 88)", () => {
    const mockSession = {
      id: "booking-202",
      entrepreneur_name: "Ayesha Entrepreneur",
      service_title: "Catalog Audit Session",
      meeting_url: "https://meet.google.com/xyz-uvwx-rst",
      phone_contact: "+92 300 9998877",
    };

    it("renders existing meeting details and backup contact", () => {
      render(
        <MeetingLinkModal
          isOpen={true}
          booking={mockSession}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
        />
      );

      expect(screen.getByText("Session Meeting Link & Fallback")).toBeInTheDocument();
      expect(screen.getByDisplayValue("https://meet.google.com/xyz-uvwx-rst")).toBeInTheDocument();
      expect(screen.getByDisplayValue("+92 300 9998877")).toBeInTheDocument();
    });

    it("saves updated meeting link and phone contact", async () => {
      const onSuccess = vi.fn();
      const onClose = vi.fn();

      const updateSpy = vi
        .spyOn(
          BookingsService,
          "updateBookingMeetingLinkApiV1BookingsBookingIdMeetingLinkPatch"
        )
        .mockResolvedValueOnce({
          id: "booking-202",
          meeting_url: "https://meet.google.com/new-link",
          phone_contact: "+92 311 0001122",
        } as never);

      render(
        <MeetingLinkModal
          isOpen={true}
          booking={{
            id: "booking-202",
            entrepreneur_name: "Ayesha Entrepreneur",
            service_title: "Catalog Audit Session",
          }}
          onClose={onClose}
          onSuccess={onSuccess}
        />
      );

      fireEvent.change(
        screen.getByPlaceholderText(/https:\/\/meet.google.com/),
        { target: { value: "https://meet.google.com/new-link" } }
      );
      fireEvent.change(
        screen.getByPlaceholderText(/\+92 300 1234567/),
        { target: { value: "+92 311 0001122" } }
      );

      fireEvent.click(screen.getByRole("button", { name: /Save Meeting Information/i }));

      await waitFor(() => {
        expect(updateSpy).toHaveBeenCalledWith({
          bookingId: "booking-202",
          requestBody: {
            meeting_url: "https://meet.google.com/new-link",
            phone_contact: "+92 311 0001122",
          },
        });
        expect(onSuccess).toHaveBeenCalled();
        expect(onClose).toHaveBeenCalled();
      });
    });
  });
});
