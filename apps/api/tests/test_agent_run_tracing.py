"""Every agent run is traced into agent_steps and labelled ai/template (v3 P0.3, P0.15)."""

from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from agents.tracing import custom_span

from app.agents.runner import run_agent, run_traced
from app.agents.source import mark_template, note_llm_answer
from app.models.agent import AgentRun, AgentStep


def _mock_db() -> tuple[AsyncMock, list[object]]:
    added: list[object] = []
    db = AsyncMock()
    db.add = MagicMock(side_effect=added.append)
    return db, added


@pytest.mark.asyncio
async def test_spans_inside_a_run_are_saved_under_the_runs_trace_id() -> None:
    db, added = _mock_db()

    async def work() -> str:
        with custom_span("researcher_tool_call", data={"query": "home bakery Lahore"}):
            pass
        return "done"

    with patch("app.agents.runner.record_audit_log", new_callable=AsyncMock):
        run = await run_agent(db, "validation", None, None, work)

    steps = [obj for obj in added if isinstance(obj, AgentStep)]
    assert run.status == "succeeded"
    assert len(steps) == 1
    assert steps[0].trace_id == run.trace_id
    assert steps[0].data is not None
    assert steps[0].data["name"] == "researcher_tool_call"


@pytest.mark.asyncio
async def test_spans_are_saved_when_the_run_fails() -> None:
    db, added = _mock_db()

    async def work() -> str:
        with custom_span("before_crash"):
            pass
        raise RuntimeError("provider down")

    with (
        patch("app.agents.runner.record_audit_log", new_callable=AsyncMock),
        pytest.raises(RuntimeError),
    ):
        await run_agent(db, "launch_plan", None, None, work)

    runs = [obj for obj in added if isinstance(obj, AgentRun)]
    steps = [obj for obj in added if isinstance(obj, AgentStep)]
    assert runs[0].status == "failed"
    assert [s.trace_id for s in steps] == [runs[0].trace_id]


@pytest.mark.asyncio
async def test_run_traced_labels_llm_output_ai() -> None:
    db, _ = _mock_db()

    async def work() -> str:
        note_llm_answer()
        return "report"

    with patch("app.agents.runner.record_audit_log", new_callable=AsyncMock):
        result, generated_by = await run_traced(db, "validation", None, None, work)

    assert (result, generated_by) == ("report", "ai")


@pytest.mark.asyncio
async def test_run_traced_labels_rule_fallback_template() -> None:
    db, _ = _mock_db()

    async def answered_then_fell_back() -> str:
        note_llm_answer()  # the model answered, but its output was unusable
        mark_template()
        return "rule report"

    async def no_llm_at_all() -> str:
        return "rule report"

    with patch("app.agents.runner.record_audit_log", new_callable=AsyncMock):
        _, first = await run_traced(db, "validation", None, None, answered_then_fell_back)
        _, second = await run_traced(db, "validation", None, None, no_llm_at_all)

    assert first == "template"
    assert second == "template"
