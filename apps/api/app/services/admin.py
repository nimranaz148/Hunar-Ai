"""Admin service business logic for users, audit, agent explorer and settings (Tasks 12-16)."""

import csv
import io
import secrets
import string
import uuid
from datetime import UTC, datetime
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import delete, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.agents.config import agent_config
from app.auth.password import hash_password
from app.core.audit import record_audit_log
from app.models.agent import AgentRun, AgentStep
from app.models.audit import AuditLog
from app.models.booking import Booking, PaymentLedger, PaymentSim
from app.models.feature_flag import FeatureFlag
from app.models.mentor import MentorProfile, MentorVerificationCheck
from app.models.settings import Setting
from app.models.user import RefreshToken, User
from app.schemas.admin import (
    AdminCreateUserRequest,
    AdminUpdateUserRequest,
    ManualPaymentItemResponse,
    MentorApprovalActionResponse,
    MentorVerificationCheckItem,
    PaymentLedgerItemResponse,
    PendingMentorApplicationItem,
    SettingsResponse,
    UpdateSettingsRequest,
)
from app.schemas.common import PaginatedResponse
from app.schemas.feature_flag import UpdateFeatureFlagsRequest
from app.schemas.usage import HourlyRunStat, TopUserRunStat, UsageStatsResponse, WorkflowStat


def generate_temp_password(length: int = 12) -> str:
    """Generate a cryptographically secure temporary password matching complexity rules."""
    alphabet = string.ascii_letters + string.digits
    # Guarantee at least 1 uppercase and 1 digit
    upper = secrets.choice(string.ascii_uppercase)
    digit = secrets.choice(string.digits)
    rest = "".join(secrets.choice(alphabet) for _ in range(length - 2))
    return f"{upper}{digit}{rest}"


# ---------------------------------------------------------------------------
# Task 12: User Management
# ---------------------------------------------------------------------------
async def list_users(
    db: AsyncSession,
    role: str | None = None,
    status: str | None = None,
    page: int = 1,
    page_size: int = 20,
) -> PaginatedResponse[User]:
    """Retrieve paginated user list with optional role and status filters."""
    query = select(User)
    count_query = select(func.count()).select_from(User)

    if role:
        query = query.where(User.role == role)
        count_query = count_query.where(User.role == role)
    if status:
        query = query.where(User.status == status)
        count_query = count_query.where(User.status == status)

    total = (await db.scalar(count_query)) or 0
    items = (
        await db.scalars(
            query.order_by(User.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
        )
    ).all()

    return PaginatedResponse(
        items=list(items),
        total=total,
        page=page,
        page_size=page_size,
    )


async def create_user_by_admin(
    db: AsyncSession,
    request: AdminCreateUserRequest,
    actor_id: uuid.UUID | None = None,
) -> tuple[User, str]:
    """Create a user with an auto-generated temporary password and force password change."""
    temp_password = generate_temp_password()
    password_hash = hash_password(temp_password)

    user = User(
        name=request.name.strip(),
        email=request.email.lower().strip(),
        password_hash=password_hash,
        role=request.role,
        language=request.language,
        status="active",
        force_password_change=True,
        program_id=request.program_id,
    )
    db.add(user)
    await db.flush()

    await record_audit_log(
        db=db,
        actor_id=actor_id,
        action="user.created",
        target_type="user",
        target_id=str(user.id),
        meta={"created_by": "admin", "role": user.role, "email": user.email},
    )

    return user, temp_password


async def update_user_by_admin(
    db: AsyncSession,
    user_id: uuid.UUID,
    request: AdminUpdateUserRequest,
    actor_id: uuid.UUID | None = None,
) -> User | None:
    """Modify user role or active status with required audit records."""
    user = await db.get(User, user_id)
    if not user:
        return None

    if request.name is not None:
        user.name = request.name.strip()

    if request.status is not None and request.status != user.status:
        old_status = user.status
        user.status = request.status
        action = "user.suspended" if request.status == "suspended" else "user.reactivated"
        await record_audit_log(
            db=db,
            actor_id=actor_id,
            action=action,
            target_type="user",
            target_id=str(user.id),
            meta={"before": old_status, "after": user.status},
        )

    if request.role is not None and request.role != user.role:
        old_role = user.role
        user.role = request.role
        await record_audit_log(
            db=db,
            actor_id=actor_id,
            action="user.role_changed",
            target_type="user",
            target_id=str(user.id),
            meta={"before": old_role, "after": user.role},
        )

    await db.flush()
    return user


async def reset_password_by_admin(
    db: AsyncSession,
    user_id: uuid.UUID,
    actor_id: uuid.UUID | None = None,
) -> str | None:
    """Reset user password to a temporary password, force change, and revoke refresh tokens."""
    user = await db.get(User, user_id)
    if not user:
        return None

    temp_password = generate_temp_password()
    user.password_hash = hash_password(temp_password)
    user.force_password_change = True
    user.failed_login_count = 0
    user.locked_until = None

    # Revoke all existing refresh tokens for security
    await db.execute(delete(RefreshToken).where(RefreshToken.user_id == user.id))
    await db.flush()

    await record_audit_log(
        db=db,
        actor_id=actor_id,
        action="auth.password.reset",
        target_type="user",
        target_id=str(user.id),
        meta={"reset_by": "admin"},
    )

    return temp_password


# ---------------------------------------------------------------------------
# Task 13: Audit Log Viewer
# ---------------------------------------------------------------------------
async def list_audit_logs(
    db: AsyncSession,
    actor_id: uuid.UUID | None = None,
    action: str | None = None,
    from_date: datetime | None = None,
    to_date: datetime | None = None,
    page: int = 1,
    page_size: int = 20,
) -> PaginatedResponse[AuditLog]:
    """Retrieve filtered, paginated audit entries."""
    query = select(AuditLog)
    count_query = select(func.count()).select_from(AuditLog)

    if actor_id:
        query = query.where(AuditLog.actor_id == actor_id)
        count_query = count_query.where(AuditLog.actor_id == actor_id)
    if action:
        query = query.where(AuditLog.action == action)
        count_query = count_query.where(AuditLog.action == action)
    if from_date:
        query = query.where(AuditLog.at >= from_date)
        count_query = count_query.where(AuditLog.at >= from_date)
    if to_date:
        query = query.where(AuditLog.at <= to_date)
        count_query = count_query.where(AuditLog.at <= to_date)

    total = (await db.scalar(count_query)) or 0
    items = (
        await db.scalars(
            query.order_by(AuditLog.at.desc()).offset((page - 1) * page_size).limit(page_size)
        )
    ).all()

    return PaginatedResponse(
        items=list(items),
        total=total,
        page=page,
        page_size=page_size,
    )


async def export_audit_logs_csv(
    db: AsyncSession,
    actor_id: uuid.UUID | None = None,
    action: str | None = None,
    from_date: datetime | None = None,
    to_date: datetime | None = None,
    admin_id: uuid.UUID | None = None,
) -> str:
    """Generate CSV string of filtered audit rows and record audit.exported."""
    query = select(AuditLog)
    if actor_id:
        query = query.where(AuditLog.actor_id == actor_id)
    if action:
        query = query.where(AuditLog.action == action)
    if from_date:
        query = query.where(AuditLog.at >= from_date)
    if to_date:
        query = query.where(AuditLog.at <= to_date)

    logs = (await db.scalars(query.order_by(AuditLog.at.desc()).limit(1000))).all()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "id",
            "created_at",
            "actor_id",
            "action",
            "target_type",
            "target_id",
            "ip_address",
        ]
    )

    for log in logs:
        writer.writerow(
            [
                log.id,
                log.at.isoformat() if log.at else "",
                str(log.actor_id) if log.actor_id else "",
                log.action,
                log.target_type or "",
                log.target_id or "",
                log.ip or "",
            ]
        )

    await record_audit_log(
        db=db,
        actor_id=admin_id,
        action="audit.exported",
        target_type="audit_log",
        target_id=None,
        meta={"row_count": len(logs)},
    )

    return output.getvalue()


