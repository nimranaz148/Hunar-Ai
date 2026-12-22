"use client";

import React, { useEffect, useState } from "react";
import { Check, History, RefreshCw, RotateCcw, Sparkles, X } from "lucide-react";
import {
  AcceptPostVersionRequest,
  AgentsService,
  ApiError,
  ContentService,
  type AiEditProposalResponse,
  type ContentItemResponse,
  type ContentItemVersionResponse,
  type PostFields,
} from "@/lib/api";
import { aiEditInstructionSchema, postFieldsSchema } from "@/lib/schemas/content";
import { cn } from "@/lib/utils";
import { VoiceInputButton } from "@/components/voice/VoiceInputButton";

const CHIPS = [
  "Shorter",
  "More urgent",
  "Friendlier",
  "More Roman Urdu",
  "Change CTA",
  "New hashtags",
  "New image prompt",
];

/** Words in `after` that are not in `before`, so changed text stands out. */
export function changedWords(before: string, after: string): { word: string; changed: boolean }[] {
  const seen = new Set(before.toLowerCase().split(/\s+/).filter(Boolean));
  return after
    .split(/(\s+)/)
    .map((word) => ({ word, changed: word.trim() !== "" && !seen.has(word.toLowerCase()) }));
}

function Highlighted({ before, after }: { before: string; after: string }) {
  return (
    <>
      {changedWords(before, after).map((part, i) =>
        part.changed ? (
          <mark key={i} className="rounded-sm bg-[var(--color-success-subtle)] text-[var(--color-fg)]">
            {part.word}
          </mark>
        ) : (
          <React.Fragment key={i}>{part.word}</React.Fragment>
        ),
      )}
    </>
  );
}

function errorText(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    const detail = (err.body as { detail?: unknown } | undefined)?.detail;
    if (typeof detail === "string") return detail;
  }
  return fallback;
}

const FIELD_LABELS: { key: "hook" | "caption" | "cta" | "hashtags"; label: string }[] = [
  { key: "hook", label: "Hook" },
  { key: "caption", label: "Caption" },
  { key: "cta", label: "Call to action" },
  { key: "hashtags", label: "Hashtags" },
];

const asText = (fields: PostFields, key: (typeof FIELD_LABELS)[number]["key"]) =>
  key === "hashtags" ? (fields.hashtags ?? []).join(" ") : (fields[key] ?? "");

export interface AiPostEditorProps {
  businessId: string;
  item: ContentItemResponse;
  /** Called with the saved post after Accept or Restore. */
  onSaved: (item: ContentItemResponse) => void;
}

