import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { TemplateDraftNotice } from "@/components/agents/TemplateDraftNotice";

describe("Template draft notice (v3 P0.3)", () => {
  it("labels template output and regenerates on request", async () => {
    const regenerate = vi.fn().mockResolvedValue(undefined);
    render(<TemplateDraftNotice generatedBy="template" onRegenerate={regenerate} />);

    expect(screen.getByText("Template draft (AI unavailable)")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /regenerate with ai/i }));
    await waitFor(() => expect(regenerate).toHaveBeenCalledTimes(1));
  });

  it("says so when the AI is still unavailable", async () => {
    render(<TemplateDraftNotice generatedBy="template" onRegenerate={vi.fn().mockRejectedValue(new Error("503"))} />);

    fireEvent.click(screen.getByRole("button", { name: /regenerate with ai/i }));
    expect(await screen.findByText(/still unavailable/i)).toBeInTheDocument();
  });

  it("shows nothing for AI output or records made before v3", () => {
    const { container, rerender } = render(<TemplateDraftNotice generatedBy="ai" />);
    expect(container).toBeEmptyDOMElement();
    rerender(<TemplateDraftNotice generatedBy={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("hides the button when regenerating is not allowed", () => {
    render(<TemplateDraftNotice generatedBy="template" />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