# ---------------------------------------------------------------------------
# Tasks 14 & 15: Agent Run Explorer & Detail
# ---------------------------------------------------------------------------
async def list_agent_runs(
    db: AsyncSession,
    workflow: str | None = None,
    status: str | None = None,
    user_id: uuid.UUID | None = None,
    page: int = 1,
    page_size: int = 20,
) -> PaginatedResponse[AgentRun]:
    """Retrieve filtered, paginated agent runs for admin oversight."""
    query = select(AgentRun)
    count_query = select(func.count()).select_from(AgentRun)

    if workflow:
        query = query.where(AgentRun.workflow == workflow)
        count_query = count_query.where(AgentRun.workflow == workflow)
    if status:
        query = query.where(AgentRun.status == status)
        count_query = count_query.where(AgentRun.status == status)
    if user_id:
        query = query.where(AgentRun.user_id == user_id)
        count_query = count_query.where(AgentRun.user_id == user_id)

    total = (await db.scalar(count_query)) or 0
    items = (
        await db.scalars(
            query.order_by(AgentRun.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    ).all()

    return PaginatedResponse(
        items=list(items),
        total=total,
        page=page,
        page_size=page_size,
    )


async def get_agent_run_detail(
    db: AsyncSession,
    run_id: uuid.UUID,
) -> tuple[AgentRun | None, list[AgentStep]]:
    """Retrieve agent run with all child spans ordered by start timestamp."""
    run = await db.get(AgentRun, run_id)
    if not run:
        return None, []

    spans: list[AgentStep] = []
    if run.trace_id:
        spans = list(
            (
                await db.scalars(
                    select(AgentStep)
                    .where(AgentStep.trace_id == run.trace_id)
                    .order_by(AgentStep.started_at.asc(), AgentStep.id.asc())
                )
            ).all()
        )

    return run, spans


# ---------------------------------------------------------------------------
# Task 16: System Settings & Kill Switch
# ---------------------------------------------------------------------------
DEFAULT_SETTINGS: dict[str, Any] = {
    "agent_max_concurrent": 5,
    "agent_per_user_daily_limit": 5,
    "agent_kill_switch": False,
    "rate_limit_per_minute": 100,
}

PAYMENT_ACCOUNT_KEYS = (
    "payment_account_title",
    "payment_jazzcash_number",
    "payment_easypaisa_number",
    "payment_bank_name",
    "payment_bank_iban",
)


async def get_settings(db: AsyncSession) -> SettingsResponse:
    """Read all configuration settings from the settings table."""
    records = (await db.scalars(select(Setting))).all()
    setting_map = {r.key: r.value for r in records}

    return SettingsResponse(
        agent_max_concurrent=int(
            setting_map.get("agent_max_concurrent", DEFAULT_SETTINGS["agent_max_concurrent"])
        ),
        agent_per_user_daily_limit=int(
            setting_map.get(
                "agent_per_user_daily_limit", DEFAULT_SETTINGS["agent_per_user_daily_limit"]
            )
        ),
        agent_kill_switch=bool(
            setting_map.get("agent_kill_switch", DEFAULT_SETTINGS["agent_kill_switch"])
        ),
        rate_limit_per_minute=int(
            setting_map.get("rate_limit_per_minute", DEFAULT_SETTINGS["rate_limit_per_minute"])
        ),
        **{key: str(setting_map.get(key) or "") for key in PAYMENT_ACCOUNT_KEYS},
    )


async def update_settings(
    db: AsyncSession,
    update: UpdateSettingsRequest,
    actor_id: uuid.UUID | None = None,
) -> SettingsResponse:
    """Update settings in database and audit change with before/after values."""
    current = await get_settings(db)
    changes: dict[str, Any] = {}

    for field, val in update.model_dump(exclude_unset=True).items():
        if val is not None:
            old_val = getattr(current, field)
            if old_val != val:
                changes[field] = {"before": old_val, "after": val}
                setting_row = await db.get(Setting, field)
                if setting_row:
                    setting_row.value = val
                else:
                    db.add(Setting(key=field, value=val))

                if field == "agent_kill_switch":
                    agent_config.kill_switch = bool(val)

    await db.flush()

    if changes:
        await record_audit_log(
            db=db,
            actor_id=actor_id,
            action="settings.changed",
            target_type="settings",
            target_id=None,
            meta=changes,
        )

    return await get_settings(db)


async def toggle_kill_switch(
    db: AsyncSession,
    actor_id: uuid.UUID | None = None,
) -> bool:
    """Toggle the agent emergency kill switch and write kill_switch.toggled audit row."""
    current = await get_settings(db)
    new_state = not current.agent_kill_switch

    setting_row = await db.get(Setting, "agent_kill_switch")
    if setting_row:
        setting_row.value = new_state
    else:
        db.add(Setting(key="agent_kill_switch", value=new_state))

    agent_config.kill_switch = new_state
    await db.flush()

    await record_audit_log(
        db=db,
        actor_id=actor_id,
        action="kill_switch.toggled",
        target_type="system",
        target_id=None,
        meta={"active": new_state},
    )

    return new_state


# ---------------------------------------------------------------------------
# Task 44: Mentor Approval & Verification (F-030 / PRD §10 W-006, §13.2)
# ---------------------------------------------------------------------------
REQUIRED_CHECKS = {"email_verified", "identity_checked", "experience_reviewed"}
ALL_CHECK_KEYS = [
    "email_verified",
    "identity_checked",
    "experience_reviewed",
    "intro_video_reviewed",
    "trial_session_passed",
]


async def get_mentor_verification_checks(
    db: AsyncSession,
    mentor_id: uuid.UUID,
) -> list[MentorVerificationCheckItem]:
    """Retrieve all verification checklist items for a mentor."""
    profile_stmt = select(MentorProfile).where(
        or_(MentorProfile.id == mentor_id, MentorProfile.user_id == mentor_id)
    )
    profile = (await db.execute(profile_stmt)).scalar_one_or_none()
    if not profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Mentor profile not found",
        )

    checks_stmt = select(MentorVerificationCheck).where(
        MentorVerificationCheck.mentor_id == profile.id
    )
    checks = {c.check_key: c for c in (await db.execute(checks_stmt)).scalars().all()}

    items: list[MentorVerificationCheckItem] = []
    for key in ALL_CHECK_KEYS:
        if key in checks:
            c = checks[key]
            items.append(
                MentorVerificationCheckItem(
                    check_key=c.check_key,
                    status=c.status,
                    notes=c.note,
                    verified_by=c.checked_by,
                    verified_at=c.checked_at,
                )
            )
        else:
            items.append(
                MentorVerificationCheckItem(
                    check_key=key,
                    status="pending",
                    notes=None,
                    verified_by=None,
                    verified_at=None,
                )
            )
    return items


async def update_mentor_verification_check(
    db: AsyncSession,
    *,
    mentor_id: uuid.UUID,
    check_key: str,
    status_val: str,
    notes: str | None = None,
    actor_id: uuid.UUID,
    ip: str | None = None,
    user_agent: str | None = None,
) -> MentorVerificationCheckItem:
    """Update or insert a mentor verification check and log audit event."""
    if check_key not in ALL_CHECK_KEYS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid check key '{check_key}'. Must be one of {ALL_CHECK_KEYS}",
        )

    profile_stmt = select(MentorProfile).where(
        or_(MentorProfile.id == mentor_id, MentorProfile.user_id == mentor_id)
    )
    profile = (await db.execute(profile_stmt)).scalar_one_or_none()
    if not profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Mentor profile not found",
        )

    check_stmt = select(MentorVerificationCheck).where(
        MentorVerificationCheck.mentor_id == profile.id,
        MentorVerificationCheck.check_key == check_key,
    )
    check = (await db.execute(check_stmt)).scalar_one_or_none()
    now = datetime.now(UTC)

    old_status = check.status if check else "pending"
    old_notes = check.note if check else None

    if not check:
        check = MentorVerificationCheck(
            mentor_id=profile.id,
            check_key=check_key,
            status=status_val,
            note=notes,
            checked_by=actor_id,
            checked_at=now,
        )
        db.add(check)
    else:
        check.status = status_val
        check.note = notes
        check.checked_by = actor_id
        check.checked_at = now

    await record_audit_log(
        db=db,
        actor_id=actor_id,
        action="mentor.verification_check.updated",
        target_type="mentor_verification_check",
        target_id=f"{profile.id}:{check_key}",
        ip=ip,
        user_agent=user_agent,
        before={"check_key": check_key, "status": old_status, "notes": old_notes},
        after={"check_key": check_key, "status": status_val, "notes": notes},
    )

    await db.commit()
    await db.refresh(check)

    return MentorVerificationCheckItem(
        check_key=check.check_key,
        status=check.status,
        notes=check.note,
        verified_by=check.checked_by,
        verified_at=check.checked_at,
    )


