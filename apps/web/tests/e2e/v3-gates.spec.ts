/**
 * v3 phase gates, end to end against the running app (web :3000, API :8000, seeded data).
 *
 * V0: no fake data, internal IDs or errors on any page of any role; template drafts are
 *     labelled; an expired session goes to /login?next=...; only one sidebar item is active;
 *     booking events reach the other side as notifications.
 * V1: Ask AI to improve a post: propose, reject, accept, version history, restore.
 *
 * Run: npx playwright test tests/e2e/v3-gates.spec.ts --workers=1
 * The template-badge test needs a second API without LLM keys on :8001 (see test).
 */
import { expect, test, type Page } from "@playwright/test";

const API = process.env.E2E_API_URL ?? "http://127.0.0.1:8000";
const KEYLESS_API = process.env.E2E_KEYLESS_API_URL ?? "http://127.0.0.1:8001";
const ADMIN = { email: "admin@hunar.pk", password: "Admin1234!" };
const MENTOR = { email: "ayesha.mentor@hunar.pk", password: "Mentor1234!" };
const ENTREPRENEUR = {
  email: process.env.E2E_ENTREPRENEUR ?? "fatima@hunar.pk",
  password: "User1234!",
};

const PAGES = {
  admin: [
    "/admin",
    "/admin/users",
    "/admin/mentors",
    "/admin/runs",
    "/admin/cohort",
    "/admin/cohort/stalled",
    "/admin/usage",
    "/admin/audit",
    "/admin/feature-flags",
    "/admin/settings",
    "/notifications",
  ],
  entrepreneur: [
    "/dashboard",
    "/business",
    "/products",
    "/validation",
    "/pricing",
    "/plan",
    "/content/outline",
    "/content/research",
    "/content/calendar",
    "/content/today",
    "/metrics",
    "/mentors",
    "/mentors/bookings",
    "/notifications",
  ],
  mentor: [
    "/mentor",
    "/mentor/profile",
    "/mentor/services",
    "/mentor/availability",
    "/mentor/mentees",
    "/mentor/earnings",
    "/notifications",
  ],
};

/** Text a reviewer could attack in five minutes (v3 P0.2, P0.4, P0.7, P0.8, P0.10). */
const FORBIDDEN: [RegExp, string][] = [
  [/\b[FDRWI]-0\d\d\b/, "internal feature ID"],
  [/PRD\s?§/, "PRD section reference"],
  [/\bescrow\b/i, "'escrow' wording"],
  [/Raast \/ Direct Bank/, "fake payment rail"],
  [/High Confidence/, "confidence label that ignores the number"],
  [/usr-admin-1|usr-ent-42/, "sample audit rows"],
  [/An unexpected error occurred/i, "unexplained error"],
  [/\bUnauthorized\b/, "raw Unauthorized"],
];

async function login(page: Page, who: { email: string; password: string }) {
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await page.waitForSelector('input[type="email"]');
  await page.waitForTimeout(500);
  const emailInput = page.locator('input[type="email"]');
  const passInput = page.locator('input[type="password"]');
  await emailInput.fill("");
  await emailInput.pressSequentially(who.email, { delay: 10 });
  await passInput.fill("");
  await passInput.pressSequentially(who.password, { delay: 10 });
  await page.click('button[type="submit"]');
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 30_000 });
  await page.waitForLoadState("networkidle").catch(() => undefined);
}

async function apiToken(who: { email: string; password: string }, base = API): Promise<string> {
  const res = await fetch(`${base}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(who),
  });
  expect(res.ok, `login ${who.email} on ${base}`).toBeTruthy();
  return (await res.json()).access_token as string;
}

async function api<T>(path: string, token: string, init: RequestInit = {}, base = API): Promise<T> {
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...init.headers },
  });
  expect(res.ok, `${init.method ?? "GET"} ${path} -> ${res.status} ${await res.clone().text()}`).toBeTruthy();
  return (await res.json()) as T;
}

/** Visit each page and collect every problem, so one run reports all of them. */
async function auditPages(page: Page, paths: string[]): Promise<string[]> {
  const problems: string[] = [];
  let current = "";
  page.on("pageerror", (err) => problems.push(`${current}: uncaught ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    // Next dev overlay/HMR noise and missing favicons are not app errors.
    if (/favicon|webpack-hmr|Download the React DevTools|\[Fast Refresh\]/i.test(text)) return;
    problems.push(`${current}: console error ${text.slice(0, 200)}`);
  });
  for (const path of paths) {
    current = path;
    await page.goto(path);
    await page.waitForLoadState("networkidle", { timeout: 120_000 }).catch(() => undefined);
    await expect(page.locator("main")).toBeVisible({ timeout: 60_000 });
    const text = await page.locator("body").innerText();
    for (const [pattern, label] of FORBIDDEN) {
      const hit = text.match(pattern);
      if (hit) problems.push(`${path}: ${label} ("${hit[0]}")`);
    }
    const activeItems = await page.locator('aside nav [aria-current="page"]').count();
    if (activeItems > 1) problems.push(`${path}: ${activeItems} sidebar items highlighted`);
  }
  return problems;
}

test.describe.configure({ mode: "serial" });
test.setTimeout(15 * 60_000);

