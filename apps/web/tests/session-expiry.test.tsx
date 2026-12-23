import { describe, it, expect, vi, afterEach } from "vitest";
import { safeNextPath } from "@/lib/api";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Session expiry (v3 P0.10)", () => {
  it("clears the session and sends her to /login?next=... on a 401 from the API", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, pathname: "/pricing", search: "?tab=1", assign });
    localStorage.setItem("access_token", "expired");
    localStorage.setItem("user", "{}");

    // Install on a fresh fetch so the guard wraps our 401 stub.
    (window as { __hunarAuthGuard?: boolean }).__hunarAuthGuard = false;
    window.fetch = vi.fn().mockResolvedValue(new Response("", { status: 401 }));
    const { installSessionExpiryHandler, API_URL } = await import("@/lib/api");
    installSessionExpiryHandler();

    await window.fetch(`${API_URL}/api/v1/businesses`);

    expect(localStorage.getItem("access_token")).toBeNull();
    expect(localStorage.getItem("user")).toBeNull();
    expect(assign).toHaveBeenCalledWith("/login?next=%2Fpricing%3Ftab%3D1");
  });

  it("leaves a wrong-password 401 from /auth/ to the form", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, pathname: "/change-password", search: "", assign });
    (window as { __hunarAuthGuard?: boolean }).__hunarAuthGuard = false;
    window.fetch = vi.fn().mockResolvedValue(new Response("", { status: 401 }));
    const { installSessionExpiryHandler, API_URL } = await import("@/lib/api");
    installSessionExpiryHandler();

    await window.fetch(`${API_URL}/api/v1/auth/change-password`);

    expect(assign).not.toHaveBeenCalled();
  });

  it("only accepts same-site paths as the post-login target", () => {
    expect(safeNextPath("/pricing")).toBe("/pricing");
    expect(safeNextPath("//evil.example")).toBeNull();
    expect(safeNextPath("https://evil.example")).toBeNull();
    expect(safeNextPath(null)).toBeNull();
  });
});