async def list_pending_mentors(
    db: AsyncSession,
) -> list[PendingMentorApplicationItem]:
    """Retrieve all pending mentor applications awaiting super admin review (F-030)."""
    stmt = (
        select(MentorProfile)
        .options(selectinload(MentorProfile.user))
        .join(User, MentorProfile.user_id == User.id)
        .where(
            or_(
                MentorProfile.status == "pending",
                User.status == "pending",
            )
        )
        .order_by(MentorProfile.created_at.desc())
    )
    result = await db.execute(stmt)
    profiles = result.scalars().all()

    profile_ids = [p.id for p in profiles]
    checks_by_mentor: dict[uuid.UUID, list[MentorVerificationCheckItem]] = {
        pid: [] for pid in profile_ids
    }

    if profile_ids:
        checks_stmt = select(MentorVerificationCheck).where(
            MentorVerificationCheck.mentor_id.in_(profile_ids)
        )
        db_checks = (await db.execute(checks_stmt)).scalars().all()
        checks_map: dict[tuple[uuid.UUID, str], MentorVerificationCheck] = {
            (c.mentor_id, c.check_key): c
            for c in db_checks
            if hasattr(c, "mentor_id") and hasattr(c, "check_key")
        }

        for pid in profile_ids:
            mentor_checks: list[MentorVerificationCheckItem] = []
            for key in ALL_CHECK_KEYS:
                c = checks_map.get((pid, key))
                if c:
                    mentor_checks.append(
                        MentorVerificationCheckItem(
                            check_key=c.check_key,
                            status=c.status,
                            notes=c.note,
                            verified_by=c.checked_by,
                            verified_at=c.checked_at,
                        )
                    )
                else:
                    mentor_checks.append(
                        MentorVerificationCheckItem(
                            check_key=key,
                            status="pending",
                            notes=None,
                            verified_by=None,
                            verified_at=None,
                        )
                    )
            checks_by_mentor[pid] = mentor_checks

    items: list[PendingMentorApplicationItem] = []
    for p in profiles:
        user = p.user
        items.append(
            PendingMentorApplicationItem(
                id=p.id,
                user_id=p.user_id,
                name=user.name if user else "Applicant",
                email=user.email if user else "",
                city=p.city,
                bio=p.bio,
                niches=p.niches or [],
                languages=p.languages or [],
                avatar_url=p.avatar_url,
                user_status=user.status if user else "pending",
                mentor_status=p.status,
                years_of_experience=p.years_of_experience,
                outcome_statement=p.outcome_statement,
                intro_video_url=p.intro_video_url,
                portfolio_links=p.portfolio_links or [],
                checks=checks_by_mentor.get(p.id, []),
                created_at=p.created_at,
            )
        )
    return items


