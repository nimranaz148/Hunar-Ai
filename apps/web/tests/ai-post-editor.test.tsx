import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { AiPostEditor, changedWords } from "@/components/content/AiPostEditor";
import { AgentsService, ApiError, ContentService, type ContentItemResponse } from "@/lib/api";

const item = {
  id: "item-1",
  calendar_id: "cal-1",
  day: 3,
  date: "2026-11-03",
  format: "reel",
  pillar: "product_showcase",
  goal: "awareness",
  hook: "Glazed mugs are here",
  caption: "Aaj hum ne naye glazed mugs banaye. Har mug haath se paint hota hai.",
  cta: "DM 'ORDER'",
  hashtags: ["#ceramicspk"],
  status: "draft",
} as ContentItemResponse;

const before = { hook: item.hook, caption: item.caption, cta: item.cta ?? "", hashtags: item.hashtags ?? [] };
const after = { ...before, caption: "Naye glazed mugs, haath se paint kiye hue." };

beforeEach(() => {
  vi.spyOn(AgentsService, "agentUsageApiV1AgentsUsageGet").mockResolvedValue({ remaining: 4, limit: 5 });
});

afterEach(() => {
  vi.restoreAllMocks();
});

const propose = () =>
  vi.spyOn(ContentService, "aiEditItemApiV1BusinessesBusinessIdContentItemsItemIdAiEditPost").mockResolvedValue({
    before,
    after,
    qa_notes: [],
    generated_by: "ai",
    remaining_runs: 3,
    daily_limit: 5,
  } as never);

describe("AI post editor (v3 P1)", () => {
  it("shows before and after for a chip, then saves only on Accept", async () => {
    const ask = propose();
    const accept = vi
      .spyOn(ContentService, "acceptItemVersionApiV1BusinessesBusinessIdContentItemsItemIdVersionsPost")
      .mockResolvedValue({ ...item, caption: after.caption } as never);
    const onSaved = vi.fn();
    render(<AiPostEditor businessId="biz-1" item={item} onSaved={onSaved} />);

    expect(await screen.findByText("4 of 5 AI runs left today")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Shorter" }));

    expect(await screen.findByText("Caption: after")).toBeInTheDocument();
    expect(ask.mock.calls[0][0]).toMatchObject({ businessId: "biz-1", itemId: "item-1", requestBody: { instruction: "Shorter" } });
    expect(screen.getByText("3 of 5 AI runs left today")).toBeInTheDocument();
    expect(accept).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Accept" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(accept.mock.calls[0][0].requestBody).toMatchObject({ fields: after, source: "ai", instruction: "Shorter" });
  });

  it("Reject leaves the post unchanged and saves nothing", async () => {
    propose();
    const accept = vi.spyOn(ContentService, "acceptItemVersionApiV1BusinessesBusinessIdContentItemsItemIdVersionsPost");
    const onSaved = vi.fn();
    render(<AiPostEditor businessId="biz-1" item={item} onSaved={onSaved} />);

    fireEvent.click(screen.getByRole("button", { name: "Friendlier" }));
    fireEvent.click(await screen.findByRole("button", { name: /reject/i }));

    expect(screen.queryByText("Caption: after")).not.toBeInTheDocument();
    expect(accept).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("Edit then accept saves her own version", async () => {
    propose();
    const accept = vi
      .spyOn(ContentService, "acceptItemVersionApiV1BusinessesBusinessIdContentItemsItemIdVersionsPost")
      .mockResolvedValue(item as never);
    render(<AiPostEditor businessId="biz-1" item={item} onSaved={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "Shorter" }));
    fireEvent.click(await screen.findByRole("button", { name: "Edit then accept" }));
    fireEvent.change(screen.getByLabelText("Caption (edit)"), { target: { value: "Meri apni caption." } });
    fireEvent.click(screen.getByRole("button", { name: "Save my version" }));

    await waitFor(() => expect(accept).toHaveBeenCalled());
    expect(accept.mock.calls[0][0].requestBody).toMatchObject({ source: "user", fields: { caption: "Meri apni caption." } });
  });

  it("shows the server's message when the daily limit is reached", async () => {
    vi.spyOn(ContentService, "aiEditItemApiV1BusinessesBusinessIdContentItemsItemIdAiEditPost").mockRejectedValue(
      new ApiError(
        { method: "POST", url: "" },
        { url: "", ok: false, status: 429, statusText: "Too Many Requests", body: { detail: "You have used today's 5 AI runs." } },
        "Too Many Requests",
      ),
    );
    render(<AiPostEditor businessId="biz-1" item={item} onSaved={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "Shorter" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("You have used today's 5 AI runs.");
  });

  it("restores an older version from the history drawer", async () => {
    vi.spyOn(ContentService, "listItemVersionsApiV1BusinessesBusinessIdContentItemsItemIdVersionsGet").mockResolvedValue([
      { id: "v2", content_item_id: "item-1", fields_json: after, source: "ai", instruction: "Shorter", created_at: "2026-11-02T10:00:00Z" },
      { id: "v1", content_item_id: "item-1", fields_json: before, source: "user", instruction: "Original", created_at: "2026-11-01T10:00:00Z" },
    ] as never);
    const restore = vi
      .spyOn(ContentService, "restoreItemVersionApiV1BusinessesBusinessIdContentItemsItemIdVersionsVersionIdRestorePost")
      .mockResolvedValue(item as never);
    const onSaved = vi.fn();
    render(<AiPostEditor businessId="biz-1" item={item} onSaved={onSaved} />);

    fireEvent.click(screen.getByRole("button", { name: /version history/i }));
    fireEvent.click(await screen.findByRole("button", { name: /restore/i }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(restore.mock.calls[0][0]).toMatchObject({ versionId: "v1" });
  });

  it("asks for an instruction before calling the AI", async () => {
    const ask = propose();
    render(<AiPostEditor businessId="biz-1" item={item} onSaved={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "Improve" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/tell the ai what to change/i);
    expect(ask).not.toHaveBeenCalled();
  });

  it("marks only new words as changed", () => {
    const parts = changedWords("make it pop", "make it shine").filter((p) => p.changed);
    expect(parts.map((p) => p.word)).toEqual(["shine"]);
  });
});
