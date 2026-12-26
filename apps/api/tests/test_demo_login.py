"""One-click demo sign-in (login page "Try as ..." buttons)."""

import uuid
from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import HTTPException
from httpx import ASGITransport, AsyncClient

from app.core.database import get_db
from app.main import app
from app.models.user import User


def _user(role: str, email: str, **extra: object) -> User:
    return User(
        id=uuid.uuid4(),
        email=email,
        name="Demo",
        password_hash="unused",
        role=role,
        status="active",
        language="roman_ur",
        created_at=datetime.now(UTC),
        **extra,
    )


def _db_returning(user: User | None) -> AsyncMock:
    db = AsyncMock()
    db.add = MagicMock()
    result = MagicMock()
    result.scalar_one_or_none.return_value = user
    db.execute.return_value = result
    return db


async def _post(db: AsyncMock, role: str, *, flag_on: bool = True):  # type: ignore[no-untyped-def]
    async def override_get_db() -> AsyncMock:
        return db

    gate = (
        AsyncMock()
        if flag_on
        else AsyncMock(
            side_effect=HTTPException(status_code=403, detail="Demo sign-in is switched off")
        )
    )
    app.dependency_overrides[get_db] = override_get_db
    try:
        with (
            patch("app.routes.auth.ensure_enabled", new=gate),
            patch("app.services.auth.record_audit_log", new=AsyncMock()) as audit,
        ):
            async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
                res = await c.post("/api/v1/auth/demo-login", json={"role": role})
        return res, audit
    finally:
        app.dependency_overrides.pop(get_db, None)


@pytest.mark.asyncio
async def test_demo_entrepreneur_signs_in_without_a_password() -> None:
    db = _db_returning(_user("entrepreneur", "fatima@hunar.pk"))
    res, audit = await _post(db, "entrepreneur")

    assert res.status_code == 200, res.text
    body = res.json()
    assert body["access_token"]
    assert body["user"]["role"] == "entrepreneur"
    assert "refresh_token" in res.cookies
    assert audit.await_args.kwargs["action"] == "auth.demo_login"


@pytest.mark.asyncio
async def test_demo_works_even_if_the_account_was_locked_by_bad_passwords() -> None:
    locked = _user(
        "mentor",
        "ayesha.mentor@hunar.pk",
        failed_login_count=5,
        locked_until=datetime.now(UTC) + timedelta(minutes=10),
    )
    res, _ = await _post(_db_returning(locked), "mentor")
    assert res.status_code == 200, res.text
    assert res.json()["user"]["role"] == "mentor"


@pytest.mark.asyncio
async def test_there_is_no_admin_demo() -> None:
    res, _ = await _post(_db_returning(None), "super_admin")
    assert res.status_code == 422


@pytest.mark.asyncio
async def test_demo_refused_when_flag_is_off() -> None:
    res, _ = await _post(
        _db_returning(_user("entrepreneur", "fatima@hunar.pk")), "entrepreneur", flag_on=False
    )
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_demo_refuses_a_configured_account_with_another_role() -> None:
    # If the demo email were ever pointed at an admin, the demo must not sign anyone in as it.
    res, _ = await _post(_db_returning(_user("super_admin", "fatima@hunar.pk")), "entrepreneur")
    assert res.status_code == 404
