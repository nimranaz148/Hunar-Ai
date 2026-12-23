"""Acceptance tests for Hunar v3 Phase 3 (Tasks 86-88: Verification, Manual Payments, Meeting Fallback)."""

import uuid
from collections.abc import AsyncGenerator
from datetime import UTC, datetime
from typing import Any
from unittest.mock import AsyncMock, MagicMock

import pytest
from httpx import ASGITransport, AsyncClient

from app.auth.dependencies import get_current_user
from app.auth.jwt import create_access_token
from app.auth.password import hash_password
from app.core.database import get_db
from app.main import app
from app.models.booking import Booking, PaymentSim
from app.models.mentor import MentorProfile, MentorService, MentorVerificationCheck
from app.models.user import User


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------
@pytest.fixture
def admin_user() -> User:
    return User(
        id=uuid.uuid4(),
        email="admin@hunar.pk",
        name="Super Admin",
        role="super_admin",
        password_hash=hash_password("AdminPass123!"),
        status="active",
        language="en",
        force_password_change=False,
    )


@pytest.fixture
def mentor_user() -> User:
    return User(
        id=uuid.uuid4(),
        email="mentor@hunar.pk",
        name="Sara Khan",
        role="mentor",
        password_hash=hash_password("MentorPass123!"),
        status="active",
        language="en",
        force_password_change=False,
    )


@pytest.fixture
def mentee_user() -> User:
    return User(
        id=uuid.uuid4(),
        email="mentee@hunar.pk",
        name="Amina Bibi",
        role="entrepreneur",
        password_hash=hash_password("MenteePass123!"),
        status="active",
        language="roman_ur",
        force_password_change=False,
    )


@pytest.fixture
def other_mentee_user() -> User:
    return User(
        id=uuid.uuid4(),
        email="other@hunar.pk",
        name="Fatima Noor",
        role="entrepreneur",
        password_hash=hash_password("OtherPass123!"),
        status="active",
        language="roman_ur",
        force_password_change=False,
    )


@pytest.fixture
def mentor_profile(mentor_user: User) -> MentorProfile:
    profile = MentorProfile(
        id=uuid.uuid4(),
        user_id=mentor_user.id,
        city="Lahore",
        bio="10 years baking and kitchen business mentor",
        niches=["baking", "food_culinary"],
        languages=["ur", "en"],
        avatar_url=None,
        years_of_experience=8,
        outcome_statement="Launch your home bakery menu in 3 weeks",
        intro_video_url="https://youtube.com/watch?v=intro",
        portfolio_links=["https://instagram.com/sara_bakes"],
        rating=4.9,
        review_count=12,
        status="active",
        created_at=datetime.now(UTC),
    )
    profile.user = mentor_user
    return profile


@pytest.fixture
def mentor_service(mentor_profile: MentorProfile) -> MentorService:
    service = MentorService(
        id=uuid.uuid4(),
        mentor_id=mentor_profile.id,
        title="Kitchen Pricing Strategy 1-on-1",
        description="Comprehensive cost breakdown and pricing for custom cakes",
        niche="baking",
        type="one_on_one",
        price_pkr=2500,
        duration_min=45,
        active=True,
        created_at=datetime.now(UTC),
    )
    service.mentor = mentor_profile
    return service


def auth_headers(user: User) -> dict[str, str]:
    token = create_access_token(user_id=user.id, role=user.role, email=user.email)
    return {"Authorization": f"Bearer {token}"}