async def approve_mentor(
    db: AsyncSession,
    *,
    mentor_id: uuid.UUID,
    actor_id: uuid.UUID,
    ip: str | None = None,
    user_agent: str | None = None,
) -> MentorApprovalActionResponse:
    """Approve a mentor application: blocked if required checks have not passed."""
    stmt = (
        select(MentorProfile)
        .options(selectinload(MentorProfile.user))
        .where(
            or_(
                MentorProfile.id == mentor_id,
                MentorProfile.user_id == mentor_id,
            )
        )
    )
    result = await db.execute(stmt)
    profile = result.scalar_one_or_none()

    if not profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Mentor profile not found",
        )

    # Check required verification checklist items
    checks_stmt = select(MentorVerificationCheck).where(
        MentorVerificationCheck.mentor_id == profile.id
    )
    checks_result = await db.execute(checks_stmt)
    passed_keys = {c.check_key for c in checks_result.scalars().all() if c.status == "passed"}
    missing_required = REQUIRED_CHECKS - passed_keys

    if missing_required:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=(
                "Mentor approval blocked: All required verification checks must pass before approval. "
                f"Missing or unpassed: {', '.join(sorted(missing_required))}"
            ),
        )

    old_status = profile.status
    profile.status = "active"
    if profile.user:
        profile.user.status = "active"

    await record_audit_log(
        db=db,
        actor_id=actor_id,
        action="mentor.approved",
        target_type="mentor_profile",
        target_id=str(profile.id),
        ip=ip,
        user_agent=user_agent,
        before={"status": old_status},
        after={"status": "active"},
    )

    await db.commit()

    return MentorApprovalActionResponse(
        id=profile.id,
        user_id=profile.user_id,
        status="active",
        message="Mentor application approved successfully. Pro panel unlocked.",
    )