test.describe("V0 gate: every screen is honest", () => {
  for (const [role, who] of [
    ["admin", ADMIN],
    ["entrepreneur", ENTREPRENEUR],
    ["mentor", MENTOR],
  ] as const) {
    test(`${role}: no fake data, internal IDs or errors`, async ({ page }) => {
      await login(page, who);
      const problems = await auditPages(page, PAGES[role]);
      expect(problems, problems.join("\n")).toEqual([]);
    });
  }

  test("expired session goes to login and comes back", async ({ page }) => {
    await login(page, ENTREPRENEUR);
    await page.evaluate(() => {
      localStorage.setItem("access_token", "expired.token.value");
      document.cookie = "access_token=expired.token.value; path=/";
    });
    await page.goto("/pricing");
    await page.waitForURL(/\/login\?next=%2Fpricing/, { timeout: 30_000 });
    await expect(page.getByText("Unauthorized")).toHaveCount(0);

    await page.fill('input[type="email"]', ENTREPRENEUR.email);
    await page.fill('input[type="password"]', ENTREPRENEUR.password);
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/pricing$/, { timeout: 30_000 });
  });

  test("booking request notifies the mentor, cancel notifies back", async ({ page }) => {
    const token = await apiToken(ENTREPRENEUR);
    const services = await api<{ items: { id: string; mentor_name: string; title: string }[] }>(
      "/api/v1/services?page=1&page_size=50",
      token,
    );
    const service = services.items.find((s) => s.mentor_name?.startsWith("Ayesha"));
    expect(service, "a service by the test mentor").toBeTruthy();
    const booking = await api<{ id: string }>("/api/v1/bookings", token, {
      method: "POST",
      body: JSON.stringify({ service_id: service!.id, notes: "E2E check: please ignore" }),
    });
    try {
      await login(page, MENTOR);
      await page.goto("/notifications");
      await expect(page.getByText("New session request").first()).toBeVisible({ timeout: 30_000 });
    } finally {
      await api(`/api/v1/bookings/${booking.id}`, token, {
        method: "PATCH",
        body: JSON.stringify({ status: "cancelled" }),
      });
    }
  });

  test("template drafts are labelled and can be regenerated with AI", async ({ page }) => {
    // A second API on :8001 runs with the LLM keys blanked, against the same database.
    const health = await fetch(`${KEYLESS_API}/api/v1/health`).catch(() => null);
    test.skip(!health?.ok, "keyless API on :8001 is not running");

    const token = await apiToken(ENTREPRENEUR, KEYLESS_API);
    const business = await api<{ id: string }>("/api/v1/businesses", token, {}, KEYLESS_API);
    const report = await api<{ generated_by: string }>(
      `/api/v1/businesses/${business.id}/validation/generate`,
      token,
      { method: "POST", body: JSON.stringify({ force_refresh: true }) },
      KEYLESS_API,
    );
    expect(report.generated_by).toBe("template");

    await login(page, ENTREPRENEUR);
    await page.goto("/validation");
    await expect(page.getByText("Template draft (AI unavailable)")).toBeVisible({ timeout: 60_000 });

    // Back on the normal API (keys set): one click replaces the template with an AI report.
    await page.getByRole("button", { name: "Regenerate with AI" }).click();
    await expect(page.getByText("Template draft (AI unavailable)")).toHaveCount(0, { timeout: 180_000 });
  });
});

test.describe("V1 gate: AI post editor", () => {
  test("propose, reject, accept, history and restore", async ({ page }) => {
    const token = await apiToken(ENTREPRENEUR);
    const business = await api<{ id: string }>("/api/v1/businesses", token);
    const view = await api<{ items: { id: string; status: string; caption: string }[] }>(
      `/api/v1/businesses/${business.id}/content/calendar`,
      token,
    );
    const item = view.items.find((i) => i.status !== "posted");
    expect(item, "an unposted content item").toBeTruthy();
    const original = item!.caption;

    await login(page, ENTREPRENEUR);
    await page.goto(`/content/items/${item!.id}`);
    const editor = page.locator('section[aria-labelledby="ai-editor-title"]');
    await expect(editor).toBeVisible({ timeout: 60_000 });
    await expect(editor.getByText(/AI runs left today/)).toBeVisible();

    // Reject: nothing changes.
    await editor.getByRole("button", { name: "Friendlier" }).click();
    await expect(editor.getByText("Caption: after")).toBeVisible({ timeout: 180_000 });
    await editor.getByRole("button", { name: "Reject" }).click();
    await expect(editor.getByText("Caption: after")).toHaveCount(0);
    const afterReject = await api<{ caption: string }>(
      `/api/v1/businesses/${business.id}/content/items/${item!.id}`,
      token,
    );
    expect(afterReject.caption).toBe(original);

    // Accept a shorter version.
    await editor.getByRole("button", { name: "Shorter" }).click();
    await expect(editor.getByText("Caption: after")).toBeVisible({ timeout: 180_000 });
    await editor.getByRole("button", { name: "Accept", exact: true }).click();
    await expect(editor.getByText("Caption: after")).toHaveCount(0, { timeout: 30_000 });
    const accepted = await api<{ caption: string }>(
      `/api/v1/businesses/${business.id}/content/items/${item!.id}`,
      token,
    );
    expect(accepted.caption).not.toBe(original);
    expect(accepted.caption.length).toBeLessThan(original.length);

    // History keeps the original; Restore brings it back.
    await editor.getByRole("button", { name: /version history/i }).click();
    const drawer = page.getByRole("dialog", { name: "Version history" });
    await expect(drawer.getByText("Original")).toBeVisible({ timeout: 30_000 });
    await drawer.getByRole("button", { name: "Restore" }).last().click();
    await expect(drawer).toHaveCount(0, { timeout: 30_000 });
    const restored = await api<{ caption: string }>(
      `/api/v1/businesses/${business.id}/content/items/${item!.id}`,
      token,
    );
    expect(restored.caption).toBe(original);
  });
});
