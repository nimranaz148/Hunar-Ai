"""Order, Shop, and Customer Confirmation services (v3 Phase 7 Tasks 103-107)."""

import logging
import re
import secrets
import urllib.parse
import uuid
from datetime import UTC, datetime, timedelta

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit_log
from app.core.images import strip_image_metadata
from app.core.storage import PRODUCT_PHOTO_URL_PREFIX, product_photos_dir
from app.models.business import Business, Product
from app.models.order import Order
from app.models.stats import FounderStats
from app.models.user import User
from app.schemas.order import (
    CustomerConfirmRequest,
    CustomerConfirmResponse,
    OrderCreateRequest,
    OrderMetricsResponse,
    OrderResponse,
    ProductPhotoUploadResponse,
    ShopBusinessResponse,
    ShopProductResponse,
    ShopSettingsResponse,
    ShopSettingsUpdateRequest,
)
from app.services.feature_flags import ensure_enabled
from app.services.notification import create_notification

logger = logging.getLogger(__name__)


def slugify(text: str) -> str:
    """Generate a clean URL-friendly slug from a string."""
    cleaned = re.sub(r"[^\w\s-]", "", text.strip().lower())
    slug = re.sub(r"[-\s]+", "-", cleaned)
    return slug or f"shop-{secrets.token_hex(4)}"


def sanitize_phone_for_whatsapp(phone: str | None) -> str:
    """Normalize phone number to international Pakistani WhatsApp format."""
    if not phone:
        return ""
    digits = re.sub(r"\D", "", phone)
    if digits.startswith("03"):
        digits = "92" + digits[1:]
    elif digits.startswith("3") and len(digits) == 10:
        digits = "92" + digits
    return digits


def build_whatsapp_url(phone: str | None, message: str) -> str:
    """Construct a wa.me direct messaging link."""
    clean_phone = sanitize_phone_for_whatsapp(phone)
    encoded_text = urllib.parse.quote(message)
    if clean_phone:
        return f"https://wa.me/{clean_phone}?text={encoded_text}"
    return f"https://wa.me/?text={encoded_text}"


async def get_or_create_business_slug(db: AsyncSession, business: Business) -> str:
    """Ensure a business has a unique slug."""
    if business.slug:
        return business.slug

    base_slug = slugify(business.name)
    candidate = base_slug
    counter = 1

    while True:
        existing = await db.execute(
            select(Business).where(Business.slug == candidate, Business.id != business.id)
        )
        if not existing.scalar_one_or_none():
            break
        counter += 1
        candidate = f"{base_slug}-{counter}"

    business.slug = candidate
    await db.flush()
    return candidate


# -------------------------------------------------------------------------
# Public Shop Services (Task 103)
# -------------------------------------------------------------------------


async def get_public_shop_by_slug(db: AsyncSession, slug: str) -> ShopBusinessResponse:
    """Retrieve public shop by slug, verifying feature flag and building WhatsApp order links."""
    await ensure_enabled(db, "shop_pages", "Public shop pages")

    normalized_slug = slug.strip().lower()
    res = await db.execute(select(Business).where(Business.slug == normalized_slug))
    business = res.scalar_one_or_none()

    if not business:
        # Fallback: check matching slugified name
        all_biz_res = await db.execute(select(Business))
        for b in all_biz_res.scalars().all():
            if slugify(b.name) == normalized_slug:
                business = b
                break

    if not business:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Shop '{slug}' was not found.",
        )

    # Load active products
    prod_res = await db.execute(
        select(Product).where(Product.business_id == business.id).order_by(Product.name.asc())
    )
    products = prod_res.scalars().all()

    phone_to_use = business.whatsapp_phone

    shop_products = []
    for p in products:
        msg = f"Assalam-o-Alaikum! I would like to order '{p.name}' (Rs {p.price_pkr:,}) from your shop on Hunar."
        shop_products.append(
            ShopProductResponse(
                id=p.id,
                name=p.name,
                description=p.description,
                price_pkr=p.price_pkr,
                image_url=p.image_url,
                order_whatsapp_url=build_whatsapp_url(phone_to_use, msg),
            )
        )

    general_msg = f"Assalam-o-Alaikum! I am visiting your '{business.name}' shop on Hunar and have an inquiry."

    return ShopBusinessResponse(
        id=business.id,
        name=business.name,
        slug=business.slug or slugify(business.name),
        niche=business.niche,
        city=business.city,
        tagline=business.tagline,
        target_customer=business.target_customer,
        whatsapp_phone=business.whatsapp_phone if business.show_whatsapp_phone else None,
        whatsapp_link=build_whatsapp_url(phone_to_use, general_msg),
        show_whatsapp_phone=business.show_whatsapp_phone,
        shop_opt_in_search=business.shop_opt_in_search,
        products=shop_products,
    )