# ---------------------------------------------------------------------------
# Manual Payments & Ledger Operations (Hunar v3 Phase 3)
# ---------------------------------------------------------------------------
async def list_manual_payments(
    db: AsyncSession,
) -> list[ManualPaymentItemResponse]:
    """Retrieve all bookings with manual payment mode, receipts, or pending payouts."""
    stmt = (
        select(Booking)
        .options(
            selectinload(Booking.service),
            selectinload(Booking.mentor).selectinload(MentorProfile.user),
            selectinload(Booking.entrepreneur),
            selectinload(Booking.payment),
        )
        .where(
            or_(
                Booking.payment_mode == "manual",
                Booking.receipt_status != "none",
                Booking.status == "completed",
            )
        )
        .order_by(Booking.created_at.desc())
    )
    result = await db.execute(stmt)
    bookings = result.scalars().all()

    items: list[ManualPaymentItemResponse] = []
    for b in bookings:
        items.append(
            ManualPaymentItemResponse(
                booking_id=b.id,
                entrepreneur_id=b.entrepreneur_id,
                entrepreneur_name=b.entrepreneur.name if b.entrepreneur else "Mentee",
                mentor_id=b.mentor_id,
                mentor_name=b.mentor.user.name if b.mentor and b.mentor.user else "Mentor",
                service_title=b.service.title if b.service else "Service",
                amount_pkr=b.payment.amount_pkr
                if b.payment
                else (b.service.price_pkr if b.service else 0),
                scheduled_at=b.scheduled_at,
                booking_status=b.status,
                payment_mode=b.payment_mode,
                receipt_url=b.receipt_url,
                receipt_status=b.receipt_status,
                receipt_note=b.receipt_note,
                receipt_uploaded_at=b.receipt_uploaded_at,
                payment_status=b.payment.status if b.payment else None,
                created_at=b.created_at,
            )
        )
    return items


