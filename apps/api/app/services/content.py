"""Content domain service layer: 30-Day Content Outline & Calendar Management (F-010, F-011 / PRD §12.3, §36.16)."""

import uuid
from datetime import UTC, date, datetime, timedelta
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.content_team import (
    run_qa_agent,
    run_strategist_agent,
    run_visual_agent,
    run_writer_agent,
)
from app.agents.researcher import run_researcher_agent
from app.agents.runner import run_traced
from app.core.audit import record_audit_log
from app.models.business import Business
from app.models.content import ContentCalendar, ContentItem, ResearchReport
from app.models.user import User
from app.schemas.content import (
    CalendarStatsResponse,
    ContentCalendarResponse,
    ContentCalendarViewResponse,
    ContentItemResponse,
    ContentOutlineActionResponse,
    ContentOutlineGateResponse,
    ResearchReportResponse,
    UpdateContentItemRequest,
)
from app.services.business import get_business_by_id
from app.services.notification import notify


def generate_default_day_briefs(niche: str) -> list[dict[str, Any]]:
    """Generate 30 structured day-brief outlines balanced across pillars and formats."""
    pillars = [
        ("behind_the_scenes", "awareness", "Artisan workspace & material prep process"),
        ("product_showcase", "sales", "Hero collection piece closeup & price details"),
        ("education_tips", "engagement", f"How to choose quality {niche} and care for it"),
        ("social_proof", "leads", "Happy customer reaction and unboxing experience"),
    ]
    formats = ["reel", "carousel", "story", "static"]

    briefs = []
    for day in range(1, 31):
        idx = (day - 1) % len(pillars)
        format_idx = (day - 1) % len(formats)
        pillar, goal, base_idea = pillars[idx]
        fmt = formats[format_idx]

        briefs.append(
            {
                "day": day,
                "format": fmt,
                "pillar": pillar,
                "goal": goal,
                "key_idea": f"Day {day} ({pillar.replace('_', ' ').title()}): {base_idea}",
            }
        )
    return briefs


def get_default_pillars() -> list[dict[str, Any]]:
    return [
        {
            "name": "behind_the_scenes",
            "description": "Crafting process, workshop & packaging",
            "target_percentage": 30,
        },
        {
            "name": "product_showcase",
            "description": "Catalog styling, quality details & prices",
            "target_percentage": 35,
        },
        {
            "name": "education_tips",
            "description": "Care guide, material benefits & customer FAQs",
            "target_percentage": 20,
        },
        {
            "name": "social_proof",
            "description": "Customer reviews, orders dispatched & testimonials",
            "target_percentage": 15,
        },
    ]


def get_default_weekly_themes() -> list[dict[str, Any]]:
    return [
        {
            "week": 1,
            "theme": "Brand Story & Heritage",
            "objective": "Establish authentic founder identity and handmade craft",
        },
        {
            "week": 2,
            "theme": "Craftsmanship & Quality",
            "objective": "Highlight material uniqueness and detail over mass market alternatives",
        },
        {
            "week": 3,
            "theme": "Styling & Practical Value",
            "objective": "Provide everyday inspiration and customer styling tips",
        },
        {
            "week": 4,
            "theme": "Community Love & Conversion",
            "objective": "Showcase customer trust, reviews, and prompt direct inquiries/orders",
        },
    ]


def _business_context(business: Business) -> dict[str, Any]:
    """Plain facts passed to content agents (agents never receive DB handles)."""
    return {
        "name": business.name,
        "niche": business.niche,
        "city": business.city,
        "area": business.area,
        "tone": business.tone,
        "languages": business.languages,
        "platforms": business.platforms,
        "target_customer": business.target_customer,
    }