async def get_shop_settings(db: AsyncSession, current_user: User) -> ShopSettingsResponse:
    """Retrieve the entrepreneur's current shop settings."""
    biz_res = await db.execute(select(Business).where(Business.owner_id == current_user.id))
    business = biz_res.scalar_one_or_none()
    if not business:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Business profile has not been created yet.",
        )

    slug = await get_or_create_business_slug(db, business)

    return ShopSettingsResponse(
        business_id=business.id,
        name=business.name,
        slug=slug,
        tagline=business.tagline,
        whatsapp_phone=business.whatsapp_phone,
        show_whatsapp_phone=business.show_whatsapp_phone,
        shop_opt_in_search=business.shop_opt_in_search,
        public_url=f"/s/{slug}",
    )


async def update_shop_settings(
    db: AsyncSession, current_user: User, payload: ShopSettingsUpdateRequest
) -> ShopSettingsResponse:
    """Update slug, WhatsApp phone, and privacy settings for entrepreneur's shop."""
    biz_res = await db.execute(select(Business).where(Business.owner_id == current_user.id))
    business = biz_res.scalar_one_or_none()
    if not business:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Business profile has not been created yet.",
        )

    if payload.slug is not None:
        new_slug = slugify(payload.slug)
        existing = await db.execute(
            select(Business).where(Business.slug == new_slug, Business.id != business.id)
        )
        if existing.scalar_one_or_none():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Shop slug '{new_slug}' is already taken. Please pick another.",
            )
        business.slug = new_slug

    if payload.tagline is not None:
        business.tagline = payload.tagline.strip() or None
    if payload.whatsapp_phone is not None:
        business.whatsapp_phone = payload.whatsapp_phone.strip() or None
    if payload.show_whatsapp_phone is not None:
        business.show_whatsapp_phone = payload.show_whatsapp_phone
    if payload.shop_opt_in_search is not None:
        business.shop_opt_in_search = payload.shop_opt_in_search

    await db.flush()

    await record_audit_log(
        db,
        action="shop.settings_updated",
        actor_id=current_user.id,
        target_type="business",
        target_id=str(business.id),
        after={
            "slug": business.slug,
            "whatsapp_phone": business.whatsapp_phone,
            "show_whatsapp_phone": business.show_whatsapp_phone,
            "shop_opt_in_search": business.shop_opt_in_search,
        },
    )

    slug = business.slug or slugify(business.name)
    return ShopSettingsResponse(
        business_id=business.id,
        name=business.name,
        slug=slug,
        tagline=business.tagline,
        whatsapp_phone=business.whatsapp_phone,
        show_whatsapp_phone=business.show_whatsapp_phone,
        shop_opt_in_search=business.shop_opt_in_search,
        public_url=f"/s/{slug}",
    )


# -------------------------------------------------------------------------
# Product Photo Upload (Task 104)
# -------------------------------------------------------------------------

ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_IMAGE_SIZE = 5 * 1024 * 1024  # 5 MB


