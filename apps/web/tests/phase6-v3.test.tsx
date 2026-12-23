import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MentorTierBadge } from "@/components/mentor/MentorTierBadge";
import { MentorTrackRecord } from "@/components/mentor/MentorTrackRecord";
import { FounderRecordCard } from "@/components/dashboard/FounderRecordCard";
import MentorApprovalsPage from "@/app/(admin)/admin/mentors/page";
import {
  MentorsService,
  FoundersService,
  AdminService,
  AuthService,
} from "@/lib/api";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/mentors",
  useRouter: () => ({
    push: mockPush,
  }),
  useSearchParams: () => ({
    get: () => null,
  }),
  useParams: () => ({}),
}));

describe("Phase V6 Frontend Tests (Tasks 100-102)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(AuthService, "getMeApiV1AuthMeGet").mockResolvedValue({
      id: "user-admin-1",
      role: "super_admin",
      email: "admin@hunar.pk",
    } as never);
  });

  describe("Task 101: MentorTierBadge", () => {
    it("renders Rising Talent, Trusted, Top Rated, and Demo badges correctly", () => {
      const { rerender } = render(<MentorTierBadge tier="rising" />);
      expect(screen.getByText("Rising Talent")).toBeInTheDocument();

      rerender(<MentorTierBadge tier="trusted" />);
      expect(screen.getByText("Trusted Mentor")).toBeInTheDocument();

      rerender(<MentorTierBadge tier="top" />);
      expect(screen.getByText("Top Rated")).toBeInTheDocument();

      rerender(<MentorTierBadge tier="top" isDemo={true} />);
      expect(screen.getByText("Demo Mentor")).toBeInTheDocument();
      expect(screen.queryByText("Top Rated")).not.toBeInTheDocument();
    });
  });

  describe("Task 100 & 102: MentorTrackRecord Component", () => {
    it("renders server-computed metrics and tier badge accurately", async () => {
      vi.spyOn(MentorsService, "getMentorStatsApiV1MentorsMentorIdStatsGet").mockResolvedValue({
        mentor_id: "m-123",
        sessions_completed: 12,
        total_verified_minutes: 720,
        unique_mentees_helped: 8,
        repeat_mentee_rate: 0.25,
        rating: 4.8,
        review_count: 10,
        response_time_minutes: 35,
        on_time_rate: 0.95,
        no_show_rate: 0.05,
        tier: "trusted",
        effective_tier: "trusted",
        suspicious_flag: false,
        suspicious_reasons: [],
        calculated_at: new Date().toISOString(),
      });

      render(<MentorTrackRecord mentorId="m-123" />);

      await waitFor(() => {
        expect(screen.getByTestId("mentor-track-record")).toBeInTheDocument();
      });

      expect(screen.getByText("Verified Track Record")).toBeInTheDocument();
      expect(screen.getByText("Trusted Mentor")).toBeInTheDocument();
      expect(screen.getByTestId("stat-sessions")).toHaveTextContent("12");
      expect(screen.getByTestId("stat-sessions")).toHaveTextContent("12.0h verified");
      expect(screen.getByTestId("stat-mentees")).toHaveTextContent("8");
      expect(screen.getByTestId("stat-repeat-rate")).toHaveTextContent("25%");
      expect(screen.getByTestId("stat-rating")).toHaveTextContent("4.8");
      expect(screen.getByTestId("stat-rating")).toHaveTextContent("10 rev");
      expect(screen.getByTestId("stat-ontime-rate")).toHaveTextContent("95%");
      expect(screen.getByTestId("stat-response-time")).toHaveTextContent("35m");
      expect(screen.getByText(/Server-computed from verified audio\/video attendance logs/)).toBeInTheDocument();
    });

    it("displays suspicious anti-gaming warning banner when flagged", async () => {
      vi.spyOn(MentorsService, "getMentorStatsApiV1MentorsMentorIdStatsGet").mockResolvedValue({
        mentor_id: "m-flagged",
        sessions_completed: 5,
        total_verified_minutes: 300,
        unique_mentees_helped: 3,
        repeat_mentee_rate: 0,
        rating: 5.0,
        review_count: 4,
        response_time_minutes: 20,
        on_time_rate: 1.0,
        no_show_rate: 0,
        tier: "rising",
        effective_tier: "rising",
        suspicious_flag: true,
        suspicious_reasons: ["Review burst: >= 3 5-star reviews within 24 hours"],
        calculated_at: new Date().toISOString(),
      });

      render(<MentorTrackRecord mentorId="m-flagged" />);

      await waitFor(() => {
        expect(screen.getByTestId("suspicious-pattern-notice")).toBeInTheDocument();
      });

      expect(screen.getByText("Under Anti-Gaming Review")).toBeInTheDocument();
      expect(screen.getByText(/Review burst: >= 3 5-star reviews within 24 hours/)).toBeInTheDocument();
    });
  });

  describe("Task 100: FounderRecordCard Component", () => {
    it("renders entrepreneur server-computed milestones from real execution", async () => {
      vi.spyOn(FoundersService, "getMyFounderRecordApiV1FoundersMeRecordGet").mockResolvedValue({
        entrepreneur_id: "e-founder-1",
        plan_approved: true,
        posts_published: 14,
        active_day_streak: 7,
        sessions_attended: 3,
        verified_session_minutes: 180,
        confirmed_orders_count: 2,
        share_with_mentor: true,
        calculated_at: new Date().toISOString(),
      });

      render(<FounderRecordCard />);

      await waitFor(() => {
        expect(screen.getByTestId("founder-record-card")).toBeInTheDocument();
      });

      expect(screen.getByText("Verified Founder Record")).toBeInTheDocument();
      expect(screen.getByTestId("founder-stat-plan")).toHaveTextContent("Approved");
      expect(screen.getByTestId("founder-stat-posts")).toHaveTextContent("14");
      expect(screen.getByTestId("founder-stat-streak")).toHaveTextContent("7");
      expect(screen.getByTestId("founder-stat-streak")).toHaveTextContent("days 🔥");
      expect(screen.getByTestId("founder-stat-sessions")).toHaveTextContent("3");
      expect(screen.getByTestId("founder-stat-sessions")).toHaveTextContent("3.0h");
      expect(screen.getByTestId("founder-stat-orders")).toHaveTextContent("2");
      expect(screen.getByText("Shared With Booked Mentors Only")).toBeInTheDocument();
    });
  });

  describe("Task 101 & 102: Admin Mentors Operations Page", () => {
    it("handles tab switching, recomputes stats, displays suspicious list, and overrides tier", async () => {
      vi.spyOn(AdminService, "getPendingMentorApplicationsApiV1AdminMentorsPendingGet").mockResolvedValue([]);
      
      vi.spyOn(MentorsService, "browseMentorsApiV1MentorsGet").mockResolvedValue({
        items: [
          {
            id: "m-active-1",
            user_id: "u-1",
            name: "Ayesha Malik",
            city: "Lahore",
            bio: "Experienced food business coach",
            niches: ["food"],
            languages: ["Urdu"],
            rating: 4.8,
            review_count: 6,
            status: "approved",
            is_demo: false,
          },
        ],
        total: 1,
        page: 1,
        page_size: 50,
      });

      vi.spyOn(MentorsService, "getMentorStatsApiV1MentorsMentorIdStatsGet").mockResolvedValue({
        mentor_id: "m-active-1",
        sessions_completed: 10,
        total_verified_minutes: 600,
        unique_mentees_helped: 6,
        repeat_mentee_rate: 0.3,
        rating: 4.8,
        review_count: 6,
        tier: "rising",
        effective_tier: "rising",
        calculated_at: new Date().toISOString(),
      });

      vi.spyOn(AdminService, "listSuspiciousMentorsApiV1AdminMentorsSuspiciousGet").mockResolvedValue([
        {
          mentor_id: "m-sus-99",
          sessions_completed: 4,
          total_verified_minutes: 200,
          unique_mentees_helped: 1,
          rating: 5.0,
          review_count: 4,
          tier: "rising",
          effective_tier: "rising",
          suspicious_flag: true,
          suspicious_reasons: [
            "Private email domain matched mentee: 'agency.pk'",
          ],
          calculated_at: new Date().toISOString(),
        },
      ]);

      const recomputeSpy = vi
        .spyOn(AdminService, "triggerStatsRecomputeApiV1AdminStatsRecomputePost")
        .mockResolvedValue({
          mentors_computed: 15,
          founders_computed: 25,
          tier_changes: 2,
          timestamp: new Date().toISOString(),
        });

      const overrideSpy = vi
        .spyOn(AdminService, "setMentorTierOverrideApiV1AdminMentorsMentorIdTierOverridePost")
        .mockResolvedValue({
          mentor_id: "m-active-1",
          tier: "rising",
          tier_override: "trusted",
          tier_override_reason: "Manual review of credentials",
          effective_tier: "trusted",
          calculated_at: new Date().toISOString(),
        });

      render(<MentorApprovalsPage />);

      await waitFor(() => {
        expect(screen.getByText("Mentor Governance, Track Record & Tiers")).toBeInTheDocument();
      });

      // 1. Recompute All Stats button
      const recomputeBtn = screen.getByTitle("Recompute track records & tiers for all mentors and founders");
      fireEvent.click(recomputeBtn);

      await waitFor(() => {
        expect(recomputeSpy).toHaveBeenCalled();
        expect(screen.getByText(/Recomputed stats: 15 mentors and 25 founders computed/)).toBeInTheDocument();
      });

      // 2. Switch to Tiers tab
      const tiersTab = screen.getByText("Track Record & Tiers");
      fireEvent.click(tiersTab);

      await waitFor(() => {
        expect(screen.getByTestId("mentor-tier-row-m-active-1")).toBeInTheDocument();
      });

      expect(screen.getByText("Ayesha Malik")).toBeInTheDocument();
      expect(screen.getByText("Override Tier")).toBeInTheDocument();

      // 3. Open Override Tier Modal and submit
      fireEvent.click(screen.getByText("Override Tier"));

      await waitFor(() => {
        expect(screen.getByTestId("tier-override-modal")).toBeInTheDocument();
      });

      const select = screen.getByLabelText(/Assigned Tier/i);
      fireEvent.change(select, { target: { value: "trusted" } });

      const reasonInput = screen.getByLabelText(/Audit Justification Reason/i);
      fireEvent.change(reasonInput, { target: { value: "Manual review of credentials" } });

      const saveBtn = screen.getByRole("button", { name: /Save Tier Override/i });
      fireEvent.click(saveBtn);

      await waitFor(() => {
        expect(overrideSpy).toHaveBeenCalledWith({
          mentorId: "m-active-1",
          requestBody: {
            tier: "trusted",
            reason: "Manual review of credentials",
          },
        });
      });

      // 4. Switch to Anti-Gaming Flags tab
      const suspiciousTab = screen.getByText("Anti-Gaming Flags");
      fireEvent.click(suspiciousTab);

      await waitFor(() => {
        expect(screen.getByTestId("suspicious-mentor-row")).toBeInTheDocument();
      });

      expect(screen.getByText(/Private email domain matched mentee: 'agency.pk'/)).toBeInTheDocument();
      expect(screen.getByText(/Mentor ID: m-sus-99/)).toBeInTheDocument();
    });
  });
});
