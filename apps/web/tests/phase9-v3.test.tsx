import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { I18nProvider, useI18n } from "../lib/i18n";
import { LanguageToggle } from "../components/shell/LanguageToggle";
import { VoiceInputButton } from "../components/voice/VoiceInputButton";

// Helper component testing i18n hooks
function I18nTester() {
  const { language, setLanguage, t, isRTL } = useI18n();
  return (
    <div>
      <div data-testid="current-lang">{language}</div>
      <div data-testid="is-rtl">{isRTL ? "rtl" : "ltr"}</div>
      <div data-testid="dashboard-text">{t("nav.dashboard")}</div>
      <button onClick={() => setLanguage("roman_ur")}>Set Roman Urdu</button>
      <button onClick={() => setLanguage("ur")}>Set Urdu</button>
    </div>
  );
}

describe("Hunar v3 Phase 9 Frontend Components", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it("switches UI language and updates RTL direction without reload", async () => {
    render(
      <I18nProvider>
        <I18nTester />
      </I18nProvider>
    );

    // Initial English
    expect(screen.getByTestId("current-lang").textContent).toBe("en");
    expect(screen.getByTestId("is-rtl").textContent).toBe("ltr");
    expect(screen.getByTestId("dashboard-text").textContent).toBe("Dashboard");

    // Switch to Roman Urdu
    fireEvent.click(screen.getByText("Set Roman Urdu"));
    expect(screen.getByTestId("current-lang").textContent).toBe("roman_ur");
    expect(screen.getByTestId("is-rtl").textContent).toBe("ltr");
    expect(screen.getByTestId("dashboard-text").textContent).toBe("Dashboard");

    // Switch to Urdu (RTL)
    fireEvent.click(screen.getByText("Set Urdu"));
    expect(screen.getByTestId("current-lang").textContent).toBe("ur");
    expect(screen.getByTestId("is-rtl").textContent).toBe("rtl");
    expect(screen.getByTestId("dashboard-text").textContent).toBe("ڈیش بورڈ");
  });

  it("renders LanguageToggle dropdown and allows selection", async () => {
    render(
      <I18nProvider>
        <LanguageToggle />
      </I18nProvider>
    );

    const toggleBtn = screen.getByRole("button", { name: /change language/i });
    expect(toggleBtn).toBeDefined();

    // Open dropdown
    fireEvent.click(toggleBtn);
    expect(screen.getByText("Roman Urdu")).toBeDefined();
    expect(screen.getByText("اردو")).toBeDefined();

    // Select Roman Urdu
    fireEvent.click(screen.getByText("Roman Urdu"));
    expect(screen.getByText("Roman Urdu")).toBeDefined();
  });

  it("renders VoiceInputButton with accessible min-touch targets", () => {
    const onTranscriptMock = vi.fn();
    render(
      <I18nProvider>
        <VoiceInputButton onTranscript={onTranscriptMock} />
      </I18nProvider>
    );

    const micBtn = screen.getByRole("button", { name: /voice input/i });
    expect(micBtn).toBeDefined();
    // Verify minimum 44px touch target requirement (Task 117)
    expect(micBtn.className).toContain("min-w-[44px]");
    expect(micBtn.className).toContain("min-h-[44px]");
  });
});
