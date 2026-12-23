"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { AgentsService, GuideResponse, AgentUsageResponse } from "@/lib/api";
import { AppShell } from "@/components/layout/AppShell";
import {
  Send,
  Sparkles,
  AlertCircle,
  Bot,
  User,
  Clock,
  ArrowRight,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { VoiceInputButton } from "@/components/voice/VoiceInputButton";

interface ChatMessage {
  id: string;
  sender: "user" | "guide";
  text: string;
  timestamp: string;
  mode?: string;
  handoffs?: string[];
  toolsUsed?: string[];
}

const PROMPT_CHIPS = [
  "How should I price custom Bento cakes in Lahore?",
  "What should my Week 1 launch checklist look like?",
  "What are high-converting hashtags for handmade crafts in Pakistan?",
  "How do I handle Cash on Delivery (COD) order refusals?",
  "Which mentor can help me set up a home cloud kitchen?",
];

export default function HunarGuidePage() {
  const { t, language } = useI18n();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "initial",
      sender: "guide",
      text:
        language === "ur"
          ? "السلام علیکم! میں ہنر گائیڈ ہوں۔ آپ اپنے کاروبار کی قیمت، مارکیٹنگ یا لانچ پلان کے بارے میں کوئی بھی سوال پوچھ سکتی ہیں۔"
          : language === "roman_ur"
            ? "Assalam-o-Alaikum! Main Hunar Guide hoon. Aap apne business ki pricing, content ya launch plan ke baray mein koi bhi sawal pooch sakti hain."
            : "Assalam-o-Alaikum! I am Hunar Guide, your AI business advisor. Ask me anything about pricing, marketing, or your launch roadmap.",
      timestamp: "Just now",
      mode: "live",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [quota, setQuota] = useState<{
    remaining: number;
    limit: number;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messageCounter = useRef(0);
  const nextMessageId = (prefix: string) =>
    `${prefix}-${++messageCounter.current}`;

  const loadUsage = useCallback(async () => {
    try {
      const usage = await AgentsService.agentUsageApiV1AgentsUsageGet();
      setQuota({ remaining: usage.remaining, limit: usage.limit });
    } catch {
      // Non-blocking fallback
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    AgentsService.agentUsageApiV1AgentsUsageGet()
      .then((usage) => {
        if (!ignore)
          setQuota({ remaining: usage.remaining, limit: usage.limit });
      })
      .catch(() => undefined); // Non-blocking
    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const handleSend = async (messageText: string) => {
    const textToSend = messageText.trim();
    if (!textToSend || loading) return;

    setErrorMsg(null);
    const userMsg: ChatMessage = {
      id: nextMessageId("user"),
      sender: "user",
      text: textToSend,
      timestamp: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const res: GuideResponse = await AgentsService.guideApiV1AgentsGuidePost({
        requestBody: { message: textToSend },
      });

      const guideMsg: ChatMessage = {
        id: nextMessageId("guide"),
        sender: "guide",
        text: res.reply,
        timestamp: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
        mode: res.mode,
        handoffs: res.handoffs,
        toolsUsed: res.tools_used,
      };

      setMessages((prev) => [...prev, guideMsg]);

      if (
        res.remaining_daily_runs !== undefined &&
        res.remaining_daily_runs !== null
      ) {
        setQuota({
          remaining: res.remaining_daily_runs,
          limit: res.daily_limit || (quota?.limit ?? 5),
        });
      } else {
        await loadUsage();
      }
    } catch (err: unknown) {
      if ((err as { status?: number } | null)?.status === 429) {
        setErrorMsg(
          "Daily AI limit reached. Your quota resets at midnight Pakistan time.",
        );
      } else {
        setErrorMsg(
          "Unable to reach Hunar Guide right now. Please try again in a moment.",
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppShell role="entrepreneur">
      <div className="max-w-4xl mx-auto space-y-4">
        {/* Top Banner with Quota Indicator */}
        <div className="bg-white rounded-lg border border-stone-200 p-4 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 text-amber-600" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-stone-900">
                {t("guide.title", "Hunar Guide")}
              </h1>
              <p className="text-xs text-stone-500">
                {t(
                  "guide.subtitle",
                  "AI orchestrator with specialist handoffs",
                )}
              </p>
            </div>
          </div>

          {quota !== null && (
            <div className="flex items-center gap-2 self-start sm:self-auto bg-stone-50 border border-stone-200 rounded-full px-3 py-1.5 text-xs text-stone-700">
              <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>
                Daily Limit:{" "}
                <strong
                  className={
                    quota.remaining === 0
                      ? "text-red-600 font-bold"
                      : "text-amber-700"
                  }
                >
                  {quota.remaining} / {quota.limit}
                </strong>{" "}
                {t("guide.runs_left", "runs left today")}
              </span>
            </div>
          )}
        </div>

        {/* Error state */}
        {errorMsg && (
          <div className="bg-red-50 border border-red-200 text-red-800 text-xs rounded-md p-3 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Chat Messages Log */}
        <div className="bg-stone-50/70 border border-stone-200 rounded-lg p-4 min-h-[420px] max-h-[560px] overflow-y-auto space-y-4">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex items-start gap-3 ${
                msg.sender === "user" ? "flex-row-reverse" : "flex-row"
              }`}
            >
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-xs font-semibold ${
                  msg.sender === "user"
                    ? "bg-stone-800 text-white"
                    : "bg-amber-600 text-white shadow-xs"
                }`}
              >
                {msg.sender === "user" ? (
                  <User className="w-4 h-4" />
                ) : (
                  <Bot className="w-4 h-4" />
                )}
              </div>

              <div
                className={`max-w-[85%] rounded-lg p-3.5 text-sm space-y-1.5 leading-relaxed shadow-2xs ${
                  msg.sender === "user"
                    ? "bg-stone-900 text-white rounded-tr-none"
                    : "bg-white text-stone-900 border border-stone-200 rounded-tl-none"
                }`}
              >
                <div className="whitespace-pre-wrap">{msg.text}</div>

                {/* Specialists or tools used badges */}
                {msg.sender === "guide" &&
                  msg.handoffs &&
                  msg.handoffs.length > 0 && (
                    <div className="pt-2 flex flex-wrap gap-1 text-[11px] text-stone-500 border-t border-stone-100">
                      <span className="font-medium text-stone-600">
                        Specialist:
                      </span>
                      {msg.handoffs.map((h, i) => (
                        <span
                          key={i}
                          className="bg-amber-50 text-amber-800 border border-amber-200 px-1.5 py-0.5 rounded text-[10px]"
                        >
                          {h}
                        </span>
                      ))}
                    </div>
                  )}

                <div
                  className={`text-[10px] ${
                    msg.sender === "user"
                      ? "text-stone-400 text-right"
                      : "text-stone-400"
                  }`}
                >
                  {msg.timestamp}
                </div>
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-amber-600 text-white flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4 animate-bounce" />
              </div>
              <div className="bg-white border border-stone-200 rounded-lg p-3 text-xs text-stone-500 rounded-tl-none flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
                <span>Hunar Guide is consulting specialists...</span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Starter Prompt Chips */}
        {messages.length <= 2 && (
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-stone-500">
              Suggested questions:
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PROMPT_CHIPS.map((chip, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSend(chip)}
                  className="text-xs text-left bg-white border border-stone-200 text-stone-700 hover:border-amber-300 hover:bg-amber-50/50 rounded-full px-3 py-1.5 transition-colors flex items-center gap-1.5 min-h-[36px]"
                >
                  <span>{chip}</span>
                  <ArrowRight className="w-3 h-3 text-stone-400 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Chat Input Bar with Voice Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend(input);
          }}
          className="flex items-center gap-2 bg-white border border-stone-300 rounded-lg p-1.5 focus-within:ring-1 focus-within:ring-amber-500 focus-within:border-amber-500 shadow-xs"
        >
          <VoiceInputButton
            onTranscript={(text) => {
              setInput((prev) => (prev ? `${prev} ${text}` : text));
            }}
          />

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t(
              "guide.ask_placeholder",
              "Ask about pricing, marketing, launch steps...",
            )}
            disabled={loading || quota?.remaining === 0}
            className="flex-1 bg-transparent px-2 py-2 text-sm text-stone-900 placeholder-stone-400 focus:outline-none disabled:opacity-50"
          />

          <button
            type="submit"
            disabled={!input.trim() || loading || quota?.remaining === 0}
            aria-label="Send message"
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center p-2 rounded-md bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-50 transition-colors shadow-xs"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </AppShell>
  );
}