async def get_or_create_content_calendar(
    db: AsyncSession,
    business: Business,
) -> ContentCalendar:
    """Retrieve existing content calendar or generate default outline."""
    stmt = select(ContentCalendar).where(ContentCalendar.business_id == business.id)
    res = await db.execute(stmt)
    calendar = res.scalar_one_or_none()

    if calendar:
        return calendar

    context = _business_context(business)
    research_row = (
        await db.execute(select(ResearchReport).where(ResearchReport.business_id == business.id))
    ).scalar_one_or_none()
    if research_row:
        context["research"] = {
            "competitors": research_row.competitors,
            "how_to_be_better": research_row.how_to_be_better,
            "hashtags": research_row.hashtags,
        }
    agent_briefs, _ = await run_traced(
        db,
        "content_strategy",
        business.owner_id,
        business.id,
        lambda: run_strategist_agent(context),
    )

    calendar = ContentCalendar(
        business_id=business.id,
        generated_by="ai" if agent_briefs else "template",
        status="awaiting_approval",
        pillars=get_default_pillars(),
        weekly_themes=get_default_weekly_themes(),
        format_distribution={"reels": 40, "carousels": 30, "stories": 20, "static": 10},
        day_briefs=agent_briefs or generate_default_day_briefs(business.niche),
    )
    db.add(calendar)
    await notify(
        db,
        business.owner_id,
        "gate",
        "Your content outline is ready",
        "Review the 30-day outline before captions are written.",
        link="/content/outline",
    )
    await db.commit()
    await db.refresh(calendar)
    return calendar


async def get_or_create_research_report(
    db: AsyncSession,
    business: Business,
) -> ResearchReport:
    """Retrieve existing research report or initialize market research context."""
    stmt = select(ResearchReport).where(ResearchReport.business_id == business.id)
    res = await db.execute(stmt)
    report = res.scalar_one_or_none()

    if report:
        return report

    researched, _ = await run_traced(
        db,
        "content_research",
        business.owner_id,
        business.id,
        lambda: run_researcher_agent(
            business.name, business.niche, business.city, business.target_customer
        ),
    )
    if researched is not None:
        report = ResearchReport(
            business_id=business.id,
            competitors=[c.model_dump() for c in researched.competitors],
            how_to_be_better=researched.how_to_be_better,
            hashtags=researched.hashtags.model_dump(),
            confidence=researched.confidence,
            source_urls=researched.source_urls,
            researched_at=datetime.now(UTC),
        )
        db.add(report)
        await db.commit()
        await db.refresh(report)
        return report

    # No live AI/search available: template placeholder, marked with low confidence.
    report = ResearchReport(
        business_id=business.id,
        competitors=[
            {
                "name": f"{business.niche.title()} Studio Lahore",
                "handle": f"@{business.niche}_lahore",
                "price_point": "mid-high",
                "key_advantage": "Fast 2-day delivery across Pakistan",
            },
            {
                "name": f"Handmade {business.niche.title()} Collective",
                "handle": f"@{business.niche}_craft",
                "price_point": "affordable",
                "key_advantage": "High viral reel engagement with artisan voiceovers",
            },
        ],
        how_to_be_better=[
            "Focus on transparent artisan background and unboxing videos",
            "Offer clear WhatsApp direct inquiry links in bio with 5-minute reply time",
            "Package orders with handwritten Urdu thank-you notes for organic story reposts",
        ],
        hashtags={
            "broad": [f"#{business.niche}pk", "#pakistanientrepreneur", "#handmadepk"],
            "niche": [f"#{business.niche}designs", f"#custom{business.niche}"],
            "local": [f"#{business.city.lower()}creatives", f"#{business.city.lower()}shopping"],
        },
        confidence=0.3,
        source_urls=[
            f"https://instagram.com/explore/tags/{business.niche}pk/",
            f"https://facebook.com/marketplace/{business.city.lower()}",
        ],
        researched_at=datetime.now(UTC),
    )
    db.add(report)
    await db.commit()
    await db.refresh(report)
    return report


