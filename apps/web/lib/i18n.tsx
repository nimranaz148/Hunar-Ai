"use client";

import React, { createContext, useContext, useEffect, useSyncExternalStore } from "react";

export type Language = "en" | "roman_ur" | "ur";

export interface I18nContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string, fallback?: string) => string;
  isRTL: boolean;
}

const translations: Record<Language, Record<string, string>> = {
  en: {
    // Nav
    "nav.dashboard": "Dashboard",
    "nav.plan": "Launch Plan",
    "nav.validation": "Validation",
    "nav.pricing": "Pricing",
    "nav.content": "Content Calendar",
    "nav.metrics": "Metrics",
    "nav.mentors": "Mentors",
    "nav.messages": "Messages",
    "nav.orders": "Orders",
    "nav.shop": "Shop",
    "nav.guide": "Hunar Guide",
    "nav.admin": "Admin Panel",
    "nav.logout": "Log Out",

    // Common Buttons
    "btn.save": "Save",
    "btn.cancel": "Cancel",
    "btn.confirm": "Confirm",
    "btn.back": "Back",
    "btn.next": "Next",
    "btn.continue": "Continue",
    "btn.submit": "Submit",
    "btn.edit": "Edit",
    "btn.delete": "Delete",
    "btn.retry": "Retry",
    "btn.ask_ai": "Ask AI",
    "btn.voice_input": "Voice Input",
    "btn.listening": "Listening...",
    "btn.clear": "Clear",

    // Statuses
    "status.healthy": "Healthy",
    "status.needs_attention": "Needs Attention",
    "status.at_risk": "At Risk",
    "status.completed": "Completed",
    "status.pending": "Pending",

    // Guide & Quota
    "guide.title": "Hunar Guide",
    "guide.subtitle": "Your AI business advisor for Pakistani home entrepreneurs",
    "guide.runs_left": "runs left today",
    "guide.ask_placeholder": "Ask anything about pricing, marketing, or launch...",
    "guide.send": "Send",

    // Validation
    "val.unverified_title": "What We Could Not Verify",
    "val.sources_title": "Sources Consulted",
    "val.critic_title": "Critic Agent Review",
    "val.confidence_basis": "Confidence Basis",

    // Mentorship
    "mentor.cadence": "Cadence",
    "mentor.days_since_contact": "days since contact",
    "mentor.brief_button": "View Next Session Brief",
  },
  roman_ur: {
    // Nav
    "nav.dashboard": "Dashboard",
    "nav.plan": "Launch Plan",
    "nav.validation": "Idea Validation",
    "nav.pricing": "Qeemat & Margin",
    "nav.content": "Content Calendar",
    "nav.metrics": "Karobari Numbers",
    "nav.mentors": "Mentors",
    "nav.messages": "Paighamaat",
    "nav.orders": "Orders",
    "nav.shop": "Shop Page",
    "nav.guide": "Hunar Guide (AI)",
    "nav.admin": "Admin Panel",
    "nav.logout": "Log Out",

    // Common Buttons
    "btn.save": "Mehfooz Karein",
    "btn.cancel": "Mansookh",
    "btn.confirm": "Tasdeeq Karein",
    "btn.back": "Peechay",
    "btn.next": "Aagay",
    "btn.continue": "Jaari Rakhein",
    "btn.submit": "Bhejein",
    "btn.edit": "Tabdeel Karein",
    "btn.delete": "Khatam Karein",
    "btn.retry": "Dobara Koshish Karein",
    "btn.ask_ai": "AI Se Poochein",
    "btn.voice_input": "Awaaz Se Bolain",
    "btn.listening": "Sun rahay hain...",
    "btn.clear": "Saaf Karein",

    // Statuses
    "status.healthy": "Behtareen (Healthy)",
    "status.needs_attention": "Tawajah Darkaar",
    "status.at_risk": "Khatray Mein",
    "status.completed": "Mukammal",
    "status.pending": "Zair-e-Ghor",

    // Guide & Quota
    "guide.title": "Hunar Guide",
    "guide.subtitle": "Ghar se chalnay walay Pakistani karobar ke liye AI mushir",
    "guide.runs_left": "aaj ke runs baqi",
    "guide.ask_placeholder": "Pricing, marketing ya delivery ke baray mein poochein...",
    "guide.send": "Bhejein",

    // Validation
    "val.unverified_title": "Jo Maloomat Verify Nahi Ho Saki",
    "val.sources_title": "Zaraye & Directory Checks",
    "val.critic_title": "Critic Agent Jaiza",
    "val.confidence_basis": "Confidence Ki Wajah",

    // Mentorship
    "mentor.cadence": "Rabtay Ka Tasalsul",
    "mentor.days_since_contact": "din aakhri rabtay se",
    "mentor.brief_button": "Agli Session Ka AI Brief Dekhein",
  },
  ur: {
    // Nav
    "nav.dashboard": "ڈیش بورڈ",
    "nav.plan": "لانچ پلان",
    "nav.validation": "آئیڈیا تصدیق",
    "nav.pricing": "قیمت و منافع",
    "nav.content": "پوسٹ کیلنڈر",
    "nav.metrics": "کاروباری اعداد و شمار",
    "nav.mentors": "مینٹورز",
    "nav.messages": "پیغامات",
    "nav.orders": "آرڈرز",
    "nav.shop": "آن لائن دکان",
    "nav.guide": "ہنر گائیڈ (اے آئی)",
    "nav.admin": "ایڈمن پینل",
    "nav.logout": "لاگ آؤٹ",

    // Common Buttons
    "btn.save": "محفوظ کریں",
    "btn.cancel": "منسوخ",
    "btn.confirm": "تصدیق کریں",
    "btn.back": "پیچھے",
    "btn.next": "آگے",
    "btn.continue": "جاری رکھیں",
    "btn.submit": "ارسال کریں",
    "btn.edit": "تبدیل کریں",
    "btn.delete": "حذف کریں",
    "btn.retry": "دوبارہ کوشش کریں",
    "btn.ask_ai": "اے آئی سے پوچھیں",
    "btn.voice_input": "آواز سے بولیں",
    "btn.listening": "سن رہے ہیں...",
    "btn.clear": "صاف کریں",

    // Statuses
    "status.healthy": "بہترین",
    "status.needs_attention": "توجہ طلب",
    "status.at_risk": "خطرے میں",
    "status.completed": "مکمل",
    "status.pending": "زیرِ التواء",

    // Guide & Quota
    "guide.title": "ہنر گائیڈ",
    "guide.subtitle": "گھریلو خواتین کے لیے جدید اے آئی بزنس پارٹنر",
    "guide.runs_left": "آج کے باقی رنز",
    "guide.ask_placeholder": "قیمت، مارکیٹنگ یا ڈیلیوری کے بارے میں پوچھیں...",
    "guide.send": "بھیجیں",

    // Validation
    "val.unverified_title": "وہ معلومات جن کی آزادانہ تصدیق نہ ہو سکی",
    "val.sources_title": "مارکیٹ ذرائع و ڈائریکٹریز",
    "val.critic_title": "تنقیدی جائزہ (Critic Pass)",
    "val.confidence_basis": "اعتماد کی بنیاد",

    // Mentorship
    "mentor.cadence": "رابطے کی رفتار",
    "mentor.days_since_contact": "دن آخری ملاقات سے",
    "mentor.brief_button": "اگلی میٹنگ کا خلاصہ دیکھیں",
  },
};

