import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import LoginPage from "@/app/(auth)/login/page";
import { AuthService, FeatureFlagsService } from "@/lib/api";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => ({ get: () => null }),
  usePathname: () => "/login",
}));

describe("Login page demo sign-in", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("signs in as the demo entrepreneur with one click", async () => {
    vi.spyOn(FeatureFlagsService, "getRuntimeFeatureFlagsApiV1FeatureFlagsGet").mockResolvedValue({
      demo_login: true,
    });
    const demo = vi.spyOn(AuthService, "demoLoginRouteApiV1AuthDemoLoginPost").mockResolvedValue({
      access_token: "demo-token",
      token_type: "bearer",
      user: { id: "u1", email: "fatima@hunar.pk", name: "Fatima", role: "entrepreneur", status: "active" },
    } as never);

    render(<LoginPage />);
    fireEvent.click(await screen.findByRole("button", { name: /Try as Entrepreneur/i }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/dashboard"));
    expect(demo).toHaveBeenCalledWith({ requestBody: { role: "entrepreneur" } });
    expect(localStorage.getItem("access_token")).toBe("demo-token");
    // There is never an admin demo button.
    expect(screen.queryByRole("button", { name: /admin/i })).not.toBeInTheDocument();
  });

  it("sends the mentor demo to the mentor panel", async () => {
    vi.spyOn(FeatureFlagsService, "getRuntimeFeatureFlagsApiV1FeatureFlagsGet").mockResolvedValue({
      demo_login: true,
    });
    vi.spyOn(AuthService, "demoLoginRouteApiV1AuthDemoLoginPost").mockResolvedValue({
      access_token: "t",
      token_type: "bearer",
      user: { id: "u2", email: "ayesha.mentor@hunar.pk", name: "Ayesha", role: "mentor", status: "active" },
    } as never);

    render(<LoginPage />);
    fireEvent.click(await screen.findByRole("button", { name: /Try as Mentor/i }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/mentor"));
  });

  it("hides the demo buttons when the flag is off", async () => {
    const flags = vi
      .spyOn(FeatureFlagsService, "getRuntimeFeatureFlagsApiV1FeatureFlagsGet")
      .mockResolvedValue({ demo_login: false });

    render(<LoginPage />);
    await waitFor(() => expect(flags).toHaveBeenCalled());
    expect(screen.queryByTestId("demo-login")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Sign In/i })).toBeInTheDocument();
  });
});
