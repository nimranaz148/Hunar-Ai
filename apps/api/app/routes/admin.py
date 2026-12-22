"""Super Admin management routes (Tasks 12-16 / PRD §14, §30, §36)."""

import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.dependencies import require_role
from app.core.database import get_db
from app.models.user import User
from app.schemas.admin import (
    AdminAgentRunDetailResponse,
    AdminAgentRunResponse,
    AdminCreateUserRequest,
    AdminCreateUserResponse,
    AdminResetPasswordResponse,
    AdminSpanResponse,
    AdminUpdateUserRequest,
    AdminUserResponse,
    KillSwitchResponse,
    ManualPaymentConfirmRequest,
    ManualPaymentItemResponse,
    ManualPaymentRejectRequest,
    ManualPayoutRequest,
    MentorApprovalActionResponse,
    MentorVerificationCheckItem,
    PaymentLedgerItemResponse,
    PendingMentorApplicationItem,
    PilotDashboardResponse,
    SettingsResponse,
    UpdateSettingsRequest,
    UpdateVerificationCheckRequest,
)
from app.schemas.booking import AgoraUsageResponse
from app.schemas.cohort import (
    CohortDashboardResponse,
    NudgeStalledBusinessResponse,
    StalledListResponse,
)
from app.schemas.common import PaginatedResponse
from app.schemas.feature_flag import FeatureFlagResponse, UpdateFeatureFlagsRequest
from app.schemas.feedback import ClientErrorResponse
from app.schemas.stats import (
    MentorStatsResponse,
    StatsRecomputeResponse,
    TierOverrideRequest,
)
from app.schemas.usage import UsageStatsResponse
from app.services.admin import (
    approve_mentor,
    confirm_manual_payment,
    create_user_by_admin,
    decline_mentor,
    export_audit_logs_csv,
    get_agent_run_detail,
    get_mentor_verification_checks,
    get_public_feature_flags,
    get_settings,
    get_usage_stats,
    list_agent_runs,
    list_audit_logs,
    list_feature_flags,
    list_manual_payments,
    list_payment_ledger,
    list_pending_mentors,
    list_users,
    mark_manual_payout,
    reject_manual_payment,
    reset_password_by_admin,
    toggle_kill_switch,
    update_feature_flags,
    update_mentor_verification_check,
    update_settings,
    update_user_by_admin,
)
from app.services.cohort import (
    get_cohort_dashboard,
    list_stalled_businesses,
    nudge_stalled_business,
)

router = APIRouter(
    prefix="/api/v1/admin",
    tags=["admin"],
    dependencies=[Depends(require_role("super_admin"))],
)


# ---------------------------------------------------------------------------
# Task 12: User Management (F-031)
# ---------------------------------------------------------------------------
@router.get("/users", response_model=PaginatedResponse[AdminUserResponse])
async def get_admin_users(
    role: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
) -> PaginatedResponse[AdminUserResponse]:
    """List users with pagination and role/status filtering."""
    paginated = await list_users(
        db, role=role, status=status_filter, page=page, page_size=page_size
    )
    return PaginatedResponse(
        items=[AdminUserResponse.model_validate(u) for u in paginated.items],
        total=paginated.total,
        page=paginated.page,
        page_size=paginated.page_size,
    )


@router.post("/users", response_model=AdminCreateUserResponse, status_code=status.HTTP_201_CREATED)
async def create_user(
    request: AdminCreateUserRequest,
    current_admin: User = Depends(require_role("super_admin")),
    db: AsyncSession = Depends(get_db),
) -> AdminCreateUserResponse:
    """Create a user with an auto-generated temporary password."""
    user, temp_pw = await create_user_by_admin(db, request, actor_id=current_admin.id)
    return AdminCreateUserResponse(
        user=AdminUserResponse.model_validate(user),
        temporary_password=temp_pw,
    )


@router.patch("/users/{user_id}", response_model=AdminUserResponse)
async def update_user(
    user_id: uuid.UUID,
    request: AdminUpdateUserRequest,
    current_admin: User = Depends(require_role("super_admin")),
    db: AsyncSession = Depends(get_db),
) -> AdminUserResponse:
    """Modify user role, active status, or name."""
    user = await update_user_by_admin(db, user_id, request, actor_id=current_admin.id)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return AdminUserResponse.model_validate(user)


