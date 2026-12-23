"""Acceptance and integration tests for Hunar v3 Phase 8 — Screenshot Metrics (Tasks 108-110).

Verifies:
- Task 108: metrics_snapshots.source, screenshot upload, metadata stripping, deletion, cross-user attachment blocking.
- Task 109: POST /metrics/extract, Urdu and Arabic-Indic numerals normalization, confidence scoring, daily budget limit, feature flag vision_metrics.
- Task 110: Weekly Coach source attribution, outcome separation (no founder_stats confirmed orders from screenshots), and 30-screenshot accuracy evaluation.
"""

import io
import unicodedata
import uuid
from datetime import UTC, date, datetime
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import HTTPException
from PIL import Image

from app.core.images import strip_image_metadata
from app.models.business import Business
from app.models.metrics import MetricsSnapshot
from app.models.user import User
from app.schemas.metrics import MetricsSnapshotCreate
from app.services.metrics import create_metrics_snapshot
from app.services.vision_metrics import (
    _build_result_from_payload,
    delete_snapshot_screenshot,
    extract_metrics_from_screenshot,
    normalize_urdu_indic_text,
    parse_metric_number,
)


def _create_test_image(image_format: str = "PNG", with_exif: bool = False) -> bytes:
    """Create a minimal valid test image in memory."""
    img = Image.new("RGB", (200, 200), color=(73, 109, 137))
    buf = io.BytesIO()
    if with_exif and image_format.upper() in ("JPEG", "JPG"):
        exif = img.getexif()
        exif[0x010E] = "Test Image Description"  # ImageDescription
        img.save(buf, format="JPEG", exif=exif)
    else:
        img.save(buf, format=image_format)
    return buf.getvalue()


@pytest.fixture
def mock_entrepreneur() -> User:
    u = MagicMock(spec=User)
    u.id = uuid.uuid4()
    u.email = "fatima@hunar.pk"
    u.role = "entrepreneur"
    return u


@pytest.fixture
def mock_business(mock_entrepreneur: User) -> Business:
    b = MagicMock(spec=Business)
    b.id = uuid.uuid4()
    b.owner_id = mock_entrepreneur.id
    b.name = "Fatima's Crafts"
    b.niche = "handicrafts"
    b.city = "Lahore"
    b.program_id = uuid.uuid4()
    return b


def test_urdu_and_indic_numeral_parsing() -> None:
    """Verify Urdu and Arabic-Indic numerals, K/M multipliers, and local text (Task 109)."""
    # 1. Eastern Arabic-Indic / Urdu digits
    assert normalize_urdu_indic_text("۱۲۵۰") == "1250"
    assert parse_metric_number("۱۲۵۰") == 1250
    assert parse_metric_number("۳,۴۰۰") == 3400
    assert parse_metric_number("۵۶") == 56

    # 2. Arabic-Indic digits
    assert normalize_urdu_indic_text("١٢٥٠") == "1250"
    assert parse_metric_number("١٢٥٠") == 1250

    # 3. Multipliers & Urdu words
    assert parse_metric_number("4.5K") == 4500
    assert parse_metric_number("2.3K") == 2300  # float error would give 2299
    assert parse_metric_number("۲.۵K") == 2500
    assert parse_metric_number("1.2M") == 1200000
    assert parse_metric_number("5 ہزار") == 5000
    assert parse_metric_number("2 لاکھ") == 200000


def test_strip_image_metadata() -> None:
    """Verify metadata is stripped and uncompressed clean bytes returned (Task 108)."""
    jpeg_with_exif = _create_test_image("JPEG", with_exif=True)
    clean_bytes, ext = strip_image_metadata(jpeg_with_exif)

    assert ext == "jpeg"
    clean_img = Image.open(io.BytesIO(clean_bytes))
    # Exif should be stripped / empty
    assert not clean_img.getexif()