# ---------------------------------------------------------------------------
# Task 86: Mentor Verification Checklist Tests
# ---------------------------------------------------------------------------
@pytest.mark.asyncio
async def test_admin_get_and_update_verification_checks(
    admin_user: User,
    mentor_profile: MentorProfile,
) -> None:
    """Super Admin can view and update mentor verification checks (v3 P3.A)."""
    mock_db = AsyncMock()
    mock_profile_res = MagicMock()
    mock_profile_res.scalar_one_or_none.return_value = mentor_profile

    # Initial checks: email_verified passed, identity_checked pending
    check1 = MentorVerificationCheck(
        mentor_id=mentor_profile.id,
        check_key="email_verified",
        status="passed",
        note="Work email confirmed",
    )
    mock_checks_res = MagicMock()
    mock_checks_res.scalars.return_value.all.return_value = [check1]
    mock_db.execute.side_effect = [mock_profile_res, mock_checks_res]

    async def override_get_db() -> AsyncGenerator[Any, None]:
        yield mock_db

    async def override_get_current_user() -> User:
        return admin_user

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_current_user] = override_get_current_user

    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            # 1. GET checks
            res = await client.get(
                f"/api/v1/admin/mentors/{mentor_profile.id}/checks",
                headers=auth_headers(admin_user),
            )
            assert res.status_code == 200
            checks = res.json()
            assert len(checks) == 5  # 5 standard check keys
            email_check = next(c for c in checks if c["check_key"] == "email_verified")
            assert email_check["status"] == "passed"
            identity_check = next(c for c in checks if c["check_key"] == "identity_checked")
            assert identity_check["status"] == "pending"

            # 2. PUT check: update identity_checked to passed
            mock_profile_res2 = MagicMock()
            mock_profile_res2.scalar_one_or_none.return_value = mentor_profile
            mock_check_res = MagicMock()
            mock_check_res.scalar_one_or_none.return_value = None  # Insert new check row
            mock_db.execute.side_effect = [mock_profile_res2, mock_check_res]

            update_res = await client.put(
                f"/api/v1/admin/mentors/{mentor_profile.id}/checks/identity_checked",
                headers=auth_headers(admin_user),
                json={"status": "passed", "notes": "CNIC verified manually by admin"},
            )
            assert update_res.status_code == 200
            updated = update_res.json()
            assert updated["check_key"] == "identity_checked"
            assert updated["status"] == "passed"
            assert updated["notes"] == "CNIC verified manually by admin"
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_public_mentor_profile_includes_verified_checks(
    mentee_user: User,
    mentor_profile: MentorProfile,
) -> None:
    """Public mentor view displays verified badges and structured fields (v3 P3.A)."""
    mock_db = AsyncMock()

    check1 = MentorVerificationCheck(
        mentor_id=mentor_profile.id,
        check_key="email_verified",
        status="passed",
    )
    check2 = MentorVerificationCheck(
        mentor_id=mentor_profile.id,
        check_key="identity_checked",
        status="passed",
    )
    mentor_profile.verification_checks = [check1, check2]

    mock_res = MagicMock()
    mock_res.scalar_one_or_none.return_value = mentor_profile
    mock_db.execute.return_value = mock_res

    async def override_get_db() -> AsyncGenerator[Any, None]:
        yield mock_db

    async def override_get_current_user() -> User:
        return mentee_user

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_current_user] = override_get_current_user

    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            res = await client.get(
                f"/api/v1/mentors/{mentor_profile.id}",
                headers=auth_headers(mentee_user),
            )
            assert res.status_code == 200
            data = res.json()
            assert data["id"] == str(mentor_profile.id)
            assert data["years_of_experience"] == 8
            assert "email_verified" in data["verified_checks"]
            assert "identity_checked" in data["verified_checks"]
            assert data["outcome_statement"] == "Launch your home bakery menu in 3 weeks"
    finally:
        app.dependency_overrides.clear()


# ---------------------------------------------------------------------------
# Task 87: Manual Payments & Receipts Tests
# ---------------------------------------------------------------------------
@pytest.mark.asyncio
async def test_manual_payment_receipt_upload_and_admin_confirmation(
    admin_user: User,
    mentor_profile: MentorProfile,
    mentor_service: MentorService,
    mentee_user: User,
) -> None:
    """End-to-end manual payment flow: receipt upload, admin confirm, and payout (v3 P3.B)."""
    booking_id = uuid.uuid4()
    booking = Booking(
        id=booking_id,
        service_id=mentor_service.id,
        mentor_id=mentor_profile.id,
        entrepreneur_id=mentee_user.id,
        status="accepted",
        payment_mode="manual",
        receipt_status="none",
        created_at=datetime.now(UTC),
    )
    booking.service = mentor_service
    booking.mentor = mentor_profile
    booking.entrepreneur = mentee_user
    booking.payment = PaymentSim(
        id=uuid.uuid4(),
        booking_id=booking_id,
        amount_pkr=2500,
        status="pending",
        created_at=datetime.now(UTC),
    )

    mock_db = AsyncMock()
    mock_res = MagicMock()
    mock_res.scalar_one_or_none.return_value = booking
    mock_db.execute.return_value = mock_res

    async def override_get_db() -> AsyncGenerator[Any, None]:
        yield mock_db

    async def override_get_current_user() -> User:
        return mentee_user

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_current_user] = override_get_current_user

    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            # 1. Mentee uploads receipt
            upload_res = await client.post(
                f"/api/v1/bookings/{booking_id}/receipt",
                headers=auth_headers(mentee_user),
                json={
                    "receipt_url": "https://storage.hunar.pk/receipts/proof-123.jpg",
                    "note": "JazzCash TID 99281726",
                },
            )
            assert upload_res.status_code == 200
            data = upload_res.json()
            assert data["receipt_status"] == "pending"
            assert data["payment_mode"] == "manual"
            assert data["receipt_url"] == "https://storage.hunar.pk/receipts/proof-123.jpg"

            # 2. Super Admin confirms receipt
            app.dependency_overrides[get_current_user] = lambda: admin_user

            confirm_res = await client.post(
                f"/api/v1/admin/payments/{booking_id}/confirm",
                headers=auth_headers(admin_user),
                json={"note": "Received in Meezan bank account"},
            )
            assert confirm_res.status_code == 200
            confirmed = confirm_res.json()
            assert confirmed["receipt_status"] == "confirmed"
            assert confirmed["payment_status"] == "held"

            # 3. Super Admin records mentor payout
            payout_res = await client.post(
                f"/api/v1/admin/payments/{booking_id}/payout",
                headers=auth_headers(admin_user),
                json={"reference": "PK-TRX-88712", "note": "Transferred to Sara JazzCash"},
            )
            assert payout_res.status_code == 200
            payout = payout_res.json()
            assert payout["payment_status"] == "released"
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_mentee_receipt_privacy(
    other_mentee_user: User,
    mentor_profile: MentorProfile,
    mentor_service: MentorService,
    mentee_user: User,
) -> None:
    """A mentee cannot access or see another mentee's receipt URL (v3 P3.B)."""
    booking_id = uuid.uuid4()
    booking = Booking(
        id=booking_id,
        service_id=mentor_service.id,
        mentor_id=mentor_profile.id,
        entrepreneur_id=mentee_user.id,  # Owner is mentee_user
        status="accepted",
        payment_mode="manual",
        receipt_url="https://storage.hunar.pk/private-receipt-confidential.jpg",
        receipt_status="pending",
        created_at=datetime.now(UTC),
    )
    booking.service = mentor_service
    booking.mentor = mentor_profile
    booking.entrepreneur = mentee_user
    booking.payment = PaymentSim(
        id=uuid.uuid4(),
        booking_id=booking_id,
        amount_pkr=2500,
        status="pending",
        created_at=datetime.now(UTC),
    )

    mock_db = AsyncMock()
    mock_res = MagicMock()
    mock_res.scalar_one_or_none.return_value = booking
    mock_db.execute.return_value = mock_res

    async def override_get_db() -> AsyncGenerator[Any, None]:
        yield mock_db

    # other_mentee_user attempts to fetch this booking
    async def override_get_current_user() -> User:
        return other_mentee_user

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_current_user] = override_get_current_user

    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            # 1. Non-participant cannot view booking details at all (403)
            res = await client.get(
                f"/api/v1/bookings/{booking_id}",
                headers=auth_headers(other_mentee_user),
            )
            assert res.status_code == 403

            # 2. Non-participant cannot upload receipt to another's booking (403)
            upload_res = await client.post(
                f"/api/v1/bookings/{booking_id}/receipt",
                headers=auth_headers(other_mentee_user),
                json={"receipt_url": "https://attacker.com/fake.jpg"},
            )
            assert upload_res.status_code == 403
    finally:
        app.dependency_overrides.clear()


