"""Per-user daily agent budget and the persisted kill switch (PRD §36.18, v3 P0.14).

Checked by run_agent before every run. Both values come from the settings table, so a
change by the Super Admin survives a restart and applies to every API instance.
"""

import uuid
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.config import agent_config
from app.models.agent import AgentRun
from app.models.settings import Setting
from app.models.user import User

PAKISTAN = ZoneInfo("Asia/Karachi")

# Runs she starts on purpose count against her budget. The onboarding conversation (one run per
# message), research done as part of building the outline, and the brief a mentor opens are not
# hers to ration, so they are not counted.
METERED_WORKFLOWS = frozenset(
    {
        "validation",
        "pricing",
        "launch_plan",
        "content_strategy",
        "content_writing",
        "weekly_review",
        "guide",
        "post_editor",
        "vision_metrics",
    }
)
DEFAULT_DAILY_LIMIT = 5


class DailyLimitReachedError(Exception):
    """The user has used today's agent runs."""

    def __init__(self, limit: int, resets_at: datetime) -> None:
        self.limit = limit
        self.resets_at = resets_at
        super().__init__(
            f"You have used today's {limit} AI runs. They reset at midnight Pakistan time."
        )


async def _setting(db: AsyncSession, key: str) -> object | None:
    row = await db.get(Setting, key)
    return None if row is None else row.value


async def kill_switch_active(db: AsyncSession) -> bool:
    stored = await _setting(db, "agent_kill_switch")
    return bool(stored) if stored is not None else agent_config.kill_switch


def _today_window(now: datetime) -> tuple[datetime, datetime]:
    local_midnight = now.astimezone(PAKISTAN).replace(hour=0, minute=0, second=0, microsecond=0)
    start = local_midnight.astimezone(UTC)
    return start, start + timedelta(days=1)


async def runs_used_today(db: AsyncSession, user_id: uuid.UUID, now: datetime) -> int:
    start, _ = _today_window(now)
    stmt = select(func.count(AgentRun.id)).where(
        AgentRun.user_id == user_id,
        AgentRun.workflow.in_(METERED_WORKFLOWS),
        AgentRun.status != "blocked",
        AgentRun.created_at >= start,
    )
    return int((await db.execute(stmt)).scalar() or 0)


async def daily_limit(db: AsyncSession) -> int:
    stored = await _setting(db, "agent_per_user_daily_limit")
    try:
        return int(stored) if stored is not None else DEFAULT_DAILY_LIMIT  # type: ignore[call-overload]
    except (TypeError, ValueError):
        return DEFAULT_DAILY_LIMIT


async def check_daily_budget(db: AsyncSession, user_id: uuid.UUID | None, workflow: str) -> None:
    """Raise DailyLimitReachedError when this run would exceed her daily budget."""
    if user_id is None or workflow not in METERED_WORKFLOWS:
        return
    user = await db.get(User, user_id)
    if user is not None and user.role == "super_admin":
        return
    now = datetime.now(UTC)
    limit = await daily_limit(db)
    if await runs_used_today(db, user_id, now) >= limit:
        raise DailyLimitReachedError(limit, _today_window(now)[1])


async def remaining_runs(db: AsyncSession, user_id: uuid.UUID) -> tuple[int, int]:
    """(remaining, limit) for the UI."""
    limit = await daily_limit(db)
    used = await runs_used_today(db, user_id, datetime.now(UTC))
    return max(limit - used, 0), limit
