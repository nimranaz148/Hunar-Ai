import { z } from "zod";

export const aiEditInstructionSchema = z
  .string()
  .trim()
  .min(2, "Tell the AI what to change, for example \"make it shorter\".")
  .max(500, "Keep the instruction under 500 characters.");

/** Fields the user may edit by hand before accepting a proposal. */
export const postFieldsSchema = z.object({
  hook: z.string().trim().min(1, "The hook cannot be empty.").max(500),
  caption: z.string().trim().min(1, "The caption cannot be empty.").max(5000),
  cta: z.string().max(500),
  hashtags: z.array(z.string()).max(30, "Use at most 30 hashtags."),
});