async def upload_product_photo(
    db: AsyncSession,
    current_user: User,
    product_id: uuid.UUID,
    file_bytes: bytes,
    filename: str,
    content_type: str,
) -> ProductPhotoUploadResponse:
    """Validate and upload a product photo."""
    if content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported image type '{content_type}'. Must be PNG, JPEG, or WEBP.",
        )

    if len(file_bytes) > MAX_IMAGE_SIZE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Image size exceeds the maximum limit of 5 MB ({len(file_bytes) // 1024} KB).",
        )

    # Verify product belongs to user's business
    res = await db.execute(
        select(Product)
        .join(Business, Product.business_id == Business.id)
        .where(Product.id == product_id, Business.owner_id == current_user.id)
    )
    product = res.scalar_one_or_none()
    if not product:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product not found or you do not have permission to edit it.",
        )

    # Decode the image (rejects non-images) and strip EXIF/GPS: a phone photo of a product
    # taken at home must not publish the home's location on a public shop page.
    clean_bytes, image_format = strip_image_metadata(file_bytes)
    ext = {"jpeg": ".jpg", "webp": ".webp"}.get(image_format, ".png")
    safe_name = f"{product_id}_{secrets.token_hex(4)}{ext}"

    photos_dir = product_photos_dir()
    try:
        photos_dir.mkdir(parents=True, exist_ok=True)
        (photos_dir / safe_name).write_bytes(clean_bytes)
    except OSError as exc:
        logger.exception("Could not save product photo %s", safe_name)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Could not save the photo right now. Please try again.",
        ) from exc
    relative_url = f"{PRODUCT_PHOTO_URL_PREFIX}{safe_name}"

    product.image_url = relative_url
    await db.flush()

    return ProductPhotoUploadResponse(
        product_id=product.id,
        image_url=relative_url,
        message="Product photo uploaded successfully.",
    )


# -------------------------------------------------------------------------
# Order Management & Logging (Task 105)
# -------------------------------------------------------------------------


def to_order_response(order: Order) -> OrderResponse:
    """Format an Order ORM instance into OrderResponse."""
    conf_token = getattr(order, "confirm_token", None)
    conf_url = f"/c/{conf_token}" if conf_token else None
    return OrderResponse(
        id=getattr(order, "id", None) or uuid.uuid4(),
        business_id=getattr(order, "business_id", None) or uuid.uuid4(),
        product_id=getattr(order, "product_id", None),
        product_name=order.product.name if order.product is not None else None,
        quantity=getattr(order, "quantity", 1) or 1,
        amount_pkr=getattr(order, "amount_pkr", 0) or 0,
        status=getattr(order, "status", "inquiry") or "inquiry",
        source=getattr(order, "source", "self") or "self",
        customer_name=getattr(order, "customer_name", None),
        customer_phone=getattr(order, "customer_phone", None),
        confirm_token=conf_token,
        confirmation_url=conf_url,
        token_expires_at=getattr(order, "token_expires_at", None),
        confirmed_at=getattr(order, "confirmed_at", None),
        rating=getattr(order, "rating", None),
        feedback_text=getattr(order, "feedback_text", None),
        created_at=getattr(order, "created_at", None) or datetime.now(UTC),
        updated_at=getattr(order, "updated_at", None),
    )


