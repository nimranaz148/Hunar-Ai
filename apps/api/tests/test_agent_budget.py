"""Daily agent budget, persisted kill switch and feature flags on the API (v3 P0.14)."""

import uuid
from collections.abc import AsyncGenerator
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import HTTPException
from httpx import ASGITransport, AsyncClient

from app.agents.budget import DailyLimitReachedError, check_daily_budget
from app.agents.runner import KillSwitchActiveError, run_agent
from app.core.database import get_db
from app.main import app
from app.models.feature_flag import FeatureFlag
from app.models.settings import Setting
from app.models.user import User
from app.services.feature_flags import ensure_enabled


def _db(
    *,
    used_today: int,
    limit: int | None = 5,
    kill_switch: bool | None = None,
    role: str = "entrepreneur",
) -> AsyncMock:
    rows: dict[tuple[type, Any], Any] = {}
    if limit is not None:
        rows[(Setting, "agent_per_user_daily_limit")] = Setting(
            key="agent_per_user_daily_limit", value=limit
        )
    if kill_switch is not None:
        rows[(Setting, "agent_kill_switch")] = Setting(key="agent_kill_switch", value=kill_switch)

    async def get(model: type, key: Any) -> Any:
        if model is User:
            return User(id=key, email="u@hunar.pk", name="U", role=role)
        return rows.get((model, key))

    db = AsyncMock()
    db.get = AsyncMock(side_effect=get)
    db.add = MagicMock()
    count = MagicMock()
    count.scalar.return_value = used_today
    db.execute = AsyncMock(return_value=count)
    return db


@pytest.mark.real_budget
@pytest.mark.asyncio
async def test_sixth_metered_run_of_the_day_is_refused() -> None:
    with pytest.raises(DailyLimitReachedError) as exc:
        await check_daily_budget(_db(used_today=5), uuid.uuid4(), "validation")
    assert exc.value.limit == 5


@pytest.mark.real_budget
@pytest.mark.asyncio
async def test_runs_under_the_limit_and_unmetered_runs_pass() -> None:
    await check_daily_budget(_db(used_today=4), uuid.uuid4(), "launch_plan")
    # One run per onboarding message: never rationed.
    await check_daily_budget(_db(used_today=50), uuid.uuid4(), "onboarding")


@pytest.mark.real_budget
@pytest.mark.asyncio
async def test_admin_raising_the_limit_takes_effect() -> None:
    await check_daily_budget(_db(used_today=5, limit=10), uuid.uuid4(), "pricing")


@pytest.mark.real_budget
@pytest.mark.asyncio
async def test_super_admin_is_not_rationed() -> None:
    await check_daily_budget(_db(used_today=99, role="super_admin"), uuid.uuid4(), "guide")


@pytest.mark.real_budget
@pytest.mark.asyncio
async def test_kill_switch_stored_in_settings_blocks_runs_after_a_restart() -> None:
    db = _db(used_today=0, kill_switch=True)
    work = AsyncMock(return_value="never")

    with (
        patch("app.agents.runner.record_audit_log", new_callable=AsyncMock),
        pytest.raises(KillSwitchActiveError),
    ):
        await run_agent(db, "validation", uuid.uuid4(), None, work)

    work.assert_not_called()


@pytest.mark.real_budget
@pytest.mark.asyncio
async def test_limit_reached_is_a_429_with_a_plain_message() -> None:
    db = _db(used_today=5)

    async def override_get_db() -> AsyncGenerator[Any, None]:
        yield db

    async def boom() -> None:
        await check_daily_budget(db, uuid.uuid4(), "validation")

    app.dependency_overrides[get_db] = override_get_db
    route_path = "/__test_budget"
    app.add_api_route(route_path, boom, methods=["GET"])
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            response = await client.get(route_path)
    finally:
        app.router.routes = [
            r for r in app.router.routes if getattr(r, "path", None) != route_path
        ]
        app.dependency_overrides.clear()

    assert response.status_code == 429
    assert "today's 5 AI runs" in response.json()["detail"]
    assert response.headers["X-Daily-Limit"] == "5"


@pytest.mark.asyncio
async def test_switched_off_feature_is_refused() -> None:
    db = AsyncMock()
    db.get = AsyncMock(return_value=FeatureFlag(key="weekly_coach_agent", is_enabled=False))

    with pytest.raises(HTTPException) as exc:
        await ensure_enabled(db, "weekly_coach_agent", "Weekly coaching")

    assert exc.value.status_code == 403
    assert "switched off" in exc.value.detail


@pytest.mark.asyncio
async def test_flag_without_a_row_counts_as_on() -> None:
    db = AsyncMock()
    db.get = AsyncMock(return_value=None)
    await ensure_enabled(db, "brand_new_flag", "Something new")
