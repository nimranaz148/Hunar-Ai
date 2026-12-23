import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen, act, fireEvent } from "@testing-library/react";
import { DailyLimitBanner } from "@/components/agents/DailyLimitBanner";
import { DAILY_LIMIT_EVENT } from "@/lib/api";

describe("Daily AI limit banner (v3 P0.14)", () => {
  it("appears when the API reports the limit and can be dismissed", () => {
    render(<DailyLimitBanner />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    act(() => {
      window.dispatchEvent(
        new CustomEvent(DAILY_LIMIT_EVENT, {
          detail: "You have used today's 5 AI runs. They reset at midnight Pakistan time.",
        }),
      );
    });

    expect(screen.getByText("Daily AI limit reached")).toBeInTheDocument();
    expect(screen.getByText(/today's 5 AI runs/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