# ---------------------------------------------------------------------------
# Task 88: Meeting-link Fallback Tests
# ---------------------------------------------------------------------------
@pytest.mark.asyncio
async def test_meeting_link_update_and_fallback_visibility(
    mentor_user: User,
    mentee_user: User,
    other_mentee_user: User,
    mentor_profile: MentorProfile,
    mentor_service: MentorService,
) -> None:
    """Mentor can set meeting link fallback, mentee can view it, strangers cannot (v3 P3.C)."""
    booking_id = uuid.uuid4()
    booking = Booking(
        id=booking_id,
        service_id=mentor_service.id,
        mentor_id=mentor_profile.id,
        entrepreneur_id=mentee_user.id,
        status="accepted",
        meeting_url=None,
        phone_contact=None,
        created_at=datetime.now(UTC),
    )
    booking.service = mentor_service
    booking.mentor = mentor_profile
    booking.entrepreneur = mentee_user
    booking.payment = PaymentSim(
        id=uuid.uuid4(),
        booking_id=booking_id,
        amount_pkr=2500,
        status="held",
        created_at=datetime.now(UTC),
    )

    mock_db = AsyncMock()
    mock_res = MagicMock()
    mock_res.scalar_one_or_none.return_value = booking
    mock_db.execute.return_value = mock_res

    async def override_get_db() -> AsyncGenerator[Any, None]:
        yield mock_db

    async def override_get_current_user() -> User:
        return mentor_user

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_current_user] = override_get_current_user

    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            # 1. Mentor sets meeting URL and phone fallback
            patch_res = await client.patch(
                f"/api/v1/bookings/{booking_id}/meeting-link",
                headers=auth_headers(mentor_user),
                json={
                    "meeting_url": "https://meet.google.com/xyz-abcd-efg",
                    "phone_contact": "+923001234567",
                },
            )
            assert patch_res.status_code == 200
            data = patch_res.json()
            assert data["meeting_url"] == "https://meet.google.com/xyz-abcd-efg"
            assert data["phone_contact"] == "+923001234567"

            # 2. Mentee reads booking and sees fallback
            app.dependency_overrides[get_current_user] = lambda: mentee_user
            get_res = await client.get(
                f"/api/v1/bookings/{booking_id}",
                headers=auth_headers(mentee_user),
            )
            assert get_res.status_code == 200
            mentee_data = get_res.json()
            assert mentee_data["meeting_url"] == "https://meet.google.com/xyz-abcd-efg"
            assert mentee_data["phone_contact"] == "+923001234567"

            # 3. Unauthorized mentee cannot update meeting link
            unauth_patch = await client.patch(
                f"/api/v1/bookings/{booking_id}/meeting-link",
                headers=auth_headers(other_mentee_user),
                json={"meeting_url": "https://malicious.com"},
            )
            assert unauth_patch.status_code == 403
    finally:
        app.dependency_overrides.clear()
