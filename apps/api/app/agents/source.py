"""Who produced an agent result: the LLM ("ai") or a rule-based fallback ("template").

run_agent opens a tracker for each run. The model wrapper notes every answered LLM call, and
each agent's fallback branch calls mark_template(). The record the run produces then stores
`generated_by`, so the UI can badge template drafts instead of passing them off as AI work.
"""

from contextvars import ContextVar
from dataclasses import dataclass
from typing import Literal

GeneratedBy = Literal["ai", "template"]


@dataclass
class RunSource:
    llm_answers: int = 0
    used_template: bool = False

    @property
    def generated_by(self) -> GeneratedBy:
        return "template" if self.used_template or self.llm_answers == 0 else "ai"


_current: ContextVar[RunSource | None] = ContextVar("agent_run_source", default=None)


def start_tracking() -> RunSource:
    """Begin a fresh tracker for this run (child asyncio tasks share it)."""
    source = RunSource()
    _current.set(source)
    return source


def note_llm_answer() -> None:
    source = _current.get()
    if source is not None:
        source.llm_answers += 1


def mark_template() -> None:
    """Call from every branch that returns rule-based output instead of the LLM's."""
    source = _current.get()
    if source is not None:
        source.used_template = True
