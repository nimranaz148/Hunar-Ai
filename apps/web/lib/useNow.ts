"use client";

import { useEffect, useState } from "react";

/**
 * Current time that re-renders every `intervalMs`. Reading Date.now() during render is impure
 * and goes stale; time-based UI (countdowns, "starting soon" banners) should use this instead.
 */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}
