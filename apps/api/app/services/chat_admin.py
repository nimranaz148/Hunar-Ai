"""Admin side of messaging: inbox over every conversation, reports, broadcasts, access log (v3 P2).

Per the owner's decision (ADR 0003) the admin can review every conversation of both roles. Each
read of a conversation the admin is not part of is logged with a reason (services.chat).
"""

import uuid
from datetime import UTC, datetime

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit_log
from app.models.chat import AdminChatAccessLog, Conversation, Message, Report
from app.models.user import User
from app.schemas.chat import (
    AccessLogRow,
    BroadcastRequest,
    BroadcastResponse,
    ConversationSummary,
    DataRequest,
    DataRequestResponse,
    ReportOut,
    ResolveReportRequest,
)
from app.services.chat import (
    _active_admin_ids,
    _add_participants,
    _conversation,
    chat_provider,
    open_support_conversation,
    summarize,
)
from app.services.notification import notify


async def admin_list_conversations(
    db: AsyncSession,
    admin: User,
    type_: str | None = None,
    status_: str | None = None,
) -> list[ConversationSummary]:
    stmt = select(Conversation)
    if type_:
        stmt = stmt.where(Conversation.type == type_)
    if status_:
        stmt = stmt.where(Conversation.status == status_)
    stmt = stmt.order_by(
        func.coalesce(Conversation.last_message_at, Conversation.created_at).desc()
    ).limit(200)
    rows = (await db.execute(stmt)).scalars()
    return [await summarize(db, c, admin) for c in rows]


async def admin_start_conversation(
    db: AsyncSession, admin: User, user_id: uuid.UUID, body: str
) -> ConversationSummary:
    """Admin writes to any user: a support thread with that user and the admins."""
    target = await db.get(User, user_id)
    if target is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found.")
    if target.role == "super_admin":
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Choose an entrepreneur or a mentor.")
    conversation = Conversation(
        id=uuid.uuid4(),
        type="support",
        status="open",
        title=None,
        created_by=admin.id,
        created_at=datetime.now(UTC),
    )
    db.add(conversation)
    await db.flush()
    await _add_participants(db, conversation, [target.id, *await _active_admin_ids(db)])
    await chat_provider.send(db, conversation, admin, body.strip(), "text")
    await notify(
        db,
        target.id,
        "message",
        "Message from Hunar support",
        body.strip()[:140],
        link=f"/messages/{conversation.id}",
    )
    await record_audit_log(
        db=db,
        action="admin.chat.started",
        actor_id=admin.id,
        actor_role=admin.role,
        target_type="user",
        target_id=str(target.id),
        meta={"conversation_id": str(conversation.id)},
    )
    await db.commit()
    return await summarize(db, conversation, admin)


async def admin_set_status(
    db: AsyncSession, admin: User, conversation_id: uuid.UUID, new_status: str
) -> ConversationSummary:
    conversation = await _conversation(db, conversation_id)
    if conversation.type != "support":
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Only support chats can be resolved.")
    before = conversation.status
    conversation.status = new_status
    conversation.updated_at = datetime.now(UTC)
    await record_audit_log(
        db=db,
        action="admin.chat.status_changed",
        actor_id=admin.id,
        actor_role=admin.role,
        target_type="conversation",
        target_id=str(conversation.id),
        before={"status": before},
        after={"status": new_status},
    )
    await db.commit()
    return await summarize(db, conversation, admin)


async def _report_out(db: AsyncSession, report: Report) -> ReportOut:
    reporter = await db.get(User, report.reporter_id) if report.reporter_id else None
    message = await db.get(Message, report.message_id) if report.message_id else None
    return ReportOut(
        id=report.id,
        conversation_id=report.conversation_id,
        message_id=report.message_id,
        reporter_id=report.reporter_id,
        reporter_name=reporter.name if reporter else None,
        reported_message=message.body if message else None,
        reason=report.reason,
        status=report.status,
        resolution=report.resolution,
        resolution_note=report.resolution_note,
        created_at=report.created_at,
        resolved_at=report.resolved_at,
    )


async def list_reports(db: AsyncSession, status_: str | None = "open") -> list[ReportOut]:
    stmt = select(Report)
    if status_:
        stmt = stmt.where(Report.status == status_)
    rows = (await db.execute(stmt.order_by(Report.created_at.desc()).limit(200))).scalars()
    return [await _report_out(db, r) for r in rows]