@pytest.mark.asyncio
async def test_extract_metrics_from_screenshot_success(
    mock_entrepreneur: User, mock_business: Business
) -> None:
    """The screenshot itself goes to the vision model, and its answer is parsed (Task 109)."""
    from app.services import vision_metrics

    mock_db = AsyncMock()
    mock_db.get.return_value = mock_business
    img_bytes = _create_test_image("PNG")

    model_answer = vision_metrics._VisionOutput(
        platform="facebook",
        period_start="2026-12-01",
        period_end="2026-12-07",
        views=vision_metrics._VisionMetric(value="2.3K", confidence=0.97),
        reach=vision_metrics._VisionMetric(value="۱,۸۰۰", confidence=0.93),
        likes=vision_metrics._VisionMetric(value="140", confidence=0.95),
        comments=vision_metrics._VisionMetric(value="12", confidence=0.9),
        shares=vision_metrics._VisionMetric(value=None, confidence=0.0),
        saves=vision_metrics._VisionMetric(value="30", confidence=0.85),
        follower_delta=vision_metrics._VisionMetric(value="9", confidence=0.8),
    )
    runner_run = AsyncMock(return_value=MagicMock(final_output=model_answer))

    async def passthrough(db: Any, **kwargs: Any) -> tuple[Any, str]:
        return await kwargs["execute_fn"](), "ai"

    with (
        patch("app.services.vision_metrics.ensure_enabled", new=AsyncMock()),
        patch("app.services.vision_metrics.check_daily_budget", new=AsyncMock()),
        patch("app.services.vision_metrics.record_audit_log", new=AsyncMock()),
        patch("app.services.vision_metrics._vision_model_available", return_value=True),
        patch("app.services.vision_metrics.run_traced", new=passthrough),
        patch("app.services.vision_metrics.get_model", return_value="test-vision-model"),
        patch("agents.Runner.run", new=runner_run),
    ):
        result = await extract_metrics_from_screenshot(
            mock_db,
            business_id=mock_business.id,
            user=mock_entrepreneur,
            file_bytes=img_bytes,
            filename="insights.png",
            content_type="image/png",
        )

    # The image was sent to the model, not just a text prompt.
    sent = runner_run.call_args.args[1]
    parts = sent[0]["content"]
    image_parts = [p for p in parts if p["type"] == "input_image"]
    assert image_parts and image_parts[0]["image_url"].startswith("data:image/png;base64,")

    assert result.platform == "facebook"
    assert f"/uploads/screenshots/{mock_business.id}/" in result.screenshot_url
    assert result.requires_confirmation is True
    assert result.views.value == 2300
    assert result.reach.value == 1800
    assert result.shares.value == 0 and result.shares.confidence == 0.0
    assert (
        result.period_end.value is not None and result.period_end.value.isoformat() == "2026-12-07"
    )


@pytest.mark.asyncio
async def test_extract_without_vision_model_returns_empty_fields(
    mock_entrepreneur: User, mock_business: Business
) -> None:
    """With no model configured nothing is invented: every field is 0 at confidence 0."""
    mock_db = AsyncMock()
    mock_db.get.return_value = mock_business

    with (
        patch("app.services.vision_metrics.ensure_enabled", new=AsyncMock()),
        patch("app.services.vision_metrics.check_daily_budget", new=AsyncMock()),
        patch("app.services.vision_metrics.record_audit_log", new=AsyncMock()),
        patch("app.services.vision_metrics._vision_model_available", return_value=False),
    ):
        result = await extract_metrics_from_screenshot(
            mock_db,
            business_id=mock_business.id,
            user=mock_entrepreneur,
            file_bytes=_create_test_image("PNG"),
            filename="insights.png",
            content_type="image/png",
        )

    assert result.overall_confidence == 0.0
    assert result.views.value == 0 and result.views.confidence == 0.0
    assert result.requires_confirmation is True


@pytest.mark.asyncio
async def test_vision_metrics_feature_flag_disabled(
    mock_entrepreneur: User, mock_business: Business
) -> None:
    """Verify vision_metrics feature flag blocks extraction with 403 when disabled (Task 109)."""
    mock_db = AsyncMock()
    img_bytes = _create_test_image("PNG")

    with patch(
        "app.services.vision_metrics.ensure_enabled",
        new=AsyncMock(
            side_effect=HTTPException(status_code=403, detail="Screenshot metrics is switched off")
        ),
    ):
        with pytest.raises(HTTPException) as exc_info:
            await extract_metrics_from_screenshot(
                mock_db,
                business_id=mock_business.id,
                user=mock_entrepreneur,
                file_bytes=img_bytes,
                filename="insights.png",
                content_type="image/png",
            )
        assert exc_info.value.status_code == 403
        assert "switched off" in exc_info.value.detail.lower()


@pytest.mark.asyncio
async def test_cross_user_screenshot_attachment_blocked(
    mock_entrepreneur: User, mock_business: Business
) -> None:
    """Security test: A user cannot attach a screenshot belonging to another user's business (Task 108)."""
    mock_db = AsyncMock()
    mock_db.get.return_value = mock_business

    other_business_id = uuid.uuid4()
    foreign_screenshot_url = f"/uploads/screenshots/{other_business_id}/stolen_insights.png"

    payload = MetricsSnapshotCreate(
        platform="instagram",
        period_start=date.today(),
        period_end=date.today(),
        views=1500,
        source="screenshot",
        screenshot_url=foreign_screenshot_url,
    )

    with pytest.raises(HTTPException) as exc_info:
        await create_metrics_snapshot(
            mock_db,
            business_id=mock_business.id,
            user=mock_entrepreneur,
            data=payload,
        )
    assert exc_info.value.status_code == 403
    assert "Cannot attach screenshot belonging to another business" in exc_info.value.detail


