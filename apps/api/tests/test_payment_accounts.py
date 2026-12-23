"""Manual payment accounts come from System Settings, never placeholders (2026-12-22)."""

import uuid
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from app.schemas.admin import SettingsResponse, UpdateSettingsRequest
from app.schemas.booking import BookingCreateRequest
from app.services.booking import create_booking, get_payment_accounts


def _settings(**payment: str) -> SettingsResponse:
    return SettingsResponse(**payment)


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("payment", "configured"),
    [
        ({}, False),
        ({"payment_jazzcash_number": "0300-1234567"}, False),  # no account title
        ({"payment_account_title": "Hunar", "payment_bank_name": "Meezan Bank"}, False),
        ({"payment_account_title": "Hunar", "payment_jazzcash_number": "0300-1234567"}, True),
        (
            {
                "payment_account_title": "Hunar",
                "payment_bank_name": "Meezan Bank",
                "payment_bank_iban": "PK36MEZN0001234567890123",
            },
            True,
        ),
    ],
)
async def test_configured_needs_title_and_a_complete_account(
    payment: dict[str, str], configured: bool
) -> None:
    with patch(
        "app.services.admin.get_settings", new=AsyncMock(return_value=_settings(**payment))
    ):
        accounts = await get_payment_accounts(AsyncMock())
    assert accounts.configured is configured


def test_settings_validate_wallet_numbers_and_iban() -> None:
    UpdateSettingsRequest(
        payment_jazzcash_number="03001234567", payment_bank_iban="PK36MEZN0001234567890123"
    )
    UpdateSettingsRequest(payment_jazzcash_number="", payment_bank_iban="")  # clearing is allowed
    for bad in ({"payment_jazzcash_number": "12345"}, {"payment_bank_iban": "PK00MEZN123"}):
        with pytest.raises(ValidationError):
            UpdateSettingsRequest(**bad)


@pytest.mark.asyncio
async def test_manual_booking_refused_until_accounts_are_set_up() -> None:
    user = MagicMock(id=uuid.uuid4(), role="entrepreneur")
    service = MagicMock(active=True, mentor=MagicMock(status="active", user_id=uuid.uuid4()))
    db = AsyncMock()
    db.execute.return_value = MagicMock(scalar_one_or_none=MagicMock(return_value=service))
    data = BookingCreateRequest(service_id=uuid.uuid4(), payment_mode="manual")

    with (
        patch("app.services.admin.get_settings", new=AsyncMock(return_value=_settings())),
        pytest.raises(HTTPException) as exc,
    ):
        await create_booking(db, current_user=user, data=data)
    assert exc.value.status_code == 400
    assert "not set up" in str(exc.value.detail)