async def get_or_create_calendar_items(
    db: AsyncSession,
    calendar: ContentCalendar,
    business: Business,
) -> list[ContentItem]:
    """Retrieve existing 30 content items or generate them based on the calendar outline."""
    stmt = (
        select(ContentItem).where(ContentItem.calendar_id == calendar.id).order_by(ContentItem.day)
    )
    res = await db.execute(stmt)
    items = list(res.scalars().all())

    if items and len(items) == 30:
        return items

    # Only fill the missing days: (calendar_id, day) is unique, so re-creating existing days fails.
    existing_days = {item.day for item in items}
    briefs = calendar.day_briefs or generate_default_day_briefs(business.niche)
    # Day 1's date: continue an existing calendar's dates, otherwise start today.
    base_date = items[0].date - timedelta(days=items[0].day - 1) if items else date.today()
    created_items: list[ContentItem] = []

    # Content Writer -> Visual Prompt -> QA agents (empty dicts when AI is unavailable, in which
    # case the deterministic templates below are used for every day).
    pending = [
        {**b, "day": b.get("day", i + 1)}
        for i, b in enumerate(briefs)
        if b.get("day", i + 1) not in existing_days
    ]
    agent_context = _business_context(business)

    async def _write_posts() -> tuple[dict[int, Any], dict[int, Any], dict[int, Any]]:
        written = await run_writer_agent(agent_context, pending)
        visuals = await run_visual_agent(
            agent_context,
            [{**b, **written[b["day"]].model_dump()} for b in pending if b["day"] in written],
        )
        qa_fixes = await run_qa_agent(
            agent_context, [{"day": d, **w.model_dump()} for d, w in written.items()]
        )
        return written, visuals, qa_fixes

    (written, visuals, qa_fixes), _ = await run_traced(
        db, "content_writing", business.owner_id, business.id, _write_posts
    )

    for i, brief in enumerate(briefs):
        day = brief.get("day", i + 1)
        if day in existing_days:
            continue
        fmt = brief.get("format", "reel")
        pillar = brief.get("pillar", "product_showcase")
        goal = brief.get("goal", "awareness")
        key_idea = brief.get("key_idea", f"Day {day} Showcase")

        hook = f"Day {day}: {key_idea}"
        caption = (
            f"🌟 {business.name} — Day {day} Focus\n\n"
            f"{key_idea}. Har product hamaray {business.city} workshop mein bohut pyar aur mehnat se tayyar hota hai.\n\n"
            f"Dm 'ORDER' karein ya WhatsApp link par click karein."
        )
        cta = "Comment 'ORDER' ya WhatsApp par rabta karein to get direct details!"
        hashtags = [
            f"#{business.niche}pk",
            "#madeinpakistan",
            f"#{business.city.lower()}business",
            "#handcraftedpk",
        ]

        image_prompt: dict[str, Any] = {
            "subject": f"Handcrafted {business.niche} item for {business.name}",
            "style": "warm Pakistani aesthetic photography, soft ambient studio lighting",
            "composition": "close up flatlay with subtle artisan props",
        }
        video_prompt: dict[str, Any] | None = {
            "duration_sec": 15,
            "aspect_ratio": "9:16",
            "scenes": ["Artisan handcrafting", "Finished product reveal", "Packaging with note"],
        }
        if post := written.get(day):
            hook, caption, cta, hashtags = post.hook, post.caption, post.cta, post.hashtags
        if fix := qa_fixes.get(day):
            caption = fix.corrected_caption
        if visual := visuals.get(day):
            image_prompt = {
                "subject": visual.image_subject,
                "style": visual.image_style,
                "composition": visual.image_composition,
            }
            if visual.video_scenes:
                video_prompt = {
                    "duration_sec": 15,
                    "aspect_ratio": "9:16",
                    "scenes": visual.video_scenes,
                }

        item = ContentItem(
            calendar_id=calendar.id,
            day=day,
            date=base_date + timedelta(days=day - 1),
            platform=business.platforms or ["instagram", "facebook"],
            format=fmt,
            pillar=pillar,
            goal=goal,
            hook=hook,
            caption=caption,
            cta=cta,
            hashtags=hashtags,
            best_time_hint="6:30 PM - 8:30 PM",
            image_prompt=image_prompt,
            video_prompt=video_prompt if fmt in ["reel", "story"] else None,
            alt_text=f"Product photography showcasing handcrafted {business.niche} by {business.name}",
            status="approved" if calendar.status == "approved" else "draft",
            # Per post: the Writer may answer for some batches and fail for others.
            generated_by="ai" if day in written else "template",
        )
        db.add(item)
        created_items.append(item)

    await db.commit()
    for item in created_items:
        await db.refresh(item)
    return sorted(items + created_items, key=lambda item: item.day)


