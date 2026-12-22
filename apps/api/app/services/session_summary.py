"""Session Summary Agent for mentoring sessions (PRD §5 F-027, Hunar v3 Phase 4).

Extracts 3 to 5 actionable tasks for the entrepreneur from the mentor's session notes.
Follows strict architectural standards:
- Rule-based fallback when the LLM is unavailable, unconfigured or fails.
- Runs through run_traced, so spans land in `agent_steps` under an agent run.
"""

import logging
import re
import uuid
from typing import Any

from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.config import PLACEHOLDER_KEYS, agent_config
from app.agents.llm import get_model
from app.agents.runner import KillSwitchActiveError, run_traced
from app.agents.source import mark_template

logger = logging.getLogger(__name__)


def extract_action_items_rule_based(session_notes: str) -> list[dict[str, Any]]:
    """Deterministic rule-based parser that extracts 3 to 5 actionable tasks from session notes."""
    raw_lines = [line.strip() for line in session_notes.splitlines() if line.strip()]
    extracted: list[str] = []

    # 1. Look for explicit bullet points or numbered lists
    for line in raw_lines:
        cleaned = re.sub(r"^(\*|-|•|\d+[\.)])\s*", "", line).strip()
        # Look for action indicators
        action_match = re.search(
            r"^(action|todo|next step|task|recommendation|advice):\s*(.*)",
            cleaned,
            re.IGNORECASE,
        )
        if action_match:
            candidate = action_match.group(2).strip()
            if candidate and len(candidate) > 5:
                extracted.append(candidate)
        elif len(cleaned) > 10 and not cleaned.endswith(":"):
            # Check if line starts with an imperative verb or action phrase
            if any(
                line.startswith(prefix) for prefix in ("-", "*", "•", "1.", "2.", "3.", "4.", "5.")
            ):
                extracted.append(cleaned)

    # 2. If fewer than 3 found, extract distinct sentences
    if len(extracted) < 3:
        sentences = re.split(r"[.!?]\s+", session_notes)
        for s in sentences:
            s_clean = s.strip()
            if len(s_clean) > 15 and s_clean not in extracted:
                extracted.append(s_clean)
            if len(extracted) >= 5:
                break

    # 3. Fallback defaults tailored to Pakistani home businesses if notes were too short
    fallbacks = [
        "Review product pricing and calculate target profit margins",
        "Create 3 product showcase posts with clear pricing in PKR",
        "Set up WhatsApp Business quick replies for customer inquiries",
        "Gather feedback from 5 past or potential customers",
    ]
    for fb in fallbacks:
        if len(extracted) >= 3:
            break
        if fb not in extracted:
            extracted.append(fb)

    # Constrain to 3 to 5 items
    selected = extracted[:5]
    if len(selected) < 3:
        selected.extend(fallbacks[: (3 - len(selected))])

    return [
        {
            "id": f"task-{idx + 1}",
            "title": item[:100],
            "description": (
                f"Suggested starter step (not from your session notes): {item}"
                if item in fallbacks
                else f"Next step from mentor session notes: {item}"
            ),
            "status": "pending",
        }
        for idx, item in enumerate(selected)
    ]


class _ActionItem(BaseModel):
    title: str = Field(description="Short task title, at most 100 characters")
    description: str = Field(description="The concrete action, in one or two sentences")


class _SessionSummary(BaseModel):
    action_items: list[_ActionItem] = Field(description="3 to 5 tasks taken from the notes")


SUMMARY_INSTRUCTIONS = (
    "You are the Hunar Session Summary Agent for Pakistani women running home businesses. "
    "From the mentor's notes, extract 3 to 5 concrete, high-impact tasks for the "
    "entrepreneur. Use only what the notes say; do not invent numbers, promises or advice "
    "the mentor did not give."
)


def _llm_available() -> bool:
    return any(
        key not in PLACEHOLDER_KEYS
        for key in (agent_config.openrouter_api_key, agent_config.gemini_api_key)
    )


async def run_session_summary_agent(
    db: AsyncSession,
    *,
    booking_id: uuid.UUID,
    session_notes: str,
    user_id: uuid.UUID | None = None,
) -> tuple[list[dict[str, Any]], str]:
    """Extract action items, as a traced agent run (agent_steps, Agent Explorer).

    Returns the items and "SessionSummaryAgent" when the LLM wrote them, or
    "rule_fallback" when the rule-based parser did.
    """
    if not _llm_available():
        return extract_action_items_rule_based(session_notes), "rule_fallback"

    async def _execute() -> list[dict[str, Any]]:
        from agents import Agent, Runner

        agent = Agent(
            name="SessionSummaryAgent",
            instructions=SUMMARY_INSTRUCTIONS,
            model=get_model(),
            output_type=_SessionSummary,
        )
        try:
            result = await Runner.run(agent, f"Session notes:\n{session_notes}")
            output = result.final_output
            if isinstance(output, _SessionSummary) and len(output.action_items) >= 3:
                return [
                    {
                        "id": f"task-{i + 1}",
                        "title": item.title.strip()[:100],
                        "description": item.description.strip(),
                        "status": "pending",
                    }
                    for i, item in enumerate(output.action_items[:5])
                ]
        except Exception:
            logger.warning(
                "SessionSummaryAgent LLM call failed; using rule fallback", exc_info=True
            )
        mark_template()
        return extract_action_items_rule_based(session_notes)

    try:
        items, generated_by = await run_traced(
            db,
            workflow="session_summary",
            user_id=user_id,
            business_id=None,
            execute_fn=_execute,
            input_summary=f"Session notes for booking {booking_id}",
        )
    except KillSwitchActiveError:
        return extract_action_items_rule_based(session_notes), "rule_fallback"
    return items, ("SessionSummaryAgent" if generated_by == "ai" else "rule_fallback")