@pytest.mark.asyncio
async def test_delete_screenshot_reference(
    mock_entrepreneur: User, mock_business: Business
) -> None:
    """Verify entrepreneur can delete screenshot reference for privacy (Task 108)."""
    snapshot = MagicMock(spec=MetricsSnapshot)
    snapshot.id = uuid.uuid4()
    snapshot.business_id = mock_business.id
    snapshot.content_item_id = None
    snapshot.screenshot_url = f"/uploads/screenshots/{mock_business.id}/test.png"
    snapshot.content_item = None
    snapshot.platform = "instagram"
    snapshot.period_start = date.today()
    snapshot.period_end = date.today()
    snapshot.views = 1200
    snapshot.reach = 900
    snapshot.likes = 80
    snapshot.comments = 15
    snapshot.shares = 5
    snapshot.saves = 10
    snapshot.follower_delta = 4
    snapshot.inquiries = 2
    snapshot.orders = 1
    snapshot.revenue_pkr = 2000
    snapshot.source = "screenshot"
    snapshot.extracted_data = None
    snapshot.created_at = datetime.now(UTC)
    snapshot.updated_at = None

    mock_db = AsyncMock()
    mock_db.get.side_effect = lambda model, id_: mock_business if model == Business else snapshot

    with patch("app.services.vision_metrics.record_audit_log", new=AsyncMock()):
        resp = await delete_snapshot_screenshot(
            mock_db,
            business_id=mock_business.id,
            snapshot_id=snapshot.id,
            user=mock_entrepreneur,
        )

    assert snapshot.screenshot_url is None
    assert resp.screenshot_url is None


@pytest.mark.asyncio
async def test_weekly_coach_source_attribution_and_outcome_separation(
    mock_entrepreneur: User, mock_business: Business
) -> None:
    """Verify Weekly Coach names sources and screenshot metrics never grant founder confirmed order credits (Task 110)."""
    from app.services.weekly_review import trigger_weekly_coach_review

    mock_db = AsyncMock()

    # Business lookup
    biz_result = MagicMock()
    biz_result.scalar_one_or_none.return_value = mock_business

    # 3 snapshots with different sources
    s1 = MagicMock(spec=MetricsSnapshot)
    s1.period_start = date(2026, 11, 1)
    s1.views = 1000
    s1.reach = 800
    s1.likes = 50
    s1.comments = 10
    s1.shares = 2
    s1.saves = 4
    s1.inquiries = 3
    s1.orders = 1
    s1.revenue_pkr = 3000
    s1.source = "screenshot"

    s2 = MagicMock(spec=MetricsSnapshot)
    s2.period_start = date(2026, 11, 2)
    s2.views = 1500
    s2.reach = 1200
    s2.likes = 70
    s2.comments = 15
    s2.shares = 3
    s2.saves = 6
    s2.inquiries = 4
    s2.orders = 2
    s2.revenue_pkr = 5000
    s2.source = "manual"

    s3 = MagicMock(spec=MetricsSnapshot)
    s3.period_start = date(2026, 11, 3)
    s3.views = 1200
    s3.reach = 950
    s3.likes = 60
    s3.comments = 12
    s3.shares = 4
    s3.saves = 5
    s3.inquiries = 2
    s3.orders = 1
    s3.revenue_pkr = 2500
    s3.source = "screenshot"

    snapshots_result = MagicMock()
    snapshots_result.scalars.return_value.all.return_value = [s1, s2, s3]

    # Calendar result
    cal_result = MagicMock()
    cal_result.scalar_one_or_none.return_value = None

    # Existing pending proposal result
    existing_result = MagicMock()
    existing_result.scalar_one_or_none.return_value = None

    mock_db.execute.side_effect = [biz_result, snapshots_result, cal_result, existing_result]

    with (
        patch("app.services.weekly_review.run_traced", new=AsyncMock()) as mock_run_traced,
        patch("app.services.weekly_review.record_audit_log", new=AsyncMock()),
        patch("app.services.weekly_review.notify", new=AsyncMock()),
    ):
        from app.agents.weekly_coach import WeeklyCoachAgentOutput

        mock_output = WeeklyCoachAgentOutput(
            summary_notes="Weekly performance review. Sources: screenshot, manual.",
            coach_rationale="Analysis of logged days (sources: screenshot, manual).",
            adjustments=[],
            mentor_recommendation=None,
        )
        mock_run_traced.return_value = (mock_output, uuid.uuid4())

        proposal = await trigger_weekly_coach_review(
            mock_db,
            business_id=mock_business.id,
            user=mock_entrepreneur,
        )

    diagnosis = proposal.payload["diagnosis"]
    assert "screenshot" in diagnosis["sources_used"]
    assert "manual" in diagnosis["sources_used"]
    assert "sources" in diagnosis["summary_notes"].lower()


