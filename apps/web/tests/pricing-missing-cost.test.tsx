import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import PricingPage from "@/app/(dashboard)/pricing/page";
import { BusinessService, PricingService, type PricingResultResponse } from "@/lib/api";
import { confidenceLevel } from "@/components/ui/ConfidenceBadge";

vi.mock("next/navigation", () => ({
  usePathname: () => "/pricing",
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => ({ get: () => null }),
}));

afterEach(() => {
  vi.restoreAllMocks();
});

const row = (overrides: Partial<PricingResultResponse>): PricingResultResponse => ({
  id: "p1",
  business_id: "b1",
  product_name: "Chocolate cake",
  unit_cost: 1200,
  price: 2200,
  margin_pct: 45.5,
  break_even_units: 12,
  risk_flags: [],
  ...overrides,
});

describe("Pricing without cost data (v3 P0.11)", () => {
  it("hides the margin and warns instead of showing 100%", async () => {
    vi.spyOn(BusinessService, "getCurrentUserBusinessApiV1BusinessesGet").mockResolvedValue({ id: "b1" } as never);
    vi.spyOn(PricingService, "getPricingApiV1BusinessesBusinessIdPricingGet").mockResolvedValue([
      row({ id: "p2", product_name: "Mystery box", unit_cost: 0, margin_pct: 100, break_even_units: 5 }),
    ]);

    render(<PricingPage />);

    expect(await screen.findByText("Add costs to see margin")).toBeInTheDocument();
    expect(screen.queryByText(/100(\.0)?%/)).not.toBeInTheDocument();
    expect(screen.getByText(/1 product\(s\) have no cost data/i)).toBeInTheDocument();
  });
});

describe("Confidence bands (v3 P0.8)", () => {
  it("never calls a 35% score high", () => {
    expect(confidenceLevel(0.35)).toBe("low");
    expect(confidenceLevel(0.6)).toBe("medium");
    expect(confidenceLevel(0.88)).toBe("high");
  });
});