@router.post("/users/{user_id}/reset-password", response_model=AdminResetPasswordResponse)
async def reset_user_password(
    user_id: uuid.UUID,
    current_admin: User = Depends(require_role("super_admin")),
    db: AsyncSession = Depends(get_db),
) -> AdminResetPasswordResponse:
    """Reset user password and force change on next login."""
    temp_pw = await reset_password_by_admin(db, user_id, actor_id=current_admin.id)
    if not temp_pw:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return AdminResetPasswordResponse(user_id=user_id, temporary_password=temp_pw)


# ---------------------------------------------------------------------------
# Task 13: Audit Log Viewer (F-032)
# ---------------------------------------------------------------------------
@router.get("/audit")
async def get_audit_logs(
    actor_id: uuid.UUID | None = Query(default=None),
    action: str | None = Query(default=None),
    from_date: datetime | None = Query(default=None, alias="from"),
    to_date: datetime | None = Query(default=None, alias="to"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
) -> PaginatedResponse[dict[str, object]]:
    """Retrieve paginated audit entries with filtering."""
    paginated = await list_audit_logs(
        db,
        actor_id=actor_id,
        action=action,
        from_date=from_date,
        to_date=to_date,
        page=page,
        page_size=page_size,
    )
    return PaginatedResponse(
        items=[
            {
                "id": log.id,
                "created_at": log.at.isoformat() if log.at else None,
                "actor_id": str(log.actor_id) if log.actor_id else None,
                "action": log.action,
                "target_type": log.target_type,
                "target_id": log.target_id,
                "ip_address": log.ip,
                "meta": log.meta,
            }
            for log in paginated.items
        ],
        total=paginated.total,
        page=paginated.page,
        page_size=paginated.page_size,
    )


@router.get("/audit/export")
async def export_audit_logs(
    actor_id: uuid.UUID | None = Query(default=None),
    action: str | None = Query(default=None),
    from_date: datetime | None = Query(default=None, alias="from"),
    to_date: datetime | None = Query(default=None, alias="to"),
    current_admin: User = Depends(require_role("super_admin")),
    db: AsyncSession = Depends(get_db),
) -> Response:
    """Download filtered audit logs as CSV stream."""
    csv_data = await export_audit_logs_csv(
        db,
        actor_id=actor_id,
        action=action,
        from_date=from_date,
        to_date=to_date,
        admin_id=current_admin.id,
    )
    return Response(
        content=csv_data,
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=audit-logs.csv"},
    )


# ---------------------------------------------------------------------------
# Tasks 14 & 15: Agent Run Explorer & Detail (F-033, F-034)
# ---------------------------------------------------------------------------
@router.get("/runs", response_model=PaginatedResponse[AdminAgentRunResponse])
async def get_agent_runs(
    workflow: str | None = Query(default=None),
    run_status: str | None = Query(default=None, alias="status"),
    user_id: uuid.UUID | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
) -> PaginatedResponse[AdminAgentRunResponse]:
    """Retrieve paginated agent runs for monitoring."""
    paginated = await list_agent_runs(
        db, workflow=workflow, status=run_status, user_id=user_id, page=page, page_size=page_size
    )
    return PaginatedResponse(
        items=[AdminAgentRunResponse.model_validate(r) for r in paginated.items],
        total=paginated.total,
        page=paginated.page,
        page_size=paginated.page_size,
    )


@router.get("/runs/{run_id}", response_model=AdminAgentRunDetailResponse)
async def get_run_detail(
    run_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> AdminAgentRunDetailResponse:
    """Retrieve a single agent workflow run along with all child span steps."""
    run, spans = await get_agent_run_detail(db, run_id)
    if not run:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Agent run not found")
    return AdminAgentRunDetailResponse(
        run=AdminAgentRunResponse.model_validate(run),
        spans=[AdminSpanResponse.model_validate(s) for s in spans],
    )


# ---------------------------------------------------------------------------
# Task 16: System Settings & Kill Switch (F-035)
# ---------------------------------------------------------------------------
@router.get("/settings", response_model=SettingsResponse)
async def read_system_settings(
    db: AsyncSession = Depends(get_db),
) -> SettingsResponse:
    """Read all configuration settings."""
    return await get_settings(db)


@router.patch("/settings", response_model=SettingsResponse)
async def modify_system_settings(
    update: UpdateSettingsRequest,
    current_admin: User = Depends(require_role("super_admin")),
    db: AsyncSession = Depends(get_db),
) -> SettingsResponse:
    """Modify operational settings with audit log."""
    return await update_settings(db, update, actor_id=current_admin.id)


@router.post("/kill-switch", response_model=KillSwitchResponse)
async def toggle_agent_kill_switch(
    current_admin: User = Depends(require_role("super_admin")),
    db: AsyncSession = Depends(get_db),
) -> KillSwitchResponse:
    """Toggle emergency kill switch."""
    active = await toggle_kill_switch(db, actor_id=current_admin.id)
    return KillSwitchResponse(agent_kill_switch=active)


# ---------------------------------------------------------------------------
# Task 44: Mentor Approval (F-030 / PRD §10 W-006, §13.2)
# ---------------------------------------------------------------------------
@router.get("/mentors/pending", response_model=list[PendingMentorApplicationItem])
async def get_pending_mentor_applications(
    db: AsyncSession = Depends(get_db),
    current_admin: User = Depends(require_role("super_admin")),
) -> list[PendingMentorApplicationItem]:
    """Retrieve all pending mentor applications awaiting review (F-030 / PRD §10 W-006)."""
    return await list_pending_mentors(db)


@router.post("/mentors/{mentor_id}/approve", response_model=MentorApprovalActionResponse)
async def approve_mentor_application(
    mentor_id: uuid.UUID,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_admin: User = Depends(require_role("super_admin")),
) -> MentorApprovalActionResponse:
    """Approve a mentor application, unlock Pro panel, and record audit log (F-030)."""
    client_ip = request.client.host if request.client else None
    user_agent = request.headers.get("user-agent")
    return await approve_mentor(
        db,
        mentor_id=mentor_id,
        actor_id=current_admin.id,
        ip=client_ip,
        user_agent=user_agent,
    )


@router.post("/mentors/{mentor_id}/decline", response_model=MentorApprovalActionResponse)
async def decline_mentor_application(
    mentor_id: uuid.UUID,
    request: Request,
    reason: str | None = Query(default=None, description="Optional decline reason"),
    db: AsyncSession = Depends(get_db),
    current_admin: User = Depends(require_role("super_admin")),
) -> MentorApprovalActionResponse:
    """Decline a mentor application and record audit log (F-030)."""
    client_ip = request.client.host if request.client else None
    user_agent = request.headers.get("user-agent")
    return await decline_mentor(
        db,
        mentor_id=mentor_id,
        reason=reason,
        actor_id=current_admin.id,
        ip=client_ip,
        user_agent=user_agent,
    )


# ---------------------------------------------------------------------------
# Task 86: Mentor Verification Checklist (Hunar v3 Phase 3)
# ---------------------------------------------------------------------------
@router.get(
    "/mentors/{mentor_id}/checks",
    response_model=list[MentorVerificationCheckItem],
    summary="Get mentor verification checklist (v3 Phase 3)",
)
async def get_verification_checks(
    mentor_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_admin: User = Depends(require_role("super_admin")),
) -> list[MentorVerificationCheckItem]:
    """Retrieve full verification checklist status for a mentor."""
    return await get_mentor_verification_checks(db, mentor_id=mentor_id)


@router.put(
    "/mentors/{mentor_id}/checks/{check_key}",
    response_model=MentorVerificationCheckItem,
    summary="Update mentor verification check (v3 Phase 3)",
)
async def update_verification_check(
    mentor_id: uuid.UUID,
    check_key: str,
    payload: UpdateVerificationCheckRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_admin: User = Depends(require_role("super_admin")),
) -> MentorVerificationCheckItem:
    """Update check status (passed/failed/pending) and note for a mentor check."""
    client_ip = request.client.host if request.client else None
    user_agent = request.headers.get("user-agent")
    return await update_mentor_verification_check(
        db,
        mentor_id=mentor_id,
        check_key=check_key,
        status_val=payload.status,
        notes=payload.notes,
        actor_id=current_admin.id,
        ip=client_ip,
        user_agent=user_agent,
    )


# ---------------------------------------------------------------------------
# Task 87: Manual Payments & Payment Ledger (Hunar v3 Phase 3)
# ---------------------------------------------------------------------------
@router.get(
    "/payments",
    response_model=list[ManualPaymentItemResponse],
    summary="List manual payments and receipts (v3 Phase 3)",
)
async def list_payments_admin(
    db: AsyncSession = Depends(get_db),
    current_admin: User = Depends(require_role("super_admin")),
) -> list[ManualPaymentItemResponse]:
    """List all manual mode bookings with receipts or payout workflows."""
    return await list_manual_payments(db)


@router.post(
    "/payments/{booking_id}/confirm",
    response_model=ManualPaymentItemResponse,
    summary="Confirm manual payment receipt (v3 Phase 3)",
)
async def confirm_payment_admin(
    booking_id: uuid.UUID,
    payload: ManualPaymentConfirmRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_admin: User = Depends(require_role("super_admin")),
) -> ManualPaymentItemResponse:
    """Admin confirms uploaded receipt, transitioning booking payment to held and creating charge ledger entry."""
    client_ip = request.client.host if request.client else None
    user_agent = request.headers.get("user-agent")
    return await confirm_manual_payment(
        db,
        booking_id=booking_id,
        note=payload.note,
        actor_id=current_admin.id,
        ip=client_ip,
        user_agent=user_agent,
    )


@router.post(
    "/payments/{booking_id}/reject",
    response_model=ManualPaymentItemResponse,
    summary="Reject manual payment receipt (v3 Phase 3)",
)
async def reject_payment_admin(
    booking_id: uuid.UUID,
    payload: ManualPaymentRejectRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_admin: User = Depends(require_role("super_admin")),
) -> ManualPaymentItemResponse:
    """Admin rejects invalid or illegible payment receipt with a reason."""
    client_ip = request.client.host if request.client else None
    user_agent = request.headers.get("user-agent")
    return await reject_manual_payment(
        db,
        booking_id=booking_id,
        reason=payload.reason,
        actor_id=current_admin.id,
        ip=client_ip,
        user_agent=user_agent,
    )


@router.post(
    "/payments/{booking_id}/payout",
    response_model=ManualPaymentItemResponse,
    summary="Mark mentor payout reference (v3 Phase 3)",
)
async def mark_payout_admin(
    booking_id: uuid.UUID,
    payload: ManualPayoutRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_admin: User = Depends(require_role("super_admin")),
) -> ManualPaymentItemResponse:
    """Admin marks mentor payout as paid with bank/Easypaisa reference number."""
    client_ip = request.client.host if request.client else None
    user_agent = request.headers.get("user-agent")
    return await mark_manual_payout(
        db,
        booking_id=booking_id,
        reference=payload.reference,
        note=payload.note,
        actor_id=current_admin.id,
        ip=client_ip,
        user_agent=user_agent,
    )


@router.get(
    "/payments/ledger",
    response_model=list[PaymentLedgerItemResponse],
    summary="View complete payments audit ledger (v3 Phase 3)",
)
async def get_payment_ledger_admin(
    db: AsyncSession = Depends(get_db),
    current_admin: User = Depends(require_role("super_admin")),
) -> list[PaymentLedgerItemResponse]:
    """Retrieve full append-only payment ledger for all charges, refunds, and payouts."""
    return await list_payment_ledger(db)


# ---------------------------------------------------------------------------
# Task 51: Cohort Dashboard (F-028 / D-003)
# ---------------------------------------------------------------------------
@router.get("/cohort/dashboard", response_model=CohortDashboardResponse)
async def get_admin_cohort_dashboard(
    program_id: uuid.UUID | None = Query(
        default=None, description="Optional program/cohort filter UUID"
    ),
    db: AsyncSession = Depends(get_db),
    current_admin: User = Depends(require_role("super_admin")),
) -> CohortDashboardResponse:
    """Retrieve aggregate cohort conversion funnel, KPIs, and stalled business alerts."""
    return await get_cohort_dashboard(db, program_id=program_id)


# ---------------------------------------------------------------------------
# Task 52: Stalled List (F-029)
# ---------------------------------------------------------------------------
@router.get("/cohort/stalled", response_model=StalledListResponse)
async def get_admin_stalled_businesses(
    program_id: uuid.UUID | None = Query(
        default=None, description="Optional program/cohort filter UUID"
    ),
    reason_filter: str | None = Query(
        default=None,
        description="Filter by stalled cause ('all', 'no_post', 'no_metrics', 'overdue_tasks')",
    ),
    search: str | None = Query(
        default=None, description="Search by business name, owner name, or owner email"
    ),
    page: int = Query(default=1, ge=1, description="Page number"),
    page_size: int = Query(default=20, ge=1, le=100, description="Items per page"),
    db: AsyncSession = Depends(get_db),
    current_admin: User = Depends(require_role("super_admin")),
) -> StalledListResponse:
    """Retrieve full paginated and filterable stalled businesses list (PRD §13.2 line 1071 / F-029)."""
    return await list_stalled_businesses(
        db,
        program_id=program_id,
        reason_filter=reason_filter,
        search=search,
        page=page,
        page_size=page_size,
    )


@router.post("/cohort/stalled/{business_id}/nudge", response_model=NudgeStalledBusinessResponse)
async def trigger_admin_stalled_nudge(
    business_id: uuid.UUID,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_admin: User = Depends(require_role("super_admin")),
) -> NudgeStalledBusinessResponse:
    """Record an administrator outreach/nudge event and log to audit trail (F-029)."""
    client_ip = request.client.host if request.client else None
    user_agent = request.headers.get("user-agent")
    return await nudge_stalled_business(
        db,
        business_id=business_id,
        actor_id=current_admin.id,
        ip=client_ip,
        user_agent=user_agent,
    )


# ---------------------------------------------------------------------------
# Task 53: Feature Flags (F-036 / PRD §12.1, §13.2 line 1079, §14.1)
# ---------------------------------------------------------------------------
@router.get("/feature-flags", response_model=list[FeatureFlagResponse])
async def get_admin_feature_flags(
    db: AsyncSession = Depends(get_db),
    current_admin: User = Depends(require_role("super_admin")),
) -> list[FeatureFlagResponse]:
    """Retrieve all system feature flags for super admin management (F-036)."""
    flags = await list_feature_flags(db)
    return [FeatureFlagResponse.model_validate(f) for f in flags]


@router.patch("/feature-flags", response_model=list[FeatureFlagResponse])
async def modify_admin_feature_flags(
    payload: UpdateFeatureFlagsRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_admin: User = Depends(require_role("super_admin")),
) -> list[FeatureFlagResponse]:
    """Update one or more feature flags, record feature_flag.changed audit log, and return list."""
    client_ip = request.client.host if request.client else None
    user_agent = request.headers.get("user-agent")
    updated_flags = await update_feature_flags(
        db,
        update=payload,
        actor_id=current_admin.id,
        ip=client_ip,
        user_agent=user_agent,
    )
    return [FeatureFlagResponse.model_validate(f) for f in updated_flags]


# ---------------------------------------------------------------------------
# Task 54: Usage Statistics (F-037 / R-011 / D-004 / PRD §13.2 line 1080, §29.4)
# ---------------------------------------------------------------------------
@router.get("/usage", response_model=UsageStatsResponse)
async def get_system_usage_stats(
    db: AsyncSession = Depends(get_db),
    current_admin: User = Depends(require_role("super_admin")),
) -> UsageStatsResponse:
    """Retrieve system-wide usage metrics, run activity, latencies, and top users (Task 54 / F-037 / D-004)."""
    return await get_usage_stats(db)


# ---------------------------------------------------------------------------
# Task 92: Admin Agora Minutes Estimate Card (v3 Phase 4)
# ---------------------------------------------------------------------------
@router.get("/agora/usage", response_model=AgoraUsageResponse)
async def get_admin_agora_usage(
    db: AsyncSession = Depends(get_db),
    current_admin: User = Depends(require_role("super_admin")),
) -> AgoraUsageResponse:
    """Retrieve monthly Agora RTC minutes usage and 70% free tier warning guard."""
    from app.services.booking import get_agora_monthly_usage

    return await get_agora_monthly_usage(db)


# ---------------------------------------------------------------------------
# Task 96: Pilot Cohort Conversion Funnel & Dashboard (v3 Phase 5)
# ---------------------------------------------------------------------------
@router.get("/pilot/dashboard", response_model=PilotDashboardResponse)
async def get_admin_pilot_dashboard(
    db: AsyncSession = Depends(get_db),
    current_admin: User = Depends(require_role("super_admin")),
) -> PilotDashboardResponse:
    """Retrieve pilot cohort conversion funnel, engagement stats, and participants."""
    from app.services.pilot import get_pilot_dashboard

    return await get_pilot_dashboard(db)


# ---------------------------------------------------------------------------
# Task 98: Client Errors Telemetry for Pilot (v3 Phase 5)
# ---------------------------------------------------------------------------
@router.get("/pilot/errors", response_model=PaginatedResponse[ClientErrorResponse])
async def get_admin_pilot_client_errors(
    page: int = Query(default=1, ge=1, description="Page number"),
    page_size: int = Query(default=50, ge=1, le=100, description="Items per page"),
    db: AsyncSession = Depends(get_db),
    current_admin: User = Depends(require_role("super_admin")),
) -> PaginatedResponse[ClientErrorResponse]:
    """Retrieve captured client-side frontend errors for pilot cohort monitoring."""
    from app.services.feedback import list_client_errors

    items, total = await list_client_errors(db, page=page, page_size=page_size)
    return PaginatedResponse[ClientErrorResponse](
        items=items,
        total=total,
        page=page,
        page_size=page_size,
    )


# ---------------------------------------------------------------------------
# Task 100: Recompute Track Record and Tiers Job (v3 Phase 6)
# ---------------------------------------------------------------------------
@router.post("/stats/recompute", response_model=StatsRecomputeResponse)
async def trigger_stats_recompute(
    db: AsyncSession = Depends(get_db),
    current_admin: User = Depends(require_role("super_admin")),
) -> StatsRecomputeResponse:
    """Manually trigger nightly batch job to recompute mentor and founder track records (Task 100)."""
    from datetime import UTC, datetime

    from app.services.stats import recompute_all_stats

    mentors, founders, tier_changes = await recompute_all_stats(db)
    return StatsRecomputeResponse(
        mentors_computed=mentors,
        founders_computed=founders,
        tier_changes=tier_changes,
        timestamp=datetime.now(UTC),
    )


# ---------------------------------------------------------------------------
# Task 101: Manual Mentor Tier Override (v3 Phase 6)
# ---------------------------------------------------------------------------
@router.post("/mentors/{mentor_id}/tier-override", response_model=MentorStatsResponse)
async def set_mentor_tier_override(
    mentor_id: uuid.UUID,
    data: TierOverrideRequest,
    db: AsyncSession = Depends(get_db),
    current_admin: User = Depends(require_role("super_admin")),
) -> MentorStatsResponse:
    """Manually override a mentor's tier with audit logging and notification (Task 101)."""
    from app.services.stats import override_mentor_tier

    return await override_mentor_tier(
        db,
        current_admin=current_admin,
        mentor_id=mentor_id,
        data=data,
    )


# ---------------------------------------------------------------------------
# Task 102: List Suspicious Mentors (Anti-Gaming v3 Phase 6)
# ---------------------------------------------------------------------------
@router.get("/mentors/suspicious", response_model=list[MentorStatsResponse])
async def list_suspicious_mentors(
    db: AsyncSession = Depends(get_db),
    current_admin: User = Depends(require_role("super_admin")),
) -> list[MentorStatsResponse]:
    """List mentors flagged for suspicious anti-gaming patterns (Task 102)."""
    from sqlalchemy import select

    from app.models.stats import MentorStats
    from app.services.stats import to_mentor_stats_response

    query = select(MentorStats).where(MentorStats.suspicious_flag.is_(True))
    res = await db.execute(query)
    records = res.scalars().all()
    return [to_mentor_stats_response(s) for s in records]


flags_router = APIRouter(
    prefix="/api/v1/feature-flags",
    tags=["feature-flags"],
)


@flags_router.get("", response_model=dict[str, bool])
async def get_runtime_feature_flags(
    db: AsyncSession = Depends(get_db),
) -> dict[str, bool]:
    """Public runtime read for enabled feature flags."""
    return await get_public_feature_flags(db)
