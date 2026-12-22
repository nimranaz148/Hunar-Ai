import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MetricsEntryModal } from "@/components/metrics/MetricsEntryModal";
import PerformanceMetricsPage from "@/app/(dashboard)/metrics/page";
import {
  BusinessService,
  MetricsService,
  type BusinessResponse,
  type MetricsSnapshotResponse,
  type MetricsProgressResponse,
  type MetricsExtractionResult,
} from "@/lib/api";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/metrics",
  useRouter: () => ({
    push: mockPush,
  }),
  useSearchParams: () => ({
    get: () => null,
  }),
}));

const mockBusiness: BusinessResponse = {
  id: "biz-123",
  owner_id: "user-123",
  program_id: "prog-1",
  name: "Fatima's Block Prints",
  niche: "crafts",
  city: "Lahore",
  budget_pkr: 25000,
  hours_per_week: 20,
  tone: "friendly",
  languages: ["roman_ur", "ur"],
  platforms: ["instagram", "facebook"],
  target_customer: "Women interested in artisan kurtas",
  created_at: "2026-10-01T10:00:00Z",
  updated_at: null,
};

const mockSnapshots: MetricsSnapshotResponse[] = [
  {
    id: "snapshot-1",
    business_id: "biz-123",
    content_item_id: null,
    content_item_title: null,
    platform: "instagram",
    period_start: "2026-10-01",
    period_end: "2026-10-02",
    views: 3200,
    reach: 2800,
    likes: 180,
    comments: 24,
    shares: 12,
    saves: 30,
    follower_delta: 14,
    inquiries: 6,
    orders: 3,
    revenue_pkr: 7500,
    source: "screenshot",
    screenshot_url: "/uploads/screenshots/biz-123/shot-1.png",
    created_at: "2026-10-02T12:00:00Z",
    updated_at: null,
  },
  {
    id: "snapshot-2",
    business_id: "biz-123",
    content_item_id: null,
    content_item_title: null,
    platform: "facebook",
    period_start: "2026-10-03",
    period_end: "2026-10-03",
    views: 1200,
    reach: 950,
    likes: 70,
    comments: 10,
    shares: 4,
    saves: 8,
    follower_delta: 3,
    inquiries: 2,
    orders: 1,
    revenue_pkr: 2500,
    source: "manual",
    screenshot_url: null,
    created_at: "2026-10-03T12:00:00Z",
    updated_at: null,
  },
];