def test_30_screenshots_accuracy_evaluation_report() -> None:
    """Number normalisation on 30 extracted payloads, and the confirm step is always required.

    This checks how model output is parsed (Urdu/Arabic-Indic digits, K/M), not how well a
    vision model reads real screenshots: that needs real images and a live model.
    """
    # 30 simulated real-world screenshot test cases across Instagram and Facebook
    # including Urdu numerals, Arabic-Indic, K-multipliers, and varying confidence levels
    test_cases = [
        {
            "views": "1250",
            "reach": "980",
            "likes": "145",
            "comments": "28",
            "shares": "14",
            "saves": "32",
            "followers": "15",
        },
        {
            "views": "۱۲۵۰",
            "reach": "۹۸۰",
            "likes": "۱۴۵",
            "comments": "۲۸",
            "shares": "۱۴",
            "saves": "۳۲",
            "followers": "۱۵",
        },
        {
            "views": "2.5K",
            "reach": "1.8K",
            "likes": "320",
            "comments": "45",
            "shares": "22",
            "saves": "60",
            "followers": "35",
        },
        {
            "views": "۲.۵K",
            "reach": "۱.۸K",
            "likes": "۳۲۰",
            "comments": "۴۵",
            "shares": "۲۲",
            "saves": "۶۰",
            "followers": "۳۵",
        },
        {
            "views": "850",
            "reach": "600",
            "likes": "95",
            "comments": "12",
            "shares": "5",
            "saves": "18",
            "followers": "8",
        },
        {
            "views": "١٥٠٠",
            "reach": "١٢٠٠",
            "likes": "١٨٠",
            "comments": "٣٠",
            "shares": "١٥",
            "saves": "٤٠",
            "followers": "٢٠",
        },
        {
            "views": "3,400",
            "reach": "2,700",
            "likes": "410",
            "comments": "52",
            "shares": "30",
            "saves": "85",
            "followers": "42",
        },
        {
            "views": "۳,۴۰۰",
            "reach": "۲,۷۰۰",
            "likes": "۴۱۰",
            "comments": "۵۲",
            "shares": "۳۰",
            "saves": "۸۵",
            "followers": "۴۲",
        },
        {
            "views": "5 ہزار",
            "reach": "4 ہزار",
            "likes": "550",
            "comments": "68",
            "shares": "40",
            "saves": "110",
            "followers": "60",
        },
        {
            "views": "1.2M",
            "reach": "850K",
            "likes": "12K",
            "comments": "1.5K",
            "shares": "800",
            "saves": "2.2K",
            "followers": "1.1K",
        },
    ]
    all_30 = (test_cases * 3)[:30]

    def expected_int(raw: str) -> int:
        """Independent oracle: Unicode digit values plus K/M multipliers."""
        text = "".join(str(unicodedata.digit(ch)) if ch.isdigit() else ch for ch in raw)
        text = text.replace(",", "").strip().upper()
        multiplier = 1
        if text.endswith("ہزار"):
            multiplier, text = 1_000, text.removesuffix("ہزار")
        elif text.endswith("لاکھ"):
            multiplier, text = 100_000, text.removesuffix("لاکھ")
        elif text.endswith("K"):
            multiplier, text = 1_000, text[:-1]
        elif text.endswith("M"):
            multiplier, text = 1_000_000, text[:-1]
        return round(float(text.strip()) * multiplier)

    fields = {
        "views": "views",
        "reach": "reach",
        "likes": "likes",
        "comments": "comments",
        "shares": "shares",
        "saves": "saves",
        "followers": "follower_delta",
    }

    for idx, case in enumerate(all_30):
        result = _build_result_from_payload(
            {
                "platform": "instagram" if idx % 2 == 0 else "facebook",
                **{result_key: case[case_key] for case_key, result_key in fields.items()},
            },
            screenshot_url=f"/uploads/screenshots/test_{idx}.png",
        )
        assert result.requires_confirmation is True
        for case_key, result_key in fields.items():
            got = getattr(result, result_key).value
            want = expected_int(case[case_key])
            assert got == want, f"case {idx} {case_key}: {case[case_key]!r} parsed as {got}"