async def resolve_report(
    db: AsyncSession, admin: User, report_id: uuid.UUID, payload: ResolveReportRequest
) -> ReportOut:
    report = await db.get(Report, report_id)
    if report is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Report not found.")
    if report.status == "resolved":
        raise HTTPException(status.HTTP_409_CONFLICT, "This report is already resolved.")

    offender: User | None = None
    if payload.action in {"warn", "suspend"}:
        message = await db.get(Message, report.message_id) if report.message_id else None
        offender = await db.get(User, message.sender_id) if message and message.sender_id else None
        if offender is None:
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                "This report is not about a specific message, so there is no one to warn or suspend.",
            )
        if offender.role == "super_admin":
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST, "Admins cannot be warned or suspended here."
            )

    if payload.action == "warn" and offender:
        await notify(
            db,
            offender.id,
            "moderation",
            "A warning from Hunar",
            payload.note
            or "One of your messages broke Hunar's community rules. Please keep chats respectful.",
            link="/messages",
        )
    if payload.action == "suspend" and offender:
        offender.status = "suspended"
        await record_audit_log(
            db=db,
            action="user.suspended",
            actor_id=admin.id,
            actor_role=admin.role,
            target_type="user",
            target_id=str(offender.id),
            meta={"report_id": str(report.id)},
        )

    report.status = "resolved"
    report.resolution = {"warn": "warned", "suspend": "suspended", "dismiss": "dismissed"}[
        payload.action
    ]
    report.resolution_note = payload.note
    report.resolved_by = admin.id
    report.resolved_at = datetime.now(UTC)
    await record_audit_log(
        db=db,
        action="chat.report.resolved",
        actor_id=admin.id,
        actor_role=admin.role,
        target_type="report",
        target_id=str(report.id),
        meta={
            "resolution": report.resolution,
            "offender_id": str(offender.id) if offender else None,
        },
    )
    if report.reporter_id:
        await notify(
            db,
            report.reporter_id,
            "report",
            "Your report was reviewed",
            "Thank you for telling us. The Hunar team has reviewed it.",
            link="/messages",
        )
    await db.commit()
    return await _report_out(db, report)


async def broadcast(db: AsyncSession, admin: User, payload: BroadcastRequest) -> BroadcastResponse:
    stmt = select(User.id).where(User.status == "active", User.role != "super_admin")
    if payload.audience == "role":
        if not payload.role:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Choose a role.")
        stmt = stmt.where(User.role == payload.role)
    elif payload.audience == "cohort":
        if not payload.program_id:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Choose a cohort.")
        stmt = stmt.where(User.program_id == payload.program_id)
    recipients = list((await db.execute(stmt)).scalars())
    if not recipients:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "No active users match this audience.")

    conversation = Conversation(
        id=uuid.uuid4(),
        type="announcement",
        status="open",
        title=payload.title.strip(),
        created_by=admin.id,
        created_at=datetime.now(UTC),
    )
    db.add(conversation)
    await db.flush()
    await _add_participants(db, conversation, [admin.id, *recipients])
    await chat_provider.send(db, conversation, admin, payload.body.strip(), "text")
    for user_id in recipients:
        await notify(
            db,
            user_id,
            "announcement",
            payload.title.strip(),
            payload.body.strip()[:140],
            link=f"/messages/{conversation.id}",
        )
    await record_audit_log(
        db=db,
        action="admin.broadcast.sent",
        actor_id=admin.id,
        actor_role=admin.role,
        target_type="conversation",
        target_id=str(conversation.id),
        meta={
            "audience": payload.audience,
            "role": payload.role,
            "program_id": str(payload.program_id) if payload.program_id else None,
            "recipients": len(recipients),
        },
    )
    await db.commit()
    return BroadcastResponse(conversation_id=conversation.id, recipients=len(recipients))


async def access_log(
    db: AsyncSession, conversation_id: uuid.UUID | None = None
) -> list[AccessLogRow]:
    stmt = select(AdminChatAccessLog, User.name).outerjoin(
        User, User.id == AdminChatAccessLog.admin_id
    )
    if conversation_id:
        stmt = stmt.where(AdminChatAccessLog.conversation_id == conversation_id)
    rows = await db.execute(stmt.order_by(AdminChatAccessLog.created_at.desc()).limit(500))
    return [
        AccessLogRow(
            id=entry.id,
            admin_id=entry.admin_id,
            admin_name=name,
            conversation_id=entry.conversation_id,
            reason=entry.reason,
            report_id=entry.report_id,
            created_at=entry.created_at,
        )
        for entry, name in rows
    ]


async def request_account_data(
    db: AsyncSession, user: User, payload: DataRequest
) -> DataRequestResponse:
    """Account deletion or data export request: lands in her support thread for an admin to act on."""
    summary = await open_support_conversation(db, user)
    conversation = await _conversation(db, summary.id)
    what = "delete my account and its data" if payload.kind == "delete" else "export my data"
    body = f"Request: please {what}." + (
        f"\n\nNote: {payload.note.strip()}" if payload.note else ""
    )
    await chat_provider.send(db, conversation, user, body, "system")
    await record_audit_log(
        db=db,
        action=f"account.{payload.kind}_requested",
        actor_id=user.id,
        actor_role=user.role,
        target_type="user",
        target_id=str(user.id),
        meta={"conversation_id": str(conversation.id)},
    )
    for admin_id in await _active_admin_ids(db):
        await notify(
            db,
            admin_id,
            "support",
            f"Account {payload.kind} request",
            f"{user.name} asked us to {what}.",
            link="/admin/inbox",
        )
    await db.commit()
    return DataRequestResponse(
        conversation_id=conversation.id,
        message="Request received. The Hunar team will reply in your support chat within 7 days.",
    )