async def confirm_manual_payment(
    db: AsyncSession,
    *,
    booking_id: uuid.UUID,
    note: str | None = None,
    actor_id: uuid.UUID,
    ip: str | None = None,
    user_agent: str | None = None,
) -> ManualPaymentItemResponse:
    """Admin confirms a mentee's manual payment receipt, holding funds and recording in ledger."""
    stmt = (
        select(Booking)
        .options(
            selectinload(Booking.service),
            selectinload(Booking.mentor).selectinload(MentorProfile.user),
            selectinload(Booking.entrepreneur),
            selectinload(Booking.payment),
        )
        .where(Booking.id == booking_id)
    )
    res = await db.execute(stmt)
    booking = res.scalar_one_or_none()
    if not booking:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found")

    now = datetime.now(UTC)
    old_receipt_status = booking.receipt_status
    booking.receipt_status = "confirmed"
    if note:
        booking.receipt_note = note

    amount = (
        booking.payment.amount_pkr
        if booking.payment
        else (booking.service.price_pkr if booking.service else 0)
    )

    if not booking.payment:
        payment = PaymentSim(
            id=uuid.uuid4(),
            booking_id=booking.id,
            amount_pkr=amount,
            status="held",
            created_at=now,
        )
        db.add(payment)
        booking.payment = payment
    else:
        booking.payment.status = "held"

    ledger_entry = PaymentLedger(
        booking_id=booking.id,
        kind="charge",
        amount_pkr=amount,
        fee_pkr=0,
        reference=note or "Manual receipt confirmed by admin",
        status="held",
        created_by=actor_id,
        created_at=now,
    )
    db.add(ledger_entry)

    await record_audit_log(
        db=db,
        actor_id=actor_id,
        action="payment.receipt.confirmed",
        target_type="booking",
        target_id=str(booking.id),
        ip=ip,
        user_agent=user_agent,
        before={"receipt_status": old_receipt_status},
        after={"receipt_status": "confirmed", "payment_status": "held", "amount_pkr": amount},
    )

    await db.commit()
    await db.refresh(booking)

    return ManualPaymentItemResponse(
        booking_id=booking.id,
        entrepreneur_id=booking.entrepreneur_id,
        entrepreneur_name=booking.entrepreneur.name if booking.entrepreneur else "Mentee",
        mentor_id=booking.mentor_id,
        mentor_name=booking.mentor.user.name
        if booking.mentor and booking.mentor.user
        else "Mentor",
        service_title=booking.service.title if booking.service else "Service",
        amount_pkr=amount,
        scheduled_at=booking.scheduled_at,
        booking_status=booking.status,
        payment_mode=booking.payment_mode,
        receipt_url=booking.receipt_url,
        receipt_status=booking.receipt_status,
        receipt_note=booking.receipt_note,
        receipt_uploaded_at=booking.receipt_uploaded_at,
        payment_status=booking.payment.status if booking.payment else "held",
        created_at=booking.created_at,
    )


async def reject_manual_payment(
    db: AsyncSession,
    *,
    booking_id: uuid.UUID,
    reason: str,
    actor_id: uuid.UUID,
    ip: str | None = None,
    user_agent: str | None = None,
) -> ManualPaymentItemResponse:
    """Admin rejects a mentee's manual payment receipt with a reason note."""
    stmt = (
        select(Booking)
        .options(
            selectinload(Booking.service),
            selectinload(Booking.mentor).selectinload(MentorProfile.user),
            selectinload(Booking.entrepreneur),
            selectinload(Booking.payment),
        )
        .where(Booking.id == booking_id)
    )
    res = await db.execute(stmt)
    booking = res.scalar_one_or_none()
    if not booking:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found")

    old_receipt_status = booking.receipt_status
    booking.receipt_status = "rejected"
    booking.receipt_note = reason

    await record_audit_log(
        db=db,
        actor_id=actor_id,
        action="payment.receipt.rejected",
        target_type="booking",
        target_id=str(booking.id),
        ip=ip,
        user_agent=user_agent,
        before={"receipt_status": old_receipt_status},
        after={"receipt_status": "rejected", "reason": reason},
    )

    await db.commit()
    await db.refresh(booking)

    amount = (
        booking.payment.amount_pkr
        if booking.payment
        else (booking.service.price_pkr if booking.service else 0)
    )

    return ManualPaymentItemResponse(
        booking_id=booking.id,
        entrepreneur_id=booking.entrepreneur_id,
        entrepreneur_name=booking.entrepreneur.name if booking.entrepreneur else "Mentee",
        mentor_id=booking.mentor_id,
        mentor_name=booking.mentor.user.name
        if booking.mentor and booking.mentor.user
        else "Mentor",
        service_title=booking.service.title if booking.service else "Service",
        amount_pkr=amount,
        scheduled_at=booking.scheduled_at,
        booking_status=booking.status,
        payment_mode=booking.payment_mode,
        receipt_url=booking.receipt_url,
        receipt_status=booking.receipt_status,
        receipt_note=booking.receipt_note,
        receipt_uploaded_at=booking.receipt_uploaded_at,
        payment_status=booking.payment.status if booking.payment else None,
        created_at=booking.created_at,
    )