async def create_order(
    db: AsyncSession, current_user: User, payload: OrderCreateRequest
) -> OrderResponse:
    """Create a new order log entry (Task 105)."""
    biz_res = await db.execute(select(Business).where(Business.owner_id == current_user.id))
    business = biz_res.scalar_one_or_none()
    if not business:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Business profile has not been created yet.",
        )

    if payload.product_id:
        p_res = await db.execute(
            select(Product).where(
                Product.id == payload.product_id, Product.business_id == business.id
            )
        )
        if not p_res.scalar_one_or_none():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Selected product does not belong to your business.",
            )

    token = None
    token_expiry = None
    now = datetime.now(UTC)
    if payload.status == "delivered":
        token = secrets.token_urlsafe(24)
        token_expiry = now + timedelta(days=14)

    order = Order(
        id=uuid.uuid4(),
        business_id=business.id,
        product_id=payload.product_id,
        quantity=payload.quantity,
        amount_pkr=payload.amount_pkr,
        status=payload.status,
        source="self",
        customer_name=payload.customer_name.strip() if payload.customer_name else None,
        customer_phone=payload.customer_phone.strip() if payload.customer_phone else None,
        confirm_token=token,
        token_expires_at=token_expiry,
        created_at=now,
    )

    db.add(order)
    await db.flush()
    await db.refresh(order, ["product"])

    await record_audit_log(
        db,
        action="order.created",
        actor_id=current_user.id,
        target_type="order",
        target_id=str(order.id),
        after={
            "amount_pkr": order.amount_pkr,
            "status": order.status,
            "source": order.source,
        },
    )

    return to_order_response(order)


async def list_orders(
    db: AsyncSession,
    current_user: User,
    status_filter: str | None = None,
    source_filter: str | None = None,
) -> list[OrderResponse]:
    """List orders belonging to current user's business."""
    biz_res = await db.execute(select(Business).where(Business.owner_id == current_user.id))
    business = biz_res.scalar_one_or_none()
    if not business:
        return []

    stmt = select(Order).where(Order.business_id == business.id).order_by(Order.created_at.desc())

    if status_filter:
        stmt = stmt.where(Order.status == status_filter)
    if source_filter:
        stmt = stmt.where(Order.source == source_filter)

    res = await db.execute(stmt)
    orders = res.scalars().all()
    return [to_order_response(o) for o in orders]


async def get_order_by_id(
    db: AsyncSession, current_user: User, order_id: uuid.UUID
) -> OrderResponse:
    """Retrieve single order verifying ownership."""
    res = await db.execute(
        select(Order)
        .join(Business, Order.business_id == Business.id)
        .where(Order.id == order_id, Business.owner_id == current_user.id)
    )
    order = res.scalar_one_or_none()
    if not order:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Order not found.",
        )
    return to_order_response(order)


async def update_order_status(
    db: AsyncSession, current_user: User, order_id: uuid.UUID, new_status: str
) -> OrderResponse:
    """Update status of an order and issue confirmation token if delivered."""
    res = await db.execute(
        select(Order)
        .join(Business, Order.business_id == Business.id)
        .where(Order.id == order_id, Business.owner_id == current_user.id)
    )
    order = res.scalar_one_or_none()
    if not order:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Order not found.",
        )

    order.status = new_status
    if (
        new_status == "delivered"
        and not order.confirm_token
        and order.source != "customer_confirmed"
    ):
        order.confirm_token = secrets.token_urlsafe(24)
        order.token_expires_at = datetime.now(UTC) + timedelta(days=14)

    await db.flush()
    return to_order_response(order)


async def generate_order_confirm_token(
    db: AsyncSession, current_user: User, order_id: uuid.UUID
) -> OrderResponse:
    """Generate or renew a 14-day single-use customer confirmation link."""
    res = await db.execute(
        select(Order)
        .join(Business, Order.business_id == Business.id)
        .where(Order.id == order_id, Business.owner_id == current_user.id)
    )
    order = res.scalar_one_or_none()
    if not order:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Order not found.",
        )

    if order.source == "customer_confirmed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This order is already customer-confirmed.",
        )

    order.confirm_token = secrets.token_urlsafe(24)
    order.token_expires_at = datetime.now(UTC) + timedelta(days=14)
    await db.flush()

    return to_order_response(order)


# -------------------------------------------------------------------------
# Customer Confirmation (Task 106)
# -------------------------------------------------------------------------


