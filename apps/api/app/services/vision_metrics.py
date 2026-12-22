"""Vision extraction service for Instagram and Facebook Insights screenshots (v3 Phase 8 Tasks 108-110).

Accepts PNG/JPG/WebP, strips metadata, enforces daily budgets and vision_metrics feature flags,
handles Urdu/Arabic-Indic numerals, and returns extracted numbers with per-field confidence scores.
"""

import base64
import io
import logging
import re
import uuid
from datetime import date
from pathlib import Path
from typing import Any

from fastapi import HTTPException, status
from PIL import Image
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.budget import DailyLimitReachedError, check_daily_budget
from app.agents.config import PLACEHOLDER_KEYS, agent_config
from app.agents.llm import get_model
from app.agents.runner import KillSwitchActiveError, run_traced
from app.agents.source import mark_template
from app.core.audit import record_audit_log
from app.models.business import Business
from app.models.metrics import MetricsSnapshot
from app.models.user import User
from app.schemas.metrics import (
    ExtractedMetricField,
    ExtractedPeriodField,
    MetricsExtractionResult,
    MetricsSnapshotResponse,
)
from app.services.feature_flags import ensure_enabled

logger = logging.getLogger(__name__)

MAX_SCREENSHOT_BYTES = 5 * 1024 * 1024  # 5 MB
ALLOWED_CONTENT_TYPES = {
    "image/png",
    "image/jpeg",
    "image/jpg",
    "image/webp",
}
SCREENSHOTS_DIR = Path("uploads/screenshots")

# Mapping of Eastern Arabic-Indic / Urdu digits and Arabic-Indic digits to ASCII 0-9
URDU_INDIC_MAP = {
    "۰": "0",
    "۱": "1",
    "۲": "2",
    "۳": "3",
    "۴": "4",
    "۵": "5",
    "۶": "6",
    "۷": "7",
    "۸": "8",
    "۹": "9",
    "٠": "0",
    "١": "1",
    "٢": "2",
    "٣": "3",
    "٤": "4",
    "٥": "5",
    "٦": "6",
    "٧": "7",
    "٨": "8",
    "٩": "9",
    "،": ",",
}


def normalize_urdu_indic_text(text: str) -> str:
    """Convert Urdu and Arabic-Indic numerals to standard ASCII digits 0-9."""
    for urdu_char, ascii_char in URDU_INDIC_MAP.items():
        text = text.replace(urdu_char, ascii_char)
    return text


def parse_metric_number(val: Any) -> int:
    """Parse numeric count string handling commas, K/M multipliers, and Urdu/Indic numerals."""
    if val is None:
        return 0
    if isinstance(val, (int, float)):
        return max(0, int(val))

    raw_str = normalize_urdu_indic_text(str(val)).strip()
    if not raw_str:
        return 0

    # Clean punctuation and common separators
    cleaned = raw_str.replace(",", "").replace(" ", "").replace("+", "")

    # Multipliers
    if cleaned.lower().endswith("k"):
        num_part = re.sub(r"[^\d.]", "", cleaned[:-1])
        try:
            return round(float(num_part) * 1000)
        except ValueError:
            return 0
    if cleaned.lower().endswith("m"):
        num_part = re.sub(r"[^\d.]", "", cleaned[:-1])
        try:
            return round(float(num_part) * 1_000_000)
        except ValueError:
            return 0
    if "ہزار" in raw_str or "hazar" in raw_str.lower():
        num_part = re.sub(r"[^\d.]", "", cleaned)
        try:
            return round(float(num_part) * 1000)
        except ValueError:
            return 0
    if "لاکھ" in raw_str or "lakh" in raw_str.lower():
        num_part = re.sub(r"[^\d.]", "", cleaned)
        try:
            return round(float(num_part) * 100_000)
        except ValueError:
            return 0

    digits_only = re.sub(r"[^\d]", "", cleaned)
    return int(digits_only) if digits_only else 0


def strip_image_metadata(content: bytes) -> tuple[bytes, str]:
    """Validate image format, strip EXIF and all privacy metadata, and return clean bytes + format."""
    try:
        img = Image.open(io.BytesIO(content))
        img_format = (img.format or "PNG").upper()
        if img_format not in ("PNG", "JPEG", "JPG", "WEBP"):
            raise ValueError(f"Unsupported image format: {img_format}")

        # Strip all EXIF, GPS, camera, and device metadata by re-rasterizing pixel buffer
        clean_img = Image.new(img.mode, img.size)
        clean_img.paste(img)

        output_buf = io.BytesIO()
        save_format = (
            "JPEG"
            if img_format in ("JPEG", "JPG")
            else ("WEBP" if img_format == "WEBP" else "PNG")
        )
        clean_img.save(output_buf, format=save_format)
        clean_bytes = output_buf.getvalue()
        return clean_bytes, save_format.lower()
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid image file or unable to strip metadata: {exc}",
        ) from exc