async def get_content_outline_gate(
    db: AsyncSession,
    business_id: uuid.UUID,
    user: User,
) -> ContentOutlineGateResponse:
    """Fetch Gate 2 Content Outline and supporting Research Report."""
    business = await get_business_by_id(db, business_id, user)

    calendar = await get_or_create_content_calendar(db, business)
    research = await get_or_create_research_report(db, business)

    return ContentOutlineGateResponse(
        calendar=ContentCalendarResponse.model_validate(calendar),
        research=ResearchReportResponse.model_validate(research),
    )


async def approve_content_outline(
    db: AsyncSession,
    business_id: uuid.UUID,
    user: User,
    request_id: uuid.UUID | None = None,
) -> ContentOutlineActionResponse:
    """Approve Human Gate 2 Content Outline, transition status to approved, and generate 30 items."""
    business = await get_business_by_id(db, business_id, user)

    stmt = select(ContentCalendar).where(ContentCalendar.business_id == business.id)
    res = await db.execute(stmt)
    calendar = res.scalar_one_or_none()

    if not calendar:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Content calendar outline not found for this business.",
        )

    calendar.status = "approved"
    calendar.approved_at = datetime.now(UTC)
    calendar.updated_at = datetime.now(UTC)

    # Automatically generate / seed 30 items upon outline approval
    await get_or_create_calendar_items(db, calendar, business)

    # Record append-only audit event
    await record_audit_log(
        db=db,
        action="content_outline.approved",
        actor_id=user.id,
        actor_role=user.role,
        target_type="content_calendar",
        target_id=str(calendar.id),
        request_id=request_id,
        meta={"business_id": str(business.id), "days_count": len(calendar.day_briefs)},
    )

    await db.commit()
    await db.refresh(calendar)

    return ContentOutlineActionResponse(
        status="approved",
        message="30-Day Content Outline approved successfully. Content Writer and Visual Prompt agents queued.",
        calendar=ContentCalendarResponse.model_validate(calendar),
    )


async def revise_content_outline(
    db: AsyncSession,
    business_id: uuid.UUID,
    user: User,
    notes: str,
    request_id: uuid.UUID | None = None,
) -> ContentOutlineActionResponse:
    """Request revisions for Gate 2 Content Outline with specific feedback notes."""
    business = await get_business_by_id(db, business_id, user)

    stmt = select(ContentCalendar).where(ContentCalendar.business_id == business.id)
    res = await db.execute(stmt)
    calendar = res.scalar_one_or_none()

    if not calendar:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Content calendar outline not found for this business.",
        )

    calendar.status = "revision_requested"
    calendar.revision_notes = notes
    calendar.updated_at = datetime.now(UTC)

    # Record append-only audit event
    await record_audit_log(
        db=db,
        action="content_outline.revision_requested",
        actor_id=user.id,
        actor_role=user.role,
        target_type="content_calendar",
        target_id=str(calendar.id),
        request_id=request_id,
        meta={"business_id": str(business.id), "notes": notes},
    )

    await db.commit()
    await db.refresh(calendar)

    return ContentOutlineActionResponse(
        status="revision_requested",
        message="Revision request sent to Content Strategist with your feedback.",
        calendar=ContentCalendarResponse.model_validate(calendar),
    )