async def customer_confirm_order(
    db: AsyncSession, token: str, payload: CustomerConfirmRequest
) -> CustomerConfirmResponse:
    """Single-use customer confirmation link /c/[token] (Task 106). No account required."""
    res = await db.execute(
        select(Order)
        .join(Business, Order.business_id == Business.id)
        .where(Order.confirm_token == token)
    )
    order = res.scalar_one_or_none()

    if not order:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Confirmation link is invalid or has already been used.",
        )

    now = datetime.now(UTC)
    if order.token_expires_at and order.token_expires_at < now:
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="This confirmation link has expired after 14 days.",
        )

    if order.source == "customer_confirmed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This order has already been confirmed by the customer.",
        )

    # 1. Update Order
    order.source = "customer_confirmed"
    order.status = "delivered"
    order.confirmed_at = now
    order.rating = payload.rating
    order.feedback_text = payload.feedback_text.strip() if payload.feedback_text else None
    order.confirm_token = None  # Consumed single-use token

    # 2. Update Founder Stats (Credibility credit)
    biz_res = await db.execute(select(Business).where(Business.id == order.business_id))
    business = biz_res.scalar_one()

    f_stats_res = await db.execute(
        select(FounderStats).where(FounderStats.entrepreneur_id == business.owner_id)
    )
    f_stats = f_stats_res.scalar_one_or_none()
    if f_stats:
        f_stats.confirmed_orders_count = (f_stats.confirmed_orders_count or 0) + 1
        f_stats.calculated_at = now
    else:
        f_stats = FounderStats(
            entrepreneur_id=business.owner_id,
            confirmed_orders_count=1,
            calculated_at=now,
        )
        db.add(f_stats)

    # 3. Notify Entrepreneur
    await create_notification(
        db,
        user_id=business.owner_id,
        title="Customer Confirmed Order!",
        message=(
            f"A customer confirmed receiving order #{str(order.id)[:8]} (Rs {order.amount_pkr:,}). "
            f"Your verified founder record has been updated!"
        ),
        notification_type="system",
        link="/orders",
    )

    # 4. Audit Log
    await record_audit_log(
        db,
        action="order.customer_confirmed",
        target_type="order",
        target_id=str(order.id),
        after={
            "rating": order.rating,
            "source": order.source,
            "amount_pkr": order.amount_pkr,
        },
    )

    await db.flush()

    return CustomerConfirmResponse(
        order_id=order.id,
        status=order.status,
        source=order.source,
        confirmed_at=now,
        business_name=business.name,
        message="Thank you! Your order delivery confirmation and feedback have been recorded.",
    )


# -------------------------------------------------------------------------
# Order Metrics & Analytics (Task 107)
# -------------------------------------------------------------------------


async def get_order_metrics(db: AsyncSession, current_user: User) -> OrderMetricsResponse:
    """Calculate revenue and counts partitioned by confirmed vs self-logged source (Task 107)."""
    biz_res = await db.execute(select(Business).where(Business.owner_id == current_user.id))
    business = biz_res.scalar_one_or_none()
    if not business:
        return OrderMetricsResponse(
            total_orders_count=0,
            confirmed_orders_count=0,
            self_logged_orders_count=0,
            total_revenue_pkr=0,
            confirmed_revenue_pkr=0,
            self_logged_revenue_pkr=0,
        )

    orders_res = await db.execute(
        select(Order).where(
            Order.business_id == business.id,
            Order.status.in_(["confirmed", "delivered", "paid"]),
        )
    )
    orders = orders_res.scalars().all()

    total_orders = len(orders)
    confirmed_orders = [o for o in orders if o.source == "customer_confirmed"]
    self_orders = [o for o in orders if o.source != "customer_confirmed"]

    total_rev = sum(o.amount_pkr for o in orders)
    conf_rev = sum(o.amount_pkr for o in confirmed_orders)
    self_rev = sum(o.amount_pkr for o in self_orders)

    return OrderMetricsResponse(
        total_orders_count=total_orders,
        confirmed_orders_count=len(confirmed_orders),
        self_logged_orders_count=len(self_orders),
        total_revenue_pkr=total_rev,
        confirmed_revenue_pkr=conf_rev,
        self_logged_revenue_pkr=self_rev,
    )
