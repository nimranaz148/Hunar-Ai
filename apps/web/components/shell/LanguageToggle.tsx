"use client";

import React, { useState } from "react";
import { useI18n, Language } from "@/lib/i18n";
import { Globe, Check } from "lucide-react";

export function LanguageToggle() {
  const { language, setLanguage } = useI18n();
  const [isOpen, setIsOpen] = useState(false);

  const options: { id: Language; label: string; sub: string }[] = [
    { id: "en", label: "English", sub: "Default" },
    { id: "roman_ur", label: "Roman Urdu", sub: "Aasan Urdu" },
    { id: "ur", label: "اردو", sub: "دائیں سے بائیں (RTL)" },
  ];

  return (
    <div className="relative inline-block text-left">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md border border-stone-300 bg-white text-stone-700 hover:bg-stone-50 transition-colors focus:outline-none focus:ring-1 focus:ring-amber-500"
        title="Change Language"
        aria-label="Change Language"
      >
        <Globe className="w-3.5 h-3.5 text-amber-600" />
        <span>{options.find((o) => o.id === language)?.label || "English"}</span>
      </button>

      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setIsOpen(false)}
          />
          <div className="absolute right-0 mt-1.5 w-44 rounded-md shadow-lg bg-white ring-1 ring-black ring-opacity-5 z-50 divide-y divide-stone-100">
            <div className="py-1">
              {options.map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => {
                    setLanguage(opt.id);
                    setIsOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-amber-50/50 transition-colors ${
                    language === opt.id
                      ? "bg-amber-50 text-amber-900 font-semibold"
                      : "text-stone-700"
                  }`}
                >
                  <div>
                    <div>{opt.label}</div>
                    <div className="text-[10px] text-stone-400 font-normal">{opt.sub}</div>
                  </div>
                  {language === opt.id && (
                    <Check className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  )}
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
