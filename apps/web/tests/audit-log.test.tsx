import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import AuditLogViewerPage from "@/app/(admin)/admin/audit/page";
import { AdminService } from "@/lib/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/audit",
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => ({ get: () => null }),
}));

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Audit Log page (v3 P0.2)", () => {
  it("shows an error with Retry and no sample rows when the server is unreachable", async () => {
    vi.spyOn(AdminService, "getAuditLogsApiV1AdminAuditGet").mockRejectedValue(new TypeError("Failed to fetch"));

    render(<AuditLogViewerPage />);

    expect(await screen.findByText(/could not reach the server/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /try again/i })).toBeInTheDocument();
    // "auth.login.success" still exists as a filter option, so assert on table rows instead.
    expect(screen.queryAllByRole("row")).toHaveLength(0);
    expect(screen.getByText(/showing 0 audit entries/i)).toBeInTheDocument();
  });

  it("exports from the server with the active filter and never builds a CSV from the screen", async () => {
    vi.spyOn(AdminService, "getAuditLogsApiV1AdminAuditGet").mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 50,
    } as never);
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("boom", { status: 500 }));
    const createUrl = vi.fn();
    window.URL.createObjectURL = createUrl;

    render(<AuditLogViewerPage />);
    fireEvent.change(await screen.findByRole("combobox"), { target: { value: "user.created" } });
    fireEvent.click(screen.getByRole("button", { name: /export csv/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/nothing was downloaded/i);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const urls = fetchMock.mock.calls.map((call) => String(call[0]));
    expect(urls.some((u) => u.includes("/api/v1/admin/audit/export?action=user.created"))).toBe(true);
    expect(createUrl).not.toHaveBeenCalled();
  });
});
