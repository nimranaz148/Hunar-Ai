"""PostEditor agent: improves one post from a free-text instruction (v3 P1.3).

It proposes; it never saves. The service runs the result through Content QA and the user
accepts or rejects it. Without a working LLM, a rule-based editor handles the simple asks
(shorter, new call to action, new hashtags) and the result is labelled a template edit.
"""

import re
from typing import Any

from agents import Agent
from pydantic import BaseModel, Field

from app.agents.llm import get_model, llm_available, run_structured
from app.agents.source import mark_template

EDITABLE_FIELDS = ("hook", "caption", "cta", "hashtags", "image_prompt")


class ImagePrompt(BaseModel):
    subject: str
    style: str
    composition: str


class EditedPost(BaseModel):
    hook: str = Field(description="First line, max 90 chars.")
    caption: str
    cta: str
    hashtags: list[str] = Field(description="5-8 hashtags, each starting with '#'.")
    image_prompt: ImagePrompt | None = Field(
        default=None, description="Only when the instruction is about the image."
    )


POST_EDITOR_PROMPT = """You are Hunar's Post Editor for a Pakistani home business.
You get one social media post, the business profile, the post's pillar and weekly theme, and an
instruction from the owner. Apply the instruction and change nothing else:
- Keep the post's format, pillar and goal unless the instruction asks otherwise.
- Keep her tone and languages (Roman Urdu and/or English, as in the original).
- Never invent prices, discounts, reviews, customer counts, medical or income claims,
  or guaranteed results. If the instruction asks for one, leave it out.
- Return every field. Copy unchanged fields exactly as they were.
- Only return image_prompt when the instruction is about the image.
Make the change clearly visible: "shorter" means cut the caption to at most half its length
while keeping the main idea and the call to action; "more urgent", "friendlier" and similar
changes should rewrite the wording, not swap one word."""


def build_post_editor_agent() -> Agent:
    return Agent(
        name="PostEditor",
        instructions=POST_EDITOR_PROMPT,
        model=get_model(),
        output_type=EditedPost,
    )


def _shorten(text: str, max_sentences: int = 2) -> str:
    sentences = [s for s in re.split(r"(?<=[.!?])\s+", text.strip()) if s]
    if len(sentences) > max_sentences:
        return " ".join(sentences[:max_sentences])
    words = text.split()
    return " ".join(words[: max(8, len(words) // 2)]) if len(words) > 16 else text


def rule_based_edit(post: dict[str, Any], instruction: str, context: dict[str, Any]) -> EditedPost:
    """Simple, predictable edits for when the AI is unavailable."""
    text = instruction.lower()
    edited = EditedPost(
        hook=post.get("hook") or "",
        caption=post.get("caption") or "",
        cta=post.get("cta") or "",
        hashtags=list(post.get("hashtags") or []),
    )
    if "short" in text or "chhot" in text:
        edited.caption = _shorten(edited.caption)
    if "cta" in text or "call to action" in text:
        edited.cta = "WhatsApp par message karein ya DM mein 'ORDER' likhein."
    if "hashtag" in text:
        niche = str(context.get("niche") or "business").replace(" ", "").lower()
        city = str(context.get("city") or "pakistan").replace(" ", "").lower()
        edited.hashtags = [f"#{niche}pk", f"#{city}", "#madeinpakistan", "#supportlocalpk"]
    return edited


async def run_post_editor(
    post: dict[str, Any], instruction: str, context: dict[str, Any]
) -> EditedPost:
    """Return the edited post. Falls back to rule_based_edit (marked template) on any failure."""
    if llm_available():
        prompt = f"Business profile:\n{context}\n\nPost:\n{post}\n\nInstruction:\n{instruction}"
        out = await run_structured(build_post_editor_agent(), prompt, EditedPost)
        if out is not None:
            return out
    mark_template()
    return rule_based_edit(post, instruction, context)
