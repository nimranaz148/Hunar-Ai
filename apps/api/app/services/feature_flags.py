"""Runtime feature-flag checks (v3 P0.14).

Flags are rows in feature_flags, toggled by the Super Admin. A flag with no row counts as
enabled, so adding a new flag never switches a working feature off by accident.
"""

from collections.abc import Awaitable, Callable

from fastapi import Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models.feature_flag import FeatureFlag


async def is_enabled(db: AsyncSession, key: str) -> bool:
    flag = await db.get(FeatureFlag, key)
    return True if flag is None else bool(flag.is_enabled)


async def ensure_enabled(db: AsyncSession, key: str, what: str) -> None:
    """403 with a plain message when the Super Admin has switched this feature off."""
    if not await is_enabled(db, key):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"{what} is switched off by the Hunar admin right now.",
        )


def require_feature(key: str, what: str) -> Callable[..., Awaitable[None]]:
    """Route dependency form of ensure_enabled."""

    async def _check(db: AsyncSession = Depends(get_db)) -> None:
        await ensure_enabled(db, key, what)

    return _check