async def mark_manual_payout(
    db: AsyncSession,
    *,
    booking_id: uuid.UUID,
    reference: str,
    note: str | None = None,
    actor_id: uuid.UUID,
    ip: str | None = None,
    user_agent: str | None = None,
) -> ManualPaymentItemResponse:
    """Admin marks payout disbursement to mentor with transaction reference number."""
    stmt = (
        select(Booking)
        .options(
            selectinload(Booking.service),
            selectinload(Booking.mentor).selectinload(MentorProfile.user),
            selectinload(Booking.entrepreneur),
            selectinload(Booking.payment),
        )
        .where(Booking.id == booking_id)
    )
    res = await db.execute(stmt)
    booking = res.scalar_one_or_none()
    if not booking:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found")

    amount = (
        booking.payment.amount_pkr
        if booking.payment
        else (booking.service.price_pkr if booking.service else 0)
    )
    now = datetime.now(UTC)

    if booking.payment:
        booking.payment.status = "released"

    ledger_entry = PaymentLedger(
        booking_id=booking.id,
        kind="payout",
        amount_pkr=amount,
        fee_pkr=0,
        reference=reference,
        status="paid",
        created_by=actor_id,
        created_at=now,
    )
    db.add(ledger_entry)

    await record_audit_log(
        db=db,
        actor_id=actor_id,
        action="payment.payout.marked",
        target_type="booking",
        target_id=str(booking.id),
        ip=ip,
        user_agent=user_agent,
        after={"reference": reference, "amount_pkr": amount, "fee_pkr": 0, "status": "paid"},
    )

    await db.commit()
    await db.refresh(booking)

    return ManualPaymentItemResponse(
        booking_id=booking.id,
        entrepreneur_id=booking.entrepreneur_id,
        entrepreneur_name=booking.entrepreneur.name if booking.entrepreneur else "Mentee",
        mentor_id=booking.mentor_id,
        mentor_name=booking.mentor.user.name
        if booking.mentor and booking.mentor.user
        else "Mentor",
        service_title=booking.service.title if booking.service else "Service",
        amount_pkr=amount,
        scheduled_at=booking.scheduled_at,
        booking_status=booking.status,
        payment_mode=booking.payment_mode,
        receipt_url=booking.receipt_url,
        receipt_status=booking.receipt_status,
        receipt_note=booking.receipt_note,
        receipt_uploaded_at=booking.receipt_uploaded_at,
        payment_status=booking.payment.status if booking.payment else "released",
        created_at=booking.created_at,
    )


async def list_payment_ledger(
    db: AsyncSession,
) -> list[PaymentLedgerItemResponse]:
    """Retrieve full chronological payment ledger for audits."""
    stmt = select(PaymentLedger).order_by(PaymentLedger.created_at.desc())
    res = await db.execute(stmt)
    entries = res.scalars().all()
    return [PaymentLedgerItemResponse.model_validate(e) for e in entries]


async def decline_mentor(
    db: AsyncSession,
    *,
    mentor_id: uuid.UUID,
    reason: str | None = None,
    actor_id: uuid.UUID,
    ip: str | None = None,
    user_agent: str | None = None,
) -> MentorApprovalActionResponse:
    """Decline a mentor application: sets status to declined, records mentor.declined audit event (F-030 / W-006)."""
    stmt = (
        select(MentorProfile)
        .options(selectinload(MentorProfile.user))
        .where(
            or_(
                MentorProfile.id == mentor_id,
                MentorProfile.user_id == mentor_id,
            )
        )
    )
    result = await db.execute(stmt)
    profile = result.scalar_one_or_none()

    if not profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Mentor profile not found",
        )

    old_status = profile.status
    profile.status = "declined"
    if profile.user:
        profile.user.status = "declined"

    await record_audit_log(
        db=db,
        actor_id=actor_id,
        action="mentor.declined",
        target_type="mentor_profile",
        target_id=str(profile.id),
        ip=ip,
        user_agent=user_agent,
        before={"status": old_status},
        after={"status": "declined", "reason": reason},
    )

    await db.commit()

    return MentorApprovalActionResponse(
        id=profile.id,
        user_id=profile.user_id,
        status="declined",
        message="Mentor application declined.",
    )


# ---------------------------------------------------------------------------
# Task 53: Feature Flags (F-036 / PRD §12.1, §13.2 line 1079, §14.1)
# ---------------------------------------------------------------------------
async def list_feature_flags(db: AsyncSession) -> list[FeatureFlag]:
    """Retrieve all feature flags ordered by key."""
    stmt = select(FeatureFlag).order_by(FeatureFlag.key.asc())
    result = await db.scalars(stmt)
    return list(result.all())


async def update_feature_flags(
    db: AsyncSession,
    update: UpdateFeatureFlagsRequest,
    actor_id: uuid.UUID | None = None,
    ip: str | None = None,
    user_agent: str | None = None,
) -> list[FeatureFlag]:
    """Update one or more feature flags, record feature_flag.changed audit log, and return list."""
    changes: dict[str, Any] = {}
    before_state: dict[str, Any] = {}
    after_state: dict[str, Any] = {}

    for item in update.flags:
        flag = await db.get(FeatureFlag, item.key)
        if not flag:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Feature flag '{item.key}' not found",
            )
        if flag.is_enabled != item.is_enabled:
            before_state[item.key] = flag.is_enabled
            after_state[item.key] = item.is_enabled
            changes[item.key] = {"before": flag.is_enabled, "after": item.is_enabled}
            flag.is_enabled = item.is_enabled
            flag.updated_by = actor_id

    await db.flush()

    if changes:
        await record_audit_log(
            db=db,
            actor_id=actor_id,
            action="feature_flag.changed",
            target_type="feature_flag",
            target_id=None,
            ip=ip,
            user_agent=user_agent,
            before=before_state,
            after=after_state,
            meta=changes,
        )
        await db.commit()

    return await list_feature_flags(db)


async def get_public_feature_flags(db: AsyncSession) -> dict[str, bool]:
    """Get active flag state dictionary for platform runtime."""
    flags = await list_feature_flags(db)
    return {f.key: f.is_enabled for f in flags}


