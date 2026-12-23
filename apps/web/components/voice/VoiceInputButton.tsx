"use client";

import React, { useState, useRef } from "react";
import { Mic, MicOff, Check, X, Sparkles } from "lucide-react";
import { useI18n } from "@/lib/i18n";

interface VoiceInputButtonProps {
  onTranscript: (text: string) => void;
  className?: string;
  lang?: "ur-PK" | "en-US";
}

// Minimal Web Speech API typings (not yet in TypeScript's DOM lib).
interface SpeechRecognitionResultLike {
  0: { transcript: string };
}
interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;
interface SpeechWindow extends Window {
  webkitSpeechRecognition?: SpeechRecognitionCtor;
  SpeechRecognition?: SpeechRecognitionCtor;
}

function getSpeechRecognition(): SpeechRecognitionCtor | undefined {
  if (typeof window === "undefined") return undefined;
  const win = window as SpeechWindow;
  return win.SpeechRecognition || win.webkitSpeechRecognition;
}

export function VoiceInputButton({
  onTranscript,
  className = "",
  lang,
}: VoiceInputButtonProps) {
  const { t, language } = useI18n();
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [showReview, setShowReview] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  // Recognition callbacks outlive renders; read the latest text from a ref, not a stale closure.
  const transcriptRef = useRef("");

  const updateTranscript = (text: string) => {
    transcriptRef.current = text;
    setTranscript(text);
  };

  const toggleListening = () => {
    const SpeechRecognition = getSpeechRecognition();

    if (!SpeechRecognition) {
      alert("Voice input is not supported in this browser. Please use Chrome or Edge.");
      return;
    }

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      if (transcriptRef.current.trim()) {
        setShowReview(true);
      }
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      // An explicit lang prop wins; otherwise English UI uses en-US and the rest ur-PK.
      recognition.lang = lang ?? (language === "en" ? "en-US" : "ur-PK");

      recognition.onstart = () => {
        setIsListening(true);
        updateTranscript("");
      };

      recognition.onresult = (event) => {
        let currentText = "";
        for (let i = 0; i < event.results.length; i++) {
          currentText += event.results[i][0].transcript;
        }
        updateTranscript(currentText);
      };

      recognition.onerror = (event) => {
        console.warn("Speech recognition error:", event.error);
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
        if (transcriptRef.current.trim()) {
          setShowReview(true);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err) {
      console.error("Failed to start speech recognition:", err);
      setIsListening(false);
    }
  };

  const handleConfirmTranscript = () => {
    if (transcript.trim()) {
      onTranscript(transcript.trim());
    }
    setShowReview(false);
    updateTranscript("");
  };

  const handleCancelTranscript = () => {
    setShowReview(false);
    updateTranscript("");
  };

  return (
    <div className="relative inline-block">
      <button
        type="button"
        onClick={toggleListening}
        title={isListening ? "Stop listening" : "Voice input (speech-to-text)"}
        aria-label="Voice input"
        className={`min-w-[44px] min-h-[44px] inline-flex items-center justify-center p-2 rounded-full border transition-all ${
          isListening
            ? "bg-red-50 border-red-500 text-red-600 animate-pulse ring-2 ring-red-400"
            : "bg-stone-50 border-stone-300 text-stone-600 hover:bg-stone-100 hover:text-stone-900"
        } ${className}`}
      >
        {isListening ? (
          <MicOff className="w-5 h-5" />
        ) : (
          <Mic className="w-5 h-5 text-amber-600" />
        )}
      </button>

      {/* Review & Edit Transcript Modal */}
      {showReview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-white rounded-lg shadow-xl border border-stone-200 p-5 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-600" />
                <h3 className="text-sm font-semibold text-stone-900">
                  {language === "ur"
                    ? "آواز کا مسودہ (Review Transcript)"
                    : "Review Voice Transcript"}
                </h3>
              </div>
              <button
                type="button"
                onClick={handleCancelTranscript}
                className="text-stone-400 hover:text-stone-600 p-1 rounded min-w-[32px] min-h-[32px] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-stone-500">
              {language === "ur"
                ? "بھیجنے سے پہلے اپنے الفاظ درست کر لیں۔"
                : "Edit or correct any words captured from your voice before inserting."}
            </p>

            <textarea
              value={transcript}
              onChange={(e) => updateTranscript(e.target.value)}
              rows={4}
              className="w-full text-sm p-3 border border-stone-300 rounded-md focus:ring-1 focus:ring-amber-500 focus:border-amber-500 outline-none resize-none font-sans"
              placeholder="Captured words..."
              autoFocus
            />

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={handleCancelTranscript}
                className="min-h-[44px] px-4 py-2 text-xs font-medium text-stone-600 hover:bg-stone-100 rounded-md transition-colors"
              >
                {t("btn.cancel", "Cancel")}
              </button>
              <button
                type="button"
                onClick={handleConfirmTranscript}
                disabled={!transcript.trim()}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-50 rounded-md transition-colors shadow-xs"
              >
                <Check className="w-4 h-4" />
                <span>{t("btn.confirm", "Insert Text")}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
