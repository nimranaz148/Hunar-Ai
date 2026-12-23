import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import SessionRoomPage from "@/app/(dashboard)/sessions/[bookingId]/page";
import MyBookingsPage from "@/app/(dashboard)/mentors/bookings/page";
import { BookingsService, AuthService, MessagesService } from "@/lib/api";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/sessions/booking-401",
  useRouter: () => ({
    push: mockPush,
  }),
  useSearchParams: () => ({
    get: () => null,
  }),
  useParams: () => ({
    bookingId: "booking-401",
  }),
}));

describe("Phase V4 Frontend Tests (Tasks 89-94)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(AuthService, "getMeApiV1AuthMeGet").mockResolvedValue({
      id: "ent-101",
      role: "entrepreneur",
      email: "ent@hunar.app",
    } as never);
    vi.spyOn(
      BookingsService,
      "postRoomPresenceApiV1BookingsBookingIdRoomPresencePost"
    ).mockResolvedValue({
      booking_id: "booking-401",
      user_id: "ent-101",
      role: "entrepreneur",
      action: "join",
      verified_minutes: 0,
      delivered: false,
      no_show: false,
    } as never);
  });

  describe("SessionRoomPage (Tasks 89-91)", () => {
    const mockBooking = {
      id: "booking-401",
      service_id: "svc-1",
      service_title: "Artisan Growth Advisory",
      service_type: "session",
      mentor_id: "mentor-202",
      mentor_name: "Fatima Mentor",
      entrepreneur_id: "ent-101",
      entrepreneur_name: "Ayesha Entrepreneur",
      status: "scheduled",
      amount_pkr: 4000,
      duration_min: 45,
      meeting_url: "https://meet.google.com/test-room",
      phone_contact: "+92 300 1234567",
      verified_minutes: 0,
      delivered: false,
      no_show: false,
    };

    const mockToken = {
      token: "mock-agora-token-xyz",
      channel_name: "hunar_booking_401",
      uid: 123456,
      app_id: "mock-agora-app-id",
      expires_at: 1730000000,
    };

    it("renders session room with 'Not recorded' privacy banner and audio-first defaults", async () => {
      vi.spyOn(BookingsService, "getBookingDetailsApiV1BookingsBookingIdGet").mockResolvedValueOnce(
        mockBooking as never
      );
      vi.spyOn(BookingsService, "getBookingRoomTokenApiV1BookingsBookingIdRoomTokenPost").mockResolvedValueOnce(
        mockToken as never
      );
      vi.spyOn(BookingsService, "getBookingRoomStatusApiV1BookingsBookingIdRoomStatusGet").mockResolvedValueOnce({
        booking_id: "booking-401",
        verified_minutes: 0,
        delivered: false,
        no_show: false,
        entrepreneur_online: true,
        mentor_online: false,
      } as never);
      vi.spyOn(MessagesService, "listMyConversationsApiV1ConversationsGet").mockResolvedValueOnce([]);

      render(
        <SessionRoomPage />
      );

      // Verify privacy banner (Task 90)
      await waitFor(() => {
        expect(screen.getByText("Not recorded")).toBeInTheDocument();
      });

      // Verify title & participants
      expect(screen.getByText("Artisan Growth Advisory")).toBeInTheDocument();
      expect(screen.getByText("Fatima Mentor")).toBeInTheDocument();

      // Verify audio-first default (Mic button shows Mute Mic, Camera button shows Turn Camera On)
      expect(screen.getByLabelText(/Mute microphone/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/Turn on camera/i)).toBeInTheDocument();

      // Verify Meeting fallback button
      expect(screen.getByText(/Meeting Link Fallback/i)).toBeInTheDocument();
    });

    it("toggles in-room chat drawer when chat button is clicked", async () => {
      vi.spyOn(BookingsService, "getBookingDetailsApiV1BookingsBookingIdGet").mockResolvedValueOnce(
        mockBooking as never
      );
      vi.spyOn(BookingsService, "getBookingRoomTokenApiV1BookingsBookingIdRoomTokenPost").mockResolvedValueOnce(
        mockToken as never
      );
      vi.spyOn(BookingsService, "getBookingRoomStatusApiV1BookingsBookingIdRoomStatusGet").mockResolvedValueOnce({
        booking_id: "booking-401",
        verified_minutes: 0,
        delivered: false,
        no_show: false,
        entrepreneur_online: true,
        mentor_online: false,
      } as never);
      vi.spyOn(MessagesService, "listMyConversationsApiV1ConversationsGet").mockResolvedValueOnce([]);

      render(
        <SessionRoomPage />
      );

      await waitFor(() => {
        expect(screen.getByLabelText(/Open session chat/i)).toBeInTheDocument();
      });

      // Click to open chat
      fireEvent.click(screen.getByLabelText(/Open session chat/i));

      // Chat header should appear
      await waitFor(() => {
        expect(screen.getByText("In-Room Chat")).toBeInTheDocument();
      });

      // Close chat
      fireEvent.click(screen.getByLabelText(/Close in-room chat/i));
      await waitFor(() => {
        expect(screen.queryByText("In-Room Live Chat")).not.toBeInTheDocument();
      });
    });

    it("displays fallback card with Google Meet link and phone contact when fallback triggered", async () => {
      vi.spyOn(BookingsService, "getBookingDetailsApiV1BookingsBookingIdGet").mockResolvedValueOnce(
        mockBooking as never
      );
      vi.spyOn(BookingsService, "getBookingRoomTokenApiV1BookingsBookingIdRoomTokenPost").mockResolvedValueOnce(
        mockToken as never
      );
      vi.spyOn(BookingsService, "getBookingRoomStatusApiV1BookingsBookingIdRoomStatusGet").mockResolvedValueOnce({
        booking_id: "booking-401",
        verified_minutes: 0,
        delivered: false,
        no_show: false,
        entrepreneur_online: true,
        mentor_online: false,
      } as never);
      vi.spyOn(MessagesService, "listMyConversationsApiV1ConversationsGet").mockResolvedValueOnce([]);

      render(
        <SessionRoomPage />
      );

      await waitFor(() => {
        expect(screen.getByText(/Meeting Link Fallback/i)).toBeInTheDocument();
      });

      // Click Fallback button
      fireEvent.click(screen.getByText(/Meeting Link Fallback/i));

      // Fallback screen should show Google Meet URL and Phone
      await waitFor(() => {
        expect(screen.getByText(/Connection Fallback Mode/i)).toBeInTheDocument();
        expect(screen.getByText("Open External Meeting Link")).toBeInTheDocument();
        expect(screen.getByText(/\+92 300 1234567/)).toBeInTheDocument();
      });
    });
  });

  describe("MyBookingsPage - Action Items & Attendance (Tasks 91, 93, 94)", () => {
    const scheduledBooking = {
      id: "booking-501",
      service_id: "svc-1",
      service_title: "Pricing Strategy Review",
      service_type: "session",
      mentor_id: "mentor-202",
      mentor_name: "Zain Mentor",
      entrepreneur_id: "ent-101",
      entrepreneur_name: "Ayesha Entrepreneur",
      status: "scheduled",
      amount_pkr: 3500,
      duration_min: 45,
      // 5 minutes from now so urgency banner appears!
      scheduled_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
      created_at: new Date().toISOString(),
      verified_minutes: 0,
      delivered: false,
      no_show: false,
    };

    const completedBookingDetail = {
      ...scheduledBooking,
      id: "booking-502",
      status: "completed",
      verified_minutes: 38,
      delivered: true,
      no_show: false,
      session_notes: "Focus on Instagram carousel reels and reduce unverified supplier costs.",
      action_items: [
        {
          id: "act-1",
          title: "Finalize wholesale price list for scarves",
          description: "Calculate margin and wholesale tiers",
          status: "pending",
        },
        {
          id: "act-2",
          title: "Post 3 customer testimonial reels this week",
          description: "Record customer reviews for social reach",
          status: "pending",
        },
      ],
    };

    it("displays 15-minute urgency banner with direct 'Join Live Audio Room' link", async () => {
      vi.spyOn(BookingsService, "listUserBookingsApiV1BookingsGet").mockResolvedValueOnce({
        items: [scheduledBooking],
        total: 1,
        page: 1,
        pageSize: 50,
        totalPages: 1,
      } as never);

      render(<MyBookingsPage />);

      await waitFor(() => {
        expect(
          screen.getByText(/Mentoring Session Starting Now \/ In 15 Minutes/i)
        ).toBeInTheDocument();
      });

      const joinLink = screen.getByRole("link", { name: /Join Live Audio Room/i });
      expect(joinLink).toHaveAttribute("href", "/sessions/booking-501");
    });

    it("renders verified overlapping presence and 1-click 'Add All Action Items to My Launch Plan'", async () => {
      vi.spyOn(BookingsService, "listUserBookingsApiV1BookingsGet").mockResolvedValueOnce({
        items: [completedBookingDetail],
        total: 1,
        page: 1,
        pageSize: 50,
        totalPages: 1,
      } as never);

      vi.spyOn(BookingsService, "getBookingDetailsApiV1BookingsBookingIdGet").mockResolvedValueOnce(
        completedBookingDetail as never
      );

      const addSpy = vi
        .spyOn(
          BookingsService,
          "addActionItemsToPlanApiV1BookingsBookingIdActionItemsAddToPlanPost"
        )
        .mockResolvedValueOnce({
          added_count: 2,
          message: "Successfully added 2 action items to Week 2 of your Launch Plan!",
        });

      render(<MyBookingsPage />);

      await waitFor(() => {
        expect(screen.getByText("Pricing Strategy Review")).toBeInTheDocument();
      });

      // Click to open detail drawer
      const detailBtns = screen.getAllByRole("button", { name: /Details/i });
      fireEvent.click(detailBtns[0]);

      // Await drawer header
      expect(await screen.findByText("Booking Details")).toBeInTheDocument();

      // Verify attendance verification card (Task 91)
      expect(await screen.findByText(/Session Attendance Verification/i)).toBeInTheDocument();
      expect(screen.getByText(/38 mins/)).toBeInTheDocument();
      expect(screen.getByText(/Delivered \(≥ 50%\)/)).toBeInTheDocument();

      // Verify action items rendered (Task 94)
      expect(
        screen.getByText("Finalize wholesale price list for scarves")
      ).toBeInTheDocument();
      expect(
        screen.getByText("Post 3 customer testimonial reels this week")
      ).toBeInTheDocument();

      // Click "Add All Action Items to My Launch Plan" button
      const addBtn = screen.getByRole("button", {
        name: /Add All Action Items to My Launch Plan/i,
      });
      fireEvent.click(addBtn);

      await waitFor(() => {
        expect(addSpy).toHaveBeenCalledWith({ bookingId: "booking-502" });
        expect(
          screen.getByText(/Action Items Added to Launch Plan!/i)
        ).toBeInTheDocument();
      });
    });
  });
});