# ---------------------------------------------------------------------------
# Task 54: Usage Statistics (F-037 / R-011 / D-004 / PRD §13.2 line 1080, §29.4)
# ---------------------------------------------------------------------------
async def get_usage_stats(db: AsyncSession) -> UsageStatsResponse:
    """Calculate real-time system usage telemetry, runs today, latencies, and top users."""
    now = datetime.now(UTC)
    start_of_today = now.replace(hour=0, minute=0, second=0, microsecond=0)

    # 1. Active Users Today (unique distinct users with audit logs or agent runs today)
    audit_users_stmt = (
        select(AuditLog.actor_id)
        .where(
            AuditLog.at >= start_of_today,
            AuditLog.actor_id.is_not(None),
        )
        .distinct()
    )
    audit_user_ids = set((await db.scalars(audit_users_stmt)).all())

    runs_users_stmt = (
        select(AgentRun.user_id)
        .where(
            AgentRun.created_at >= start_of_today,
            AgentRun.user_id.is_not(None),
        )
        .distinct()
    )
    runs_user_ids = set((await db.scalars(runs_users_stmt)).all())

    active_users_today = len(audit_user_ids | runs_user_ids)

    # 2. Agent Runs Today
    runs_stmt = select(AgentRun).where(AgentRun.created_at >= start_of_today)
    runs_today = list((await db.scalars(runs_stmt)).all())

    total_runs = len(runs_today)
    succeeded_runs = sum(1 for r in runs_today if r.status == "succeeded")
    failed_runs = sum(1 for r in runs_today if r.status in ("failed", "blocked"))

    durations: list[float] = [
        (r.ended_at - r.started_at).total_seconds()
        for r in runs_today
        if r.started_at and r.ended_at and r.ended_at >= r.started_at
    ]
    avg_latency = round(sum(durations) / len(durations), 2) if durations else 0.0
    error_rate = round((failed_runs / total_runs * 100), 1) if total_runs > 0 else 0.0

    # 3. 24-Hour Activity Trend (Hourly buckets 00:00 - 23:00)
    hourly_map: dict[str, dict[str, int]] = {
        f"{h:02d}:00": {"total": 0, "succeeded": 0, "failed": 0} for h in range(24)
    }
    for r in runs_today:
        if r.created_at:
            hour_str = f"{r.created_at.hour:02d}:00"
            if hour_str in hourly_map:
                hourly_map[hour_str]["total"] += 1
                if r.status == "succeeded":
                    hourly_map[hour_str]["succeeded"] += 1
                elif r.status in ("failed", "blocked"):
                    hourly_map[hour_str]["failed"] += 1

    runs_per_hour = [
        HourlyRunStat(
            hour=hour,
            total=data["total"],
            succeeded=data["succeeded"],
            failed=data["failed"],
        )
        for hour, data in sorted(hourly_map.items())
    ]

    # 4. Workflows Breakdown
    workflow_map: dict[str, list[AgentRun]] = {}
    for r in runs_today:
        workflow_map.setdefault(r.workflow, []).append(r)

    workflows: list[WorkflowStat] = []
    for wf_name, wf_runs in workflow_map.items():
        wf_total = len(wf_runs)
        wf_failed = sum(1 for r in wf_runs if r.status in ("failed", "blocked"))
        wf_durations = [
            (r.ended_at - r.started_at).total_seconds()
            for r in wf_runs
            if r.started_at and r.ended_at and r.ended_at >= r.started_at
        ]
        wf_avg_lat = round(sum(wf_durations) / len(wf_durations), 2) if wf_durations else 0.0
        wf_fail_pct = round((wf_failed / wf_total * 100), 1) if wf_total > 0 else 0.0
        workflows.append(
            WorkflowStat(
                workflow=wf_name,
                total_runs=wf_total,
                avg_latency_seconds=wf_avg_lat,
                failure_rate_pct=wf_fail_pct,
            )
        )
    workflows.sort(key=lambda w: w.total_runs, reverse=True)

    # 5. Top 5 Users by Runs
    top_users_stmt = (
        select(User, func.count(AgentRun.id).label("run_count"))
        .join(AgentRun, AgentRun.user_id == User.id)
        .where(AgentRun.created_at >= start_of_today)
        .group_by(User.id)
        .order_by(func.count(AgentRun.id).desc())
        .limit(5)
    )
    top_users_rows = (await db.execute(top_users_stmt)).all()
    top_users = [
        TopUserRunStat(
            user_id=u.id,
            name=u.name,
            email=u.email,
            role=u.role,
            run_count=count,
        )
        for u, count in top_users_rows
    ]

    return UsageStatsResponse(
        active_users_today=active_users_today,
        runs_today_total=total_runs,
        runs_today_succeeded=succeeded_runs,
        runs_today_failed=failed_runs,
        avg_latency_seconds=avg_latency,
        error_rate_pct=error_rate,
        runs_per_hour=runs_per_hour,
        workflows=workflows,
        top_users=top_users,
    )
