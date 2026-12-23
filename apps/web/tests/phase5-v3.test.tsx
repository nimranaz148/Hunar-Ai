import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { OneTapFeedbackModal } from "@/components/feedback/OneTapFeedbackModal";
import BrowseMentorsPage from "@/app/(dashboard)/mentors/page";
import PilotCohortDashboardPage from "@/app/(admin)/admin/cohort/pilot/page";
import { reportClientError } from "@/lib/errorReporting";
import {
  FeedbackService,
  ServicesService,
  AdminService,
  SystemService,
  AuthService,
} from "@/lib/api";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/mentors",
  useRouter: () => ({
    push: mockPush,
  }),
  useSearchParams: () => ({
    get: () => null,
  }),
  useParams: () => ({}),
}));

describe("Phase V5 Frontend Tests (Tasks 95-99)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(AuthService, "getMeApiV1AuthMeGet").mockResolvedValue({
      id: "user-pilot-1",
      role: "entrepreneur",
      email: "pilot@hunar.pk",
    } as never);
  });

  describe("Task 97: OneTapFeedbackModal", () => {
    it("renders modal, allows star rating selection, chips, and submits feedback", async () => {
      const submitSpy = vi
        .spyOn(FeedbackService, "submitFeedbackApiV1FeedbackPost")
        .mockResolvedValue({
          id: "fb-1",
          user_id: "user-pilot-1",
          user_name: "Pilot User",
          context: "session",
          rating: 4,
          text: "Tags: Clear action items | Very helpful advice",
          created_at: new Date().toISOString(),
        } as never);

      const onClose = vi.fn();
      const onSubmitted = vi.fn();

      render(
        <OneTapFeedbackModal
          isOpen={true}
          onClose={onClose}
          context="session"
          bookingId="b-101"
          onSubmitted={onSubmitted}
        />
      );

      // Verify title & stars
      expect(screen.getByText("How was your mentoring session?")).toBeInTheDocument();
      expect(screen.getByRole("radiogroup", { name: "Star Rating" })).toBeInTheDocument();

      // Click 4 stars
      const fourStarBtn = screen.getByRole("radio", { name: "4 stars" });
      fireEvent.click(fourStarBtn);

      // Toggle quick chip
      const chip = screen.getByText("Clear action items");
      fireEvent.click(chip);

      // Submit
      const submitBtn = screen.getByRole("button", { name: /Submit Feedback/i });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(submitSpy).toHaveBeenCalledWith({
          requestBody: {
            context: "session",
            booking_id: "b-101",
            rating: 4,
            text: "Tags: Clear action items",
          },
        });
      });

      // Verify success state
      await waitFor(() => {
        expect(screen.getByText("Shukriya! Feedback Submitted")).toBeInTheDocument();
      });
      expect(onSubmitted).toHaveBeenCalled();
    });
  });

  describe("Task 95: Demo Data Badging & Filtering in Mentors", () => {
    it("displays Demo Data badge for seeded mentors and respects Hide Demo toggle", async () => {
      vi.spyOn(ServicesService, "browseServicesApiV1ServicesGet").mockResolvedValue({
        items: [
          {
            id: "svc-real",
            mentor_id: "m-real",
            mentor_name: "Ayesha Verified",
            mentor_city: "Karachi",
            mentor_rating: 5.0,
            mentor_review_count: 8,
            mentor_is_demo: false,
            title: "Bakery Costing & Scale",
            description: "Detailed costing setup",
            price_pkr: 2500,
            duration_min: 60,
            niche: "food",
            type: "session",
          },
          {
            id: "svc-demo",
            mentor_id: "m-demo",
            mentor_name: "Demo Mentor Ali",
            mentor_city: "Lahore",
            mentor_rating: 4.5,
            mentor_review_count: 12,
            mentor_is_demo: true,
            title: "Demo Instagram Marketing",
            description: "Test advisory slot",
            price_pkr: 1500,
            duration_min: 45,
            niche: "digital",
            type: "session",
          },
        ],
        total: 2,
        page: 1,
        page_size: 50,
      } as never);

      render(<BrowseMentorsPage />);

      // Wait for both to render
      await waitFor(() => {
        expect(screen.getByText("Ayesha Verified")).toBeInTheDocument();
        expect(screen.getByText("Demo Mentor Ali")).toBeInTheDocument();
      });

      // Verify Demo Data badge is displayed for Demo Mentor Ali
      const demoBadges = screen.getAllByTestId("demo-data-badge");
      expect(demoBadges.length).toBe(1);
      expect(demoBadges[0]).toHaveTextContent("Demo Data");

      // Click "Hide Demo" checkbox
      const hideDemoCheckbox = screen.getByLabelText(/Hide Demo/i);
      fireEvent.click(hideDemoCheckbox);

      // Ali should be hidden, Ayesha remains
      expect(screen.queryByText("Demo Mentor Ali")).not.toBeInTheDocument();
      expect(screen.getByText("Ayesha Verified")).toBeInTheDocument();
    });
  });

  describe("Task 96: Pilot Cohort Admin Dashboard", () => {
    it("renders pilot funnel stages, participant progression, and invite code", async () => {
      vi.spyOn(
        AdminService,
        "getAdminPilotDashboardApiV1AdminPilotDashboardGet"
      ).mockResolvedValue({
        program_id: "prog-pilot-1",
        program_name: "Hunar Pilot Cohort 2026",
        invite_code: "PILOT2026",
        total_signed_up: 20,
        plan_approved_count: 16,
        first_post_count: 12,
        first_session_booked_count: 8,
        first_session_completed_count: 5,
        total_messages_sent: 84,
        support_chats_opened: 3,
        error_count: 1,
        feedback_count: 5,
        avg_feedback_rating: 4.8,
        participants: [
          {
            user_id: "p-1",
            name: "Zainab Rauf",
            email: "zainab@hunar.pk",
            business_name: "Zainab Sourdough",
            niche: "Home Bakery",
            city: "Lahore",
            stage: "session_completed",
            plan_approved: true,
            posts_published: 4,
            sessions_booked: 1,
            sessions_completed: 1,
            joined_at: new Date().toISOString(),
          },
        ],
      } as never);

      vi.spyOn(
        AdminService,
        "getAdminPilotClientErrorsApiV1AdminPilotErrorsGet"
      ).mockResolvedValue({
        items: [
          {
            id: "err-1",
            message: "Uncaught TypeError: test error",
            url: "https://hunar.pk/mentors",
            created_at: new Date().toISOString(),
          },
        ],
        total: 1,
        page: 1,
        page_size: 20,
      } as never);

      render(<PilotCohortDashboardPage />);

      // Wait for data load
      await waitFor(() => {
        expect(screen.getByText("Hunar Pilot Cohort 2026")).toBeInTheDocument();
        expect(screen.getByText("PILOT2026")).toBeInTheDocument();
      });

      // Verify 5 funnel stages
      expect(screen.getByText("1. Signed Up")).toBeInTheDocument();
      expect(screen.getByText("2. Plan Approved")).toBeInTheDocument();
      expect(screen.getByText("3. First Post")).toBeInTheDocument();
      expect(screen.getByText("4. Session Booked")).toBeInTheDocument();
      expect(screen.getByText("5. Completed")).toBeInTheDocument();

      // Verify participant table content
      expect(screen.getByText("Zainab Rauf")).toBeInTheDocument();
      expect(screen.getByText("Zainab Sourdough")).toBeInTheDocument();
      expect(screen.getByText("session completed")).toBeInTheDocument();

      // Verify error telemetry card
      expect(
        screen.getByText("Captured Client Crash Telemetry (1)")
      ).toBeInTheDocument();
      expect(screen.getByText("Uncaught TypeError: test error")).toBeInTheDocument();
    });
  });

  describe("Task 98: Client Error Telemetry", () => {
    it("reportClientError sends crash telemetry and deduplicates identical signatures", async () => {
      const errorSpy = vi
        .spyOn(SystemService, "logClientErrorApiV1SystemClientErrorsPost")
        .mockResolvedValue({
          id: "err-logged-1",
          message: "Failed to render card",
          url: "https://hunar.pk/dashboard",
          created_at: new Date().toISOString(),
        } as never);

      await reportClientError(new Error("Failed to render card"), {
        stack: "at Card.tsx:10",
        url: "https://hunar.pk/dashboard",
      });

      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(errorSpy).toHaveBeenCalledWith({
        requestBody: expect.objectContaining({
          message: "Failed to render card",
          url: "https://hunar.pk/dashboard",
        }),
      });

      // Second identical error call should be deduplicated
      await reportClientError(new Error("Failed to render card"), {
        stack: "at Card.tsx:10",
        url: "https://hunar.pk/dashboard",
      });

      expect(errorSpy).toHaveBeenCalledTimes(1);
    });
  });
});
