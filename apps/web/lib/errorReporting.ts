/**
 * Client-side crash and error reporting telemetry for Hunar Pilot Cohort (v3 Phase 5 Task 98).
 * Automatically captures unhandled exceptions and promise rejections with client-side deduplication.
 */

import { SystemService } from "@/lib/api";

const reportedErrorsSet = new Set<string>();
let isInitialized = false;

/**
 * Report a client-side error to the API telemetry endpoint.
 * Deduplicates identical error signatures to prevent telemetry spam.
 */
export async function reportClientError(
  error: Error | string,
  extra?: { stack?: string; url?: string }
): Promise<void> {
  try {
    const message = typeof error === "string" ? error : error.message || "Unknown client error";
    const stack = extra?.stack || (typeof error !== "string" ? error.stack : undefined);
    const url =
      extra?.url || (typeof window !== "undefined" ? window.location.href : "https://hunar.pk");
    const userAgent =
      typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 500) : undefined;

    // Deduplicate identical error signature within the session
    const signature = `${message}|${url}|${(stack || "").slice(0, 100)}`;
    if (reportedErrorsSet.has(signature)) {
      return;
    }
    reportedErrorsSet.add(signature);

    await SystemService.logClientErrorApiV1SystemClientErrorsPost({
      requestBody: {
        message: message.slice(0, 2000),
        stack: stack ? stack.slice(0, 5000) : undefined,
        url: url.slice(0, 500),
        user_agent: userAgent,
      },
    });
  } catch (loggingErr) {
    // Fail silently in development/telemetry to avoid cascading errors
    if (process.env.NODE_ENV === "development") {
      console.warn("[Telemetry] Failed to transmit client error:", loggingErr);
    }
  }
}

/**
 * Initialize automatic listeners for uncaught exceptions and rejected promises.
 * Safe to call multiple times; only binds once in the browser.
 */
export function initClientErrorReporting(): void {
  if (typeof window === "undefined" || isInitialized) return;
  isInitialized = true;

  window.addEventListener("error", (event) => {
    reportClientError(event.error || event.message, {
      stack: event.error?.stack,
      url: window.location.href,
    });
  });

  window.addEventListener("unhandledrejection", (event) => {
    const reason = event.reason;
    const msg =
      reason instanceof Error
        ? reason.message
        : typeof reason === "string"
        ? reason
        : "Unhandled Promise Rejection";
    const stack = reason instanceof Error ? reason.stack : undefined;

    reportClientError(msg, {
      stack,
      url: window.location.href,
    });
  });
}