/** "Ask AI to improve this post": propose, compare, accept / reject / edit, version history. */
export function AiPostEditor({ businessId, item, onSaved }: AiPostEditorProps) {
  const [instruction, setInstruction] = useState("");
  const [proposal, setProposal] = useState<AiEditProposalResponse | null>(null);
  const [draft, setDraft] = useState<PostFields | null>(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<"ask" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [usage, setUsage] = useState<{ remaining: number; limit: number } | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [versions, setVersions] = useState<ContentItemVersionResponse[] | null>(null);

  const posted = item.status === "posted";

  useEffect(() => {
    let alive = true;
    AgentsService.agentUsageApiV1AgentsUsageGet()
      .then((u) => alive && setUsage({ remaining: u.remaining, limit: u.limit }))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const ask = async (text: string) => {
    const parsed = aiEditInstructionSchema.safeParse(text);
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    setBusy("ask");
    setError(null);
    try {
      const result = await ContentService.aiEditItemApiV1BusinessesBusinessIdContentItemsItemIdAiEditPost({
        businessId,
        itemId: item.id,
        requestBody: { instruction: parsed.data },
      });
      setProposal(result);
      setDraft(result.after);
      setEditing(false);
      setUsage({ remaining: result.remaining_runs, limit: result.daily_limit });
    } catch (err) {
      setError(errorText(err, "The AI could not edit this post right now. Try again in a minute."));
    } finally {
      setBusy(null);
    }
  };

  const accept = async () => {
    if (!proposal || !draft) return;
    const fields: PostFields = editing ? { ...draft } : proposal.after;
    if (editing) {
      const parsed = postFieldsSchema.safeParse(fields);
      if (!parsed.success) {
        setError(parsed.error.issues[0].message);
        return;
      }
    }
    setBusy("save");
    setError(null);
    try {
      const saved = await ContentService.acceptItemVersionApiV1BusinessesBusinessIdContentItemsItemIdVersionsPost({
        businessId,
        itemId: item.id,
        requestBody: {
          fields,
          source: editing ? AcceptPostVersionRequest.source.USER : AcceptPostVersionRequest.source.AI,
          instruction,
        },
      });
      onSaved(saved);
      setProposal(null);
      setDraft(null);
      setInstruction("");
      setVersions(null);
    } catch (err) {
      setError(errorText(err, "Could not save. Your post is unchanged."));
    } finally {
      setBusy(null);
    }
  };

  const reject = () => {
    setProposal(null);
    setDraft(null);
    setEditing(false);
  };

  const openHistory = async () => {
    setHistoryOpen(true);
    try {
      setVersions(
        await ContentService.listItemVersionsApiV1BusinessesBusinessIdContentItemsItemIdVersionsGet({
          businessId,
          itemId: item.id,
        }),
      );
    } catch (err) {
      setError(errorText(err, "Could not load the version history."));
      setVersions([]);
    }
  };

  const restore = async (versionId: string) => {
    setBusy("save");
    setError(null);
    try {
      const saved = await ContentService.restoreItemVersionApiV1BusinessesBusinessIdContentItemsItemIdVersionsVersionIdRestorePost({
        businessId,
        itemId: item.id,
        versionId,
      });
      onSaved(saved);
      setHistoryOpen(false);
      setVersions(null);
    } catch (err) {
      setError(errorText(err, "Could not restore that version."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <section
      aria-labelledby="ai-editor-title"
      className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="ai-editor-title" className="flex items-center gap-2 text-base font-semibold text-[var(--color-fg)]">
          <Sparkles className="h-4 w-4 text-[var(--color-accent)]" /> Ask AI to improve this post
        </h2>
        <div className="flex items-center gap-3">
          {usage && (
            <span className="text-xs text-[var(--color-fg-muted)]">
              {usage.remaining} of {usage.limit} AI runs left today
            </span>
          )}
          <button
            type="button"
            onClick={openHistory}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-md)] px-2 text-sm font-medium text-[var(--color-accent)] hover:underline"
          >
            <History className="h-4 w-4" /> Version history
          </button>
        </div>
      </div>

      {posted ? (
        <p className="mt-3 text-sm text-[var(--color-fg-muted)]">This post is already published, so it can no longer be edited.</p>
      ) : (
        !proposal && (
          <div className="mt-3 space-y-3">
            <div className="flex flex-wrap gap-2">
              {CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={busy !== null}
                  onClick={() => {
                    setInstruction(chip);
                    void ask(chip);
                  }}
                  className="min-h-11 rounded-full border border-[var(--color-border)] px-3 text-sm text-[var(--color-fg)] hover:bg-[var(--color-surface-hover)] disabled:opacity-50"
                >
                  {chip}
                </button>
              ))}
            </div>
            <label htmlFor="ai-instruction" className="sr-only">
              Instruction for the AI
            </label>
            <div className="relative">
              <textarea
                id="ai-instruction"
                value={instruction}
                onChange={(e) => setInstruction(e.target.value)}
                maxLength={500}
                rows={2}
                placeholder='For example: "Add that we deliver in Lahore on Sundays"'
                className="w-full rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 pr-12 text-sm text-[var(--color-fg)]"
              />
              <div className="absolute right-2 bottom-2">
                <VoiceInputButton
                  onTranscript={(text) => {
                    setInstruction((prev) => (prev ? `${prev} ${text}` : text));
                  }}
                  className="scale-90"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => ask(instruction)}
              disabled={busy !== null}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-accent)] px-4 text-sm font-semibold text-[var(--color-fg-inverse)] disabled:opacity-60 sm:w-auto"
            >
              {busy === "ask" ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {busy === "ask" ? "Improving..." : "Improve"}
            </button>
          </div>
        )
      )}

      {error && (
        <p role="alert" className="mt-3 text-sm text-[var(--color-danger)]">
          {error}
        </p>
      )}

      {proposal && draft && (
        <div className="mt-4 space-y-4">
          {proposal.generated_by === "template" && (
            <p className="text-xs font-medium text-[var(--color-warning)]">
              Template edit (AI unavailable): only simple changes were made.
            </p>
          )}
          {(proposal.qa_notes ?? []).length > 0 && (
            <div className="rounded-[var(--radius-md)] border border-[var(--color-warning-border)] bg-[var(--color-warning-subtle)] px-3 py-2 text-xs text-[var(--color-fg)]">
              <p className="font-semibold">Hunar&apos;s checker changed the caption:</p>
              <ul className="list-disc pl-4">
                {(proposal.qa_notes ?? []).map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="space-y-3">
            {FIELD_LABELS.map(({ key, label }) => {
              const before = asText(proposal.before, key);
              const after = asText(proposal.after, key);
              return (
                <div key={key} className="grid gap-2 md:grid-cols-2">
                  <div className="rounded-[var(--radius-md)] bg-[var(--color-surface-sunken)] p-3">
                    <p className="text-xs font-semibold text-[var(--color-fg-muted)]">{label}: before</p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--color-fg)]">{before || "–"}</p>
                  </div>
                  <div className="rounded-[var(--radius-md)] border border-[var(--color-success-border)] p-3">
                    <p className="text-xs font-semibold text-[var(--color-success)]">{label}: after</p>
                    {editing ? (
                      <textarea
                        aria-label={`${label} (edit)`}
                        value={asText(draft, key)}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            [key]: key === "hashtags" ? e.target.value.split(/\s+/).filter(Boolean) : e.target.value,
                          })
                        }
                        rows={key === "caption" ? 6 : 2}
                        className="mt-1 w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] px-2 py-1 text-sm"
                      />
                    ) : (
                      <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--color-fg)]">
                        {after === before ? <span className="text-[var(--color-fg-muted)]">No change</span> : <Highlighted before={before} after={after} />}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={reject}
              disabled={busy !== null}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--color-border)] px-4 text-sm font-medium"
            >
              <X className="h-4 w-4" /> Reject
            </button>
            {!editing && (
              <button
                type="button"
                onClick={() => setEditing(true)}
                disabled={busy !== null}
                className="inline-flex min-h-11 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border)] px-4 text-sm font-medium"
              >
                Edit then accept
              </button>
            )}
            <button
              type="button"
              onClick={accept}
              disabled={busy !== null}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[var(--radius-md)] bg-[var(--color-accent)] px-4 text-sm font-semibold text-[var(--color-fg-inverse)] disabled:opacity-60"
            >
              <Check className="h-4 w-4" /> {editing ? "Save my version" : "Accept"}
            </button>
          </div>
        </div>
      )}

      {historyOpen && (
        <div role="dialog" aria-modal="true" aria-labelledby="history-title" className="fixed inset-0 z-50 flex justify-end bg-black/40">
          <div className="flex h-full w-full max-w-md flex-col bg-[var(--color-surface)] shadow-lg">
            <div className="flex items-center justify-between border-b border-[var(--color-border)] px-4 py-3">
              <h3 id="history-title" className="text-base font-semibold">Version history</h3>
              <button type="button" aria-label="Close" onClick={() => setHistoryOpen(false)} className="grid h-11 w-11 place-items-center rounded-full">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {versions === null && <p className="text-sm text-[var(--color-fg-muted)]">Loading...</p>}
              {versions?.length === 0 && (
                <p className="text-sm text-[var(--color-fg-muted)]">No saved versions yet. Accepting an AI edit keeps the original here.</p>
              )}
              {versions?.map((v, index) => (
                <div key={v.id} className={cn("rounded-[var(--radius-md)] border border-[var(--color-border)] p-3", index === 0 && "border-[var(--color-accent)]")}>
                  <p className="text-xs text-[var(--color-fg-muted)]">
                    {new Date(v.created_at).toLocaleString("en-PK", { dateStyle: "medium", timeStyle: "short" })} ·{" "}
                    {v.source === "ai" ? "AI edit" : "Your edit"}
                    {index === 0 && " · current"}
                  </p>
                  {v.instruction && <p className="mt-1 text-xs font-medium">{v.instruction}</p>}
                  <p className="mt-1 line-clamp-3 text-sm">{String(v.fields_json.caption ?? "")}</p>
                  {index > 0 && !posted && (
                    <button
                      type="button"
                      onClick={() => restore(v.id)}
                      disabled={busy !== null}
                      className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-[var(--color-accent)]"
                    >
                      <RotateCcw className="h-4 w-4" /> Restore
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