const I18nContext = createContext<I18nContextType>({
  language: "en",
  setLanguage: () => {},
  t: (key: string, fallback?: string) => fallback || key,
  isRTL: false,
});

const LANG_KEY = "hunar_lang";
const langListeners = new Set<() => void>();
// Used when localStorage is unavailable (private mode), so the toggle still works.
let memoryLanguage: Language | null = null;

function isLanguage(value: unknown): value is Language {
  return value === "en" || value === "roman_ur" || value === "ur";
}

function readLanguage(): Language {
  if (memoryLanguage) return memoryLanguage;
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (isLanguage(saved)) return saved;
  } catch {
    // localStorage blocked
  }
  return "en";
}

function subscribeLanguage(listener: () => void): () => void {
  langListeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    langListeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function applyLanguageToDocument(lang: Language) {
  if (typeof document !== "undefined") {
    const isRTL = lang === "ur";
    document.documentElement.dir = isRTL ? "rtl" : "ltr";
    document.documentElement.lang = lang === "ur" ? "ur" : lang === "roman_ur" ? "ur-Latn" : "en";
  }
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  // Saved language comes from localStorage; the server render always uses English.
  const language = useSyncExternalStore(subscribeLanguage, readLanguage, () => "en" as Language);

  useEffect(() => {
    applyLanguageToDocument(language);
  }, [language]);

  const setLanguage = (lang: Language) => {
    try {
      localStorage.setItem(LANG_KEY, lang);
      memoryLanguage = null;
    } catch {
      memoryLanguage = lang;
    }
    langListeners.forEach((listener) => listener());
  };

  const t = (key: string, fallback?: string): string => {
    return translations[language]?.[key] ?? fallback ?? key;
  };

  const isRTL = language === "ur";

  return (
    <I18nContext.Provider value={{ language, setLanguage, t, isRTL }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