async def extract_metrics_from_screenshot(
    db: AsyncSession,
    *,
    business_id: uuid.UUID,
    user: User,
    file_bytes: bytes,
    filename: str,
    content_type: str,
    test_extraction_override: dict[str, Any] | None = None,
) -> MetricsExtractionResult:
    """Process screenshot, enforce limits, execute vision model extraction, and return proposed fields."""
    # 1. Feature flag check (v3 P8.7)
    await ensure_enabled(db, "vision_metrics", "Screenshot metrics extraction")

    # 2. Daily limit enforcement (v3 P8.7)
    try:
        await check_daily_budget(db, user.id, "vision_metrics")
    except DailyLimitReachedError as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=str(exc),
        ) from exc

    # 3. Ownership verification
    biz = await db.get(Business, business_id)
    if not biz:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Business not found")
    if user.role != "super_admin" and biz.owner_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to log metrics for this business",
        )

    # 4. File type and size limits (v3 P8.1)
    if content_type.lower() not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file type '{content_type}'. Must be PNG, JPEG, or WebP.",
        )
    if len(file_bytes) > MAX_SCREENSHOT_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Screenshot file exceeds 5MB limit.",
        )

    # 5. Strip metadata & save private sanitized copy (v3 P8.1)
    clean_bytes, ext = strip_image_metadata(file_bytes)
    biz_dir = SCREENSHOTS_DIR / str(business_id)
    biz_dir.mkdir(parents=True, exist_ok=True)
    screenshot_id = uuid.uuid4()
    saved_filename = f"{screenshot_id}.{ext}"
    saved_path = biz_dir / saved_filename
    saved_path.write_bytes(clean_bytes)

    screenshot_url = f"/uploads/screenshots/{business_id}/{saved_filename}"

    # 6. Vision extraction. A live model call runs as a traced, metered agent run
    # (agent_steps + daily budget); with no model configured nothing is spent and the
    # entrepreneur fills every field herself.
    if test_extraction_override:
        result = _build_result_from_payload(test_extraction_override, screenshot_url)
    elif not _vision_model_available():
        result = _empty_extraction(screenshot_url)
    else:
        mime = {"jpeg": "image/jpeg", "webp": "image/webp"}.get(ext, "image/png")
        try:
            result, _ = await run_traced(
                db,
                workflow="vision_metrics",
                user_id=user.id,
                business_id=biz.id,
                execute_fn=lambda: _perform_vision_extraction(
                    clean_bytes, mime=mime, screenshot_url=screenshot_url
                ),
                input_summary=f"Insights screenshot {screenshot_id}",
            )
        except DailyLimitReachedError as exc:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(exc)
            ) from exc
        except KillSwitchActiveError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)
            ) from exc

    # Record audit log
    await record_audit_log(
        db,
        action="metrics.screenshot_extracted",
        actor_id=user.id,
        actor_role=user.role,
        target_type="metrics_screenshot",
        target_id=str(screenshot_id),
        program_id=biz.program_id,
        after={
            "screenshot_url": screenshot_url,
            "platform": result.platform,
            "overall_confidence": result.overall_confidence,
            "views": result.views.value,
            "reach": result.reach.value,
        },
        meta={"business_id": str(biz.id)},
    )
    await db.commit()

    return result


VISION_PROMPT = (
    "Read this Instagram or Facebook Insights screenshot and report only numbers you can "
    "actually see. For each metric give the number exactly as shown (keep K/M, Urdu or "
    "Arabic-Indic digits as they appear) and a confidence from 0.0 to 1.0 for how clearly "
    "you can read it. If a metric is not on the screen, leave its value empty and give "
    "confidence 0. Dates: YYYY-MM-DD only if the reporting period is visible."
)


class _VisionMetric(BaseModel):
    value: str | None = Field(description="Number as shown on screen, or null if not visible")
    confidence: float = Field(description="0.0 to 1.0 legibility confidence")


class _VisionOutput(BaseModel):
    platform: str = Field(description="'instagram' or 'facebook'")
    period_start: str | None = Field(description="YYYY-MM-DD if visible, else null")
    period_end: str | None = Field(description="YYYY-MM-DD if visible, else null")
    views: _VisionMetric
    reach: _VisionMetric
    likes: _VisionMetric
    comments: _VisionMetric
    shares: _VisionMetric
    saves: _VisionMetric
    follower_delta: _VisionMetric


def _vision_model_available() -> bool:
    return any(
        key not in PLACEHOLDER_KEYS
        for key in (agent_config.openrouter_api_key, agent_config.gemini_api_key)
    )