async def get_calendar_view(
    db: AsyncSession,
    business_id: uuid.UUID,
    user: User,
    status_filter: str | None = None,
    format_filter: str | None = None,
    pillar_filter: str | None = None,
) -> ContentCalendarViewResponse:
    """Fetch 30-day Content Calendar view with item cards and progress metrics (F-011)."""
    business = await get_business_by_id(db, business_id, user)
    calendar = await get_or_create_content_calendar(db, business)

    all_items = await get_or_create_calendar_items(db, calendar, business)

    # Compute overall statistics
    stats = CalendarStatsResponse(
        total=len(all_items),
        draft=sum(1 for i in all_items if i.status == "draft"),
        approved=sum(1 for i in all_items if i.status == "approved"),
        posted=sum(1 for i in all_items if i.status == "posted"),
        skipped=sum(1 for i in all_items if i.status == "skipped"),
        needs_review=sum(1 for i in all_items if i.status == "needs_review"),
    )

    # Apply filters if requested
    filtered_items = all_items
    if status_filter:
        filtered_items = [i for i in filtered_items if i.status.lower() == status_filter.lower()]
    if format_filter:
        filtered_items = [i for i in filtered_items if i.format.lower() == format_filter.lower()]
    if pillar_filter:
        filtered_items = [i for i in filtered_items if i.pillar.lower() == pillar_filter.lower()]

    return ContentCalendarViewResponse(
        calendar_id=calendar.id,
        business_id=business.id,
        status=calendar.status,
        items=[ContentItemResponse.model_validate(i) for i in filtered_items],
        stats=stats,
    )


async def update_content_item_status(
    db: AsyncSession,
    business_id: uuid.UUID,
    item_id: uuid.UUID,
    user: User,
    new_status: str,
    post_url: str | None = None,
    request_id: uuid.UUID | None = None,
) -> ContentItemResponse:
    """Update status of a content item (e.g. approve, post, or skip) with audit trail."""
    business = await get_business_by_id(db, business_id, user)

    stmt = (
        select(ContentItem)
        .join(ContentCalendar, ContentItem.calendar_id == ContentCalendar.id)
        .where(ContentItem.id == item_id, ContentCalendar.business_id == business.id)
    )
    res = await db.execute(stmt)
    item = res.scalar_one_or_none()

    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Content item not found for this business calendar.",
        )

    old_status = item.status
    item.status = new_status
    item.updated_at = datetime.now(UTC)

    if new_status == "posted":
        item.posted_at = datetime.now(UTC)
        if post_url:
            item.post_url = post_url

    # Record append-only audit event
    await record_audit_log(
        db=db,
        action="content_item.status_changed",
        actor_id=user.id,
        actor_role=user.role,
        target_type="content_item",
        target_id=str(item.id),
        request_id=request_id,
        meta={
            "business_id": str(business.id),
            "calendar_id": str(item.calendar_id),
            "day": item.day,
            "old_status": old_status,
            "new_status": new_status,
            "post_url": post_url,
        },
    )

    await db.commit()
    await db.refresh(item)

    return ContentItemResponse.model_validate(item)


async def get_content_item(
    db: AsyncSession,
    business_id: uuid.UUID,
    item_id: uuid.UUID,
    user: User,
) -> ContentItemResponse:
    """Fetch single content item detail scoped to business ownership (F-012)."""
    business = await get_business_by_id(db, business_id, user)

    stmt = (
        select(ContentItem)
        .join(ContentCalendar, ContentItem.calendar_id == ContentCalendar.id)
        .where(ContentItem.id == item_id, ContentCalendar.business_id == business.id)
    )
    res = await db.execute(stmt)
    item = res.scalar_one_or_none()

    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Content item not found for this business.",
        )

    return ContentItemResponse.model_validate(item)


async def update_content_item(
    db: AsyncSession,
    business_id: uuid.UUID,
    item_id: uuid.UUID,
    user: User,
    payload: UpdateContentItemRequest,
    request_id: uuid.UUID | None = None,
) -> ContentItemResponse:
    """Full update for content item detail editor (F-012) with audit trail."""
    business = await get_business_by_id(db, business_id, user)

    stmt = (
        select(ContentItem)
        .join(ContentCalendar, ContentItem.calendar_id == ContentCalendar.id)
        .where(ContentItem.id == item_id, ContentCalendar.business_id == business.id)
    )
    res = await db.execute(stmt)
    item = res.scalar_one_or_none()

    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Content item not found for this business.",
        )

    updates_made: dict[str, Any] = {}
    for field in [
        "hook",
        "caption",
        "cta",
        "hashtags",
        "best_time_hint",
        "image_prompt",
        "video_prompt",
        "alt_text",
        "status",
        "date",
    ]:
        val = getattr(payload, field)
        if val is not None:
            updates_made[field] = val
            setattr(item, field, val)

    item.updated_at = datetime.now(UTC)

    # Record append-only audit event
    await record_audit_log(
        db=db,
        action="content_item.updated",
        actor_id=user.id,
        actor_role=user.role,
        target_type="content_item",
        target_id=str(item.id),
        request_id=request_id,
        meta={
            "business_id": str(business.id),
            "calendar_id": str(item.calendar_id),
            "day": item.day,
            "fields_updated": list(updates_made.keys()),
        },
    )

    await db.commit()
    await db.refresh(item)

    return ContentItemResponse.model_validate(item)


