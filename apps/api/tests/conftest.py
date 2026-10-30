"""Shared test setup: never let a developer's real API keys leak into the test run."""

import pytest

from app.core.config import settings


@pytest.fixture(autouse=True)
def _no_live_llm_or_search_keys(monkeypatch: pytest.MonkeyPatch) -> None:
    """A local .env with real keys must not turn unit tests into live LLM/search calls."""
    monkeypatch.setattr(settings, "OPENROUTER_API_KEY", "")
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "")
    monkeypatch.setattr(settings, "TAVILY_API_KEY", "")


@pytest.fixture(autouse=True)
def _agent_budget_off(request: pytest.FixtureRequest, monkeypatch: pytest.MonkeyPatch) -> None:
    """Service tests use mocked sessions that cannot answer the settings/usage queries; the
    budget and kill switch have their own tests, which opt back in with @pytest.mark.real_budget."""
    if request.node.get_closest_marker("real_budget"):
        return

    async def _no_kill_switch(db: object) -> bool:
        from app.agents.config import agent_config

        return agent_config.kill_switch

    async def _no_budget(db: object, user_id: object, workflow: str) -> None:
        return None

    monkeypatch.setattr("app.agents.runner.kill_switch_active", _no_kill_switch)
    monkeypatch.setattr("app.agents.runner.check_daily_budget", _no_budget)