async def _perform_vision_extraction(
    image_bytes: bytes,
    *,
    mime: str,
    screenshot_url: str,
) -> MetricsExtractionResult:
    """Send the screenshot itself to the vision model and parse its structured answer.

    If the model call fails, the result is empty (every field at confidence 0) and the run is
    labelled a template, so nothing invented is ever shown as read from the image.
    """
    from agents import Agent, Runner

    data_url = f"data:{mime};base64,{base64.b64encode(image_bytes).decode('ascii')}"
    agent = Agent(
        name="metrics_vision_extractor",
        model=get_model(),
        instructions=(
            "You read Pakistani small-business social media Insights screenshots. "
            "Never guess a number that is not visible."
        ),
        output_type=_VisionOutput,
    )
    try:
        run_output = await Runner.run(
            agent,
            [
                {
                    "role": "user",
                    "content": [
                        {"type": "input_text", "text": VISION_PROMPT},
                        {"type": "input_image", "image_url": data_url, "detail": "high"},
                    ],
                }
            ],
        )
    except Exception:
        logger.warning("Vision model extraction failed; returning empty fields", exc_info=True)
        mark_template()
        return _empty_extraction(screenshot_url)

    output = run_output.final_output
    if not isinstance(output, _VisionOutput):
        mark_template()
        return _empty_extraction(screenshot_url)
    return _build_result_from_payload(output.model_dump(), screenshot_url)


def _parse_period(raw: Any) -> ExtractedPeriodField:
    if not raw:
        return ExtractedPeriodField(value=None, confidence=0.0)
    try:
        return ExtractedPeriodField(value=date.fromisoformat(str(raw)[:10]), confidence=0.9)
    except ValueError:
        return ExtractedPeriodField(value=None, confidence=0.0)


def _build_result_from_payload(
    data: dict[str, Any], screenshot_url: str
) -> MetricsExtractionResult:
    """Turn model output into a typed result. Missing numbers stay 0 at confidence 0."""
    platform = str(data.get("platform") or "instagram").lower()
    if platform not in ("instagram", "facebook"):
        platform = "instagram"

    def _field(key: str) -> ExtractedMetricField:
        raw_val = data.get(key)
        if isinstance(raw_val, dict):
            value_raw = raw_val.get("value")
            conf = float(raw_val.get("confidence") or 0.0)
        else:
            value_raw = raw_val
            conf = float(data.get(f"{key}_confidence", 0.95 if raw_val is not None else 0.0))
        if value_raw is None or str(value_raw).strip() == "":
            return ExtractedMetricField(value=0, confidence=0.0)
        return ExtractedMetricField(
            value=parse_metric_number(value_raw), confidence=max(0.0, min(1.0, conf))
        )

    keys = ("views", "reach", "likes", "comments", "shares", "saves", "follower_delta")
    fields = {key: _field(key) for key in keys}
    avg_conf = round(sum(f.confidence for f in fields.values()) / len(fields), 2)

    return MetricsExtractionResult(
        platform=platform,
        period_start=_parse_period(data.get("period_start")),
        period_end=_parse_period(data.get("period_end")),
        **fields,
        overall_confidence=avg_conf,
        screenshot_url=screenshot_url,
        requires_confirmation=True,  # Mandatory confirmation step (v3 P8.3)
    )


def _empty_extraction(screenshot_url: str) -> MetricsExtractionResult:
    """Nothing could be read: every field is 0 at confidence 0, for manual entry."""
    return MetricsExtractionResult(screenshot_url=screenshot_url, requires_confirmation=True)


async def delete_snapshot_screenshot(
    db: AsyncSession,
    *,
    business_id: uuid.UUID,
    snapshot_id: uuid.UUID,
    user: User,
) -> MetricsSnapshotResponse:
    """Allow entrepreneur to delete screenshot reference for privacy (PRD v3 P8.4)."""
    biz = await db.get(Business, business_id)
    if not biz:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Business not found")
    if user.role != "super_admin" and biz.owner_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to manage metrics for this business",
        )

    snapshot = await db.get(MetricsSnapshot, snapshot_id)
    if not snapshot or snapshot.business_id != business_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Metrics snapshot not found"
        )

    old_url = snapshot.screenshot_url
    if old_url:
        # Delete file if present locally
        clean_rel = old_url.lstrip("/")
        local_file = Path(clean_rel)
        if local_file.exists() and local_file.is_file():
            try:
                local_file.unlink()
            except Exception as exc:
                logger.warning("Failed to delete local screenshot file %s: %s", local_file, exc)

        snapshot.screenshot_url = None
        await record_audit_log(
            db,
            action="metrics.screenshot_deleted",
            actor_id=user.id,
            actor_role=user.role,
            target_type="metrics_snapshot",
            target_id=str(snapshot.id),
            program_id=biz.program_id,
            before={"screenshot_url": old_url},
            after={"screenshot_url": None},
            meta={"business_id": str(biz.id)},
        )
        await db.commit()
        await db.refresh(snapshot)

    # Format title helper
    from app.services.metrics import _to_snapshot_response

    return _to_snapshot_response(snapshot)
