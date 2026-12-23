/**
 * Single import point for the generated API client (`@hunar/api-client`).
 * Cookie auth: requests include credentials; the base URL comes from NEXT_PUBLIC_API_URL.
 */
import { OpenAPI } from "@hunar/api-client";

/** API origin. next.config.ts refuses to start without NEXT_PUBLIC_API_URL, so nothing is guessed here. */
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";

OpenAPI.BASE = API_URL;
OpenAPI.WITH_CREDENTIALS = true;
OpenAPI.CREDENTIALS = "include";

// Dynamically resolve access token from localStorage or cookie for all API calls
OpenAPI.TOKEN = async () => {
  if (typeof window !== "undefined") {
    const token = localStorage.getItem("access_token");
    if (token) return token;
    const match = document.cookie.match(/(^|; )access_token=([^;]+)/);
    return match ? decodeURIComponent(match[2]) : "";
  }
  return "";
};

/** Fired on window when the API refuses a run because today's AI budget is used. */
export const DAILY_LIMIT_EVENT = "hunar:daily-limit";

/** Forget the signed-in user on this device. */
export function clearSession(): void {
  localStorage.removeItem("access_token");
  localStorage.removeItem("user");
  document.cookie = "access_token=; path=/; max-age=0; SameSite=Lax";
}

/** Only same-site paths are allowed as a post-login target, so `next` cannot send her off-site. */
export function safeNextPath(next: string | null): string | null {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : null;
}

/**
 * An expired or revoked session answers 401 on any API call. Clear it once and send her to
 * login, coming back to this page afterwards, instead of each page showing "Unauthorized".
 * /auth/* is skipped: there a 401 means a wrong password, which the form itself reports.
 */
export function installSessionExpiryHandler(): void {
  if (typeof window === "undefined" || (window as { __hunarAuthGuard?: boolean }).__hunarAuthGuard) return;
  (window as { __hunarAuthGuard?: boolean }).__hunarAuthGuard = true;
  const originalFetch = window.fetch.bind(window);
  let redirecting = false;
  window.fetch = async (input, init) => {
    const response = await originalFetch(input, init);
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const isApiCall = url.startsWith(`${API_URL}/api/`) && !url.includes("/api/v1/auth/");
    if (response.status === 429 && isApiCall) {
      // Daily AI budget used up: one banner in the shell instead of a raw error on each page.
      response
        .clone()
        .json()
        .then((body: { detail?: string }) => {
          if (body?.detail?.includes("AI runs")) {
            window.dispatchEvent(new CustomEvent(DAILY_LIMIT_EVENT, { detail: body.detail }));
          }
        })
        .catch(() => undefined);
    }
    if (response.status === 401 && isApiCall && !redirecting && !window.location.pathname.startsWith("/login")) {
      redirecting = true;
      clearSession();
      const here = window.location.pathname + window.location.search;
      window.location.assign(`/login?next=${encodeURIComponent(here)}`);
    }
    return response;
  };
}

installSessionExpiryHandler();

/** Bearer token for raw fetch() calls (file downloads, streams) that bypass the generated client. */
export function authHeaders(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const token = localStorage.getItem("access_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** Absolute URL for a file the API serves (e.g. product photos stored as "/api/v1/..."). */
export function apiAssetUrl(path: string): string {
  return path.startsWith("/api/") ? `${API_URL}${path}` : path;
}

/** Readable message from a failed API call: the API's `detail`, else the error text, else fallback. */
export function apiErrorDetail(err: unknown, fallback: string): string {
  if (err && typeof err === "object") {
    const body = (err as { body?: unknown }).body;
    if (body && typeof body === "object") {
      const detail = (body as { detail?: unknown }).detail;
      if (typeof detail === "string" && detail) return detail;
    }
    const message = (err as { message?: unknown }).message;
    if (typeof message === "string" && message) return message;
  }
  return fallback;
}

/** HTTP status of a failed API call, if any. */
export function apiErrorStatus(err: unknown): number | undefined {
  const status = err && typeof err === "object" ? (err as { status?: unknown }).status : undefined;
  return typeof status === "number" ? status : undefined;
}

export * from "@hunar/api-client";