async def get_today_content_item(
    db: AsyncSession,
    business_id: uuid.UUID,
    user: User,
) -> ContentItemResponse:
    """Fetch today's scheduled content item, or next upcoming approved post (F-013, W-003)."""
    business = await get_business_by_id(db, business_id, user)

    stmt_cal = select(ContentCalendar).where(ContentCalendar.business_id == business.id)
    res_cal = await db.execute(stmt_cal)
    calendar = res_cal.scalar_one_or_none()
    if not calendar:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No content calendar found for this business.",
        )

    today = date.today()

    # Query 1: Exact date match
    stmt_today = (
        select(ContentItem)
        .where(ContentItem.calendar_id == calendar.id, ContentItem.date == today)
        .order_by(ContentItem.day.asc())
    )
    res_today = await db.execute(stmt_today)
    items_today = res_today.scalars().all()

    if items_today:
        return ContentItemResponse.model_validate(items_today[0])

    # Query 2: Fallback to next upcoming unposted item
    stmt_fallback = (
        select(ContentItem)
        .where(
            ContentItem.calendar_id == calendar.id,
            ContentItem.status != "posted",
            ContentItem.status != "skipped",
        )
        .order_by(ContentItem.date.asc(), ContentItem.day.asc())
    )
    res_fallback = await db.execute(stmt_fallback)
    fallback_items = res_fallback.scalars().all()

    if fallback_items:
        return ContentItemResponse.model_validate(fallback_items[0])

    # Query 3: Any item from calendar
    stmt_any = (
        select(ContentItem)
        .where(ContentItem.calendar_id == calendar.id)
        .order_by(ContentItem.day.desc())
    )
    res_any = await db.execute(stmt_any)
    any_items = res_any.scalars().all()

    if any_items:
        return ContentItemResponse.model_validate(any_items[0])

    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail="No content items available for today.",
    )


async def mark_item_as_posted(
    db: AsyncSession,
    business_id: uuid.UUID,
    item_id: uuid.UUID,
    user: User,
    post_url: str | None = None,
    request_id: uuid.UUID | None = None,
) -> ContentItemResponse:
    """Mark a post item as posted with optional social link and audit logging (F-013, W-003)."""
    business = await get_business_by_id(db, business_id, user)

    stmt = (
        select(ContentItem)
        .join(ContentCalendar, ContentItem.calendar_id == ContentCalendar.id)
        .where(ContentItem.id == item_id, ContentCalendar.business_id == business.id)
    )
    res = await db.execute(stmt)
    item = res.scalar_one_or_none()

    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Content item not found for this business.",
        )

    item.status = "posted"
    item.posted_at = datetime.now(UTC)
    if post_url:
        item.post_url = post_url
    item.updated_at = datetime.now(UTC)

    # Record append-only audit event
    await record_audit_log(
        db=db,
        action="content_item.posted",
        actor_id=user.id,
        actor_role=user.role,
        target_type="content_item",
        target_id=str(item.id),
        request_id=request_id,
        meta={
            "business_id": str(business.id),
            "calendar_id": str(item.calendar_id),
            "day": item.day,
            "post_url": post_url,
            "posted_at": item.posted_at.isoformat(),
        },
    )

    await db.commit()
    await db.refresh(item)

    return ContentItemResponse.model_validate(item)