describe("Phase V8 Frontend Tests (Tasks 108-110)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Task 108 & 109: Screenshot Upload & AI Extraction in MetricsEntryModal", () => {
    it("uploads screenshot, extracts numbers with field confidences, and submits with screenshot source", async () => {
      const mockExtractionResult: MetricsExtractionResult = {
        platform: "instagram",
        period_start: { value: "2026-11-01", confidence: 0.95 },
        period_end: { value: "2026-11-01", confidence: 0.95 },
        views: { value: 1650, confidence: 0.96 },
        reach: { value: 1300, confidence: 0.92 },
        likes: { value: 175, confidence: 0.94 },
        comments: { value: 32, confidence: 0.91 },
        shares: { value: 18, confidence: 0.85 }, // Low confidence < 90%
        saves: { value: 40, confidence: 0.93 },
        follower_delta: { value: 22, confidence: 0.88 }, // Low confidence < 90%
        overall_confidence: 0.92,
        screenshot_url: "/uploads/screenshots/biz-123/shot-ai.png",
        requires_confirmation: true,
      };

      vi.spyOn(
        MetricsService,
        "extractScreenshotMetricsApiV1BusinessesBusinessIdMetricsExtractPost"
      ).mockResolvedValue(mockExtractionResult);

      const mockSavedSnapshot: MetricsSnapshotResponse = {
        id: "snapshot-new",
        business_id: "biz-123",
        platform: "instagram",
        period_start: "2026-11-01",
        period_end: "2026-11-01",
        views: 1650,
        reach: 1300,
        likes: 175,
        comments: 32,
        shares: 18,
        saves: 40,
        follower_delta: 22,
        inquiries: 0,
        orders: 0,
        revenue_pkr: 0,
        source: "screenshot",
        screenshot_url: "/uploads/screenshots/biz-123/shot-ai.png",
        created_at: new Date().toISOString(),
      };

      vi.spyOn(
        MetricsService,
        "logMetricsSnapshotApiV1BusinessesBusinessIdMetricsPost"
      ).mockResolvedValue(mockSavedSnapshot);

      const onSuccess = vi.fn();
      const onClose = vi.fn();

      const { container } = render(
        <MetricsEntryModal
          isOpen={true}
          businessId="biz-123"
          onClose={onClose}
          onSuccess={onSuccess}
        />
      );

      // Verify screenshot upload section exists
      expect(screen.getByText("Upload Insights Screenshot")).toBeInTheDocument();

      // Simulate file upload
      const file = new File(["dummy content"], "insights.png", { type: "image/png" });
      const fileInput = container.querySelector("#screenshot-upload-input") as HTMLInputElement;
      expect(fileInput).not.toBeNull();

      fireEvent.change(fileInput, { target: { files: [file] } });

      // Wait for extraction to complete
      await waitFor(() => {
        expect(
          MetricsService.extractScreenshotMetricsApiV1BusinessesBusinessIdMetricsExtractPost
        ).toHaveBeenCalledWith({
          businessId: "biz-123",
          formData: { file: expect.anything() },
        });
      });

      // Verify prefilled numbers and banner
      await waitFor(() => {
        expect(screen.getByText(/Screenshot analyzed!/i)).toBeInTheDocument();
        expect(screen.getByDisplayValue("1650")).toBeInTheDocument();
        expect(screen.getByDisplayValue("1300")).toBeInTheDocument();
      });

      // Verify low confidence badge on shares (85%)
      expect(screen.getByText("85% conf")).toBeInTheDocument();

      // Submit form
      const submitBtn = screen.getByRole("button", { name: /Confirm & Save Snapshot/i });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(
          MetricsService.logMetricsSnapshotApiV1BusinessesBusinessIdMetricsPost
        ).toHaveBeenCalledWith(
          expect.objectContaining({
            businessId: "biz-123",
            requestBody: expect.objectContaining({
              source: "screenshot",
              screenshot_url: "/uploads/screenshots/biz-123/shot-ai.png",
              views: 1650,
              reach: 1300,
            }),
          })
        );
        expect(onSuccess).toHaveBeenCalledWith(mockSavedSnapshot);
        expect(onClose).toHaveBeenCalled();
      });
    });
  });

  describe("Task 108 & 110: Provenance Badges and Screenshot Deletion on Metrics Page", () => {
    it("renders source badges for screenshot vs manual, and deletes screenshot in detail drawer", async () => {
      vi.spyOn(BusinessService, "getCurrentUserBusinessApiV1BusinessesGet").mockResolvedValue(mockBusiness);
      vi.spyOn(
        MetricsService,
        "listBusinessMetricsApiV1BusinessesBusinessIdMetricsGet"
      ).mockResolvedValue({
        items: mockSnapshots,
        total: 2,
        page: 1,
        page_size: 20,
      });

      const mockProgress: MetricsProgressResponse = {
        total_days_logged: 2,
        target_days: 3,
        threshold_met: false,
        latest_snapshot_date: "2026-10-03",
      };
      vi.spyOn(
        MetricsService,
        "getCoachingProgressApiV1BusinessesBusinessIdMetricsProgressGet"
      ).mockResolvedValue(mockProgress);

      const updatedSnapshot: MetricsSnapshotResponse = {
        ...mockSnapshots[0],
        screenshot_url: null,
      };
      const deleteSpy = vi
        .spyOn(
          MetricsService,
          "deleteMetricScreenshotApiV1BusinessesBusinessIdMetricsSnapshotIdScreenshotDelete"
        )
        .mockResolvedValue(updatedSnapshot);

      render(<PerformanceMetricsPage />);

      // Wait for snapshots to load
      await waitFor(() => {
        expect(screen.getByText("3,200")).toBeInTheDocument();
      });

      // Verify provenance badges are rendered
      expect(screen.getByText("Screenshot")).toBeInTheDocument();
      expect(screen.getByText("Manual")).toBeInTheDocument();

      // Click "Details" on the first snapshot (screenshot)
      const detailBtns = screen.getAllByRole("button", { name: /Details/i });
      fireEvent.click(detailBtns[0]);

      // Verify drawer opens with attached screenshot
      await waitFor(() => {
        expect(screen.getByText("Attached Screenshot")).toBeInTheDocument();
      });

      // Click "Delete screenshot"
      const deleteBtn = screen.getByRole("button", { name: /Delete screenshot/i });
      fireEvent.click(deleteBtn);

      await waitFor(() => {
        expect(deleteSpy).toHaveBeenCalledWith({
          businessId: "biz-123",
          snapshotId: "snapshot-1",
        });
      });
    });
  });
});