async def get_research_report(
    db: AsyncSession,
    business_id: uuid.UUID,
    user: User,
) -> ResearchReportResponse:
    """Retrieve competitor teardown and hashtag research report for an entrepreneur's business (F-014)."""
    business = await get_business_by_id(db, business_id, user)
    report = await get_or_create_research_report(db, business)
    return ResearchReportResponse.model_validate(report)


async def regenerate_content_outline(
    db: AsyncSession,
    business_id: uuid.UUID,
    user: User,
    request_id: uuid.UUID | None = None,
) -> ContentCalendarResponse:
    """Re-run the Content Strategist on an outline that is not approved yet (v3 P0.3).

    Lets her replace a template outline once the AI is reachable again. An approved outline is
    left alone: its posts already exist and Gate 2 has been passed.
    """
    business = await get_business_by_id(db, business_id, user)
    calendar = (
        await db.execute(select(ContentCalendar).where(ContentCalendar.business_id == business.id))
    ).scalar_one_or_none()
    if not calendar:
        raise HTTPException(
            status.HTTP_404_NOT_FOUND, "Content outline not found for this business."
        )
    if calendar.status == "approved":
        raise HTTPException(
            status.HTTP_409_CONFLICT, "This outline is already approved and cannot be regenerated."
        )

    context = _business_context(business)
    briefs, _ = await run_traced(
        db,
        "content_strategy",
        user.id,
        business.id,
        lambda: run_strategist_agent(context),
    )
    if briefs:
        calendar.day_briefs = briefs
        calendar.generated_by = "ai"
        calendar.updated_at = datetime.now(UTC)

    await record_audit_log(
        db=db,
        action="content_outline.regenerated",
        actor_id=user.id,
        actor_role=user.role,
        target_type="content_calendar",
        target_id=str(calendar.id),
        request_id=request_id,
        meta={"business_id": str(business.id), "generated_by": calendar.generated_by},
    )
    await db.commit()
    await db.refresh(calendar)
    return ContentCalendarResponse.model_validate(calendar)


async def regenerate_content_item(
    db: AsyncSession,
    business_id: uuid.UUID,
    item_id: uuid.UUID,
    user: User,
    request_id: uuid.UUID | None = None,
) -> ContentItemResponse:
    """Re-write one post with the Content Writer and QA agents (v3 P0.3).

    If the AI is still unavailable the post is returned unchanged, still marked "template".
    """
    business = await get_business_by_id(db, business_id, user)
    item = (
        await db.execute(
            select(ContentItem)
            .join(ContentCalendar, ContentItem.calendar_id == ContentCalendar.id)
            .where(ContentItem.id == item_id, ContentCalendar.business_id == business.id)
        )
    ).scalar_one_or_none()
    if not item:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Content item not found for this business.")
    if item.status == "posted":
        raise HTTPException(status.HTTP_409_CONFLICT, "A posted item cannot be regenerated.")

    context = _business_context(business)
    brief = {
        "day": item.day,
        "format": item.format,
        "pillar": item.pillar,
        "goal": item.goal,
        "key_idea": item.hook,
    }

    async def _rewrite() -> tuple[dict[int, Any], dict[int, Any]]:
        written = await run_writer_agent(context, [brief])
        fixes = await run_qa_agent(
            context, [{"day": d, **w.model_dump()} for d, w in written.items()]
        )
        return written, fixes

    (written, fixes), _ = await run_traced(db, "content_writing", user.id, business.id, _rewrite)
    if post := written.get(item.day):
        item.hook, item.caption, item.cta, item.hashtags = (
            post.hook,
            post.caption,
            post.cta,
            post.hashtags,
        )
        if fix := fixes.get(item.day):
            item.caption = fix.corrected_caption
        item.generated_by = "ai"
        item.updated_at = datetime.now(UTC)

    await record_audit_log(
        db=db,
        action="content_item.regenerated",
        actor_id=user.id,
        actor_role=user.role,
        target_type="content_item",
        target_id=str(item.id),
        request_id=request_id,
        meta={"business_id": str(business.id), "day": item.day, "generated_by": item.generated_by},
    )
    await db.commit()
    await db.refresh(item)
    return ContentItemResponse.model_validate(item)
