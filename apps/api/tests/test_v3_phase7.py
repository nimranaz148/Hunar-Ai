"""Backend acceptance tests for v3 Phase 7 (Tasks 103-107): Shop, WhatsApp Orders, and Customer Confirmation."""

import io
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import HTTPException
from PIL import Image

from app.core.config import settings
from app.models.business import Business, Product
from app.models.order import Order
from app.models.stats import FounderStats
from app.models.user import User
from app.schemas.order import (
    CustomerConfirmRequest,
    OrderCreateRequest,
)
from app.services.order import (
    create_order,
    customer_confirm_order,
    get_order_metrics,
    get_public_shop_by_slug,
    upload_product_photo,
)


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
    b.name = "Fatima's Homemade Delights"
    b.slug = "fatimas-homemade-delights"
    b.niche = "food"
    b.city = "Karachi"
    b.tagline = "Artisanal baked goods delivered fresh"
    b.target_customer = "Local families and corporate events"
    b.whatsapp_phone = "03001234567"
    b.show_whatsapp_phone = False
    b.shop_opt_in_search = True
    return b


@pytest.fixture
def mock_product(mock_business: Business) -> Product:
    p = MagicMock(spec=Product)
    p.id = uuid.uuid4()
    p.business_id = mock_business.id
    p.name = "Signature Fudge Brownies Box"
    p.description = "Box of 6 rich Belgian chocolate brownies"
    p.price_pkr = 1800
    p.image_url = None
    return p


@pytest.mark.asyncio
async def test_public_shop_page_generation_and_whatsapp_links(
    mock_business: Business, mock_product: Product
) -> None:
    """Task 103: Shop page returns products with prefilled wa.me links and masks raw phone if opt-out."""
    db = AsyncMock()

    # Query matching slug returns mock_business
    mock_res_biz = MagicMock()
    mock_res_biz.scalar_one_or_none.return_value = mock_business

    mock_res_prod = MagicMock()
    mock_res_prod.scalars.return_value.all.return_value = [mock_product]

    async def mock_execute(stmt: Any) -> Any:
        s = str(stmt)
        if "FROM businesses" in s:
            return mock_res_biz
        if "FROM products" in s:
            return mock_res_prod
        res = MagicMock()
        res.scalar_one_or_none.return_value = None
        return res

    db.execute = AsyncMock(side_effect=mock_execute)

    with patch("app.services.order.ensure_enabled", new_callable=AsyncMock):
        shop = await get_public_shop_by_slug(db, "fatimas-homemade-delights")

    assert shop.name == "Fatima's Homemade Delights"
    assert shop.slug == "fatimas-homemade-delights"
    assert shop.show_whatsapp_phone is False
    # Raw phone masked because show_whatsapp_phone is False
    assert shop.whatsapp_phone is None
    # But prefilled wa.me link contains normalized 923001234567
    assert "wa.me/923001234567" in shop.whatsapp_link
    assert len(shop.products) == 1
    prod = shop.products[0]
    assert prod.name == "Signature Fudge Brownies Box"
    assert "wa.me/923001234567" in prod.order_whatsapp_url
    assert "Signature%20Fudge%20Brownies%20Box" in prod.order_whatsapp_url


@pytest.mark.asyncio
async def test_product_photo_upload_validation(
    mock_entrepreneur: User,
    mock_product: Product,
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    """Task 104: Photo upload enforces image types and rejects oversized files."""
    monkeypatch.setattr(settings, "UPLOAD_DIR", str(tmp_path))
    db = AsyncMock()
    mock_res = MagicMock()
    mock_res.scalar_one_or_none.return_value = mock_product
    db.execute = AsyncMock(return_value=mock_res)
    db.flush = AsyncMock()

    # 1. Invalid content type
    with pytest.raises(HTTPException) as exc1:
        await upload_product_photo(
            db,
            mock_entrepreneur,
            mock_product.id,
            b"dummy data",
            "document.pdf",
            "application/pdf",
        )
    assert exc1.value.status_code == 400
    assert "Unsupported image type" in str(exc1.value.detail)

    # 2. Oversized image (> 5 MB)
    huge_bytes = b"0" * (6 * 1024 * 1024)
    with pytest.raises(HTTPException) as exc2:
        await upload_product_photo(
            db, mock_entrepreneur, mock_product.id, huge_bytes, "big.jpg", "image/jpeg"
        )
    assert exc2.value.status_code == 400
    assert "exceeds the maximum limit" in str(exc2.value.detail)

    # 3. Valid image upload
    # A real JPEG: the upload now decodes the image (and strips EXIF) before saving.
    buf = io.BytesIO()
    Image.new("RGB", (64, 48), color=(220, 180, 120)).save(buf, format="JPEG")
    valid_bytes = buf.getvalue()
    res = await upload_product_photo(
        db, mock_entrepreneur, mock_product.id, valid_bytes, "cake.jpg", "image/jpeg"
    )
    assert res.product_id == mock_product.id
    assert mock_product.image_url is not None
    assert mock_product.image_url.startswith("/api/v1/shop/photos/")
    saved = tmp_path / "products" / mock_product.image_url.rsplit("/", 1)[1]
    assert saved.is_file()


@pytest.mark.asyncio
async def test_order_creation_and_delivery_token_generation(
    mock_entrepreneur: User, mock_business: Business, mock_product: Product
) -> None:
    """Task 105 & 106: Entrepreneur logs order; delivered status generates single-use 14-day token."""
    db = AsyncMock()
    db.flush = AsyncMock()
    db.add = MagicMock()
    db.refresh = AsyncMock()

    mock_biz_res = MagicMock()
    mock_biz_res.scalar_one_or_none.return_value = mock_business

    mock_prod_res = MagicMock()
    mock_prod_res.scalar_one_or_none.return_value = mock_product

    async def mock_execute(stmt: Any) -> Any:
        s = str(stmt)
        if "FROM businesses" in s:
            return mock_biz_res
        if "FROM products" in s:
            return mock_prod_res
        return MagicMock()

    db.execute = AsyncMock(side_effect=mock_execute)

    # 1. Inquiry order: no confirmation token needed
    req_inquiry = OrderCreateRequest(
        product_id=mock_product.id,
        quantity=2,
        amount_pkr=3600,
        customer_name="Sara Ahmed",
        customer_phone="03211122334",
        status="inquiry",
    )
    order_res = await create_order(db, mock_entrepreneur, req_inquiry)
    assert order_res.status == "inquiry"
    assert order_res.source == "self"
    assert order_res.amount_pkr == 3600
    assert order_res.confirm_token is None

    # 2. Delivered order: automatically generates 14-day confirmation token
    req_delivered = OrderCreateRequest(
        product_id=mock_product.id,
        quantity=1,
        amount_pkr=1800,
        customer_name="Hina Khan",
        status="delivered",
    )
    delivered_res = await create_order(db, mock_entrepreneur, req_delivered)
    assert delivered_res.status == "delivered"
    assert delivered_res.confirm_token is not None
    assert delivered_res.confirmation_url is not None
    assert "/c/" in delivered_res.confirmation_url
    assert delivered_res.token_expires_at is not None


@pytest.mark.asyncio
async def test_customer_confirmation_updates_founder_stats_and_is_single_use(
    mock_business: Business, mock_product: Product
) -> None:
    """Task 106 & 107: Customer confirmation updates founder stats, consumes single-use token."""
    db = AsyncMock()
    db.flush = AsyncMock()

    order = MagicMock(spec=Order)
    order.id = uuid.uuid4()
    order.business_id = mock_business.id
    order.amount_pkr = 2500
    order.status = "delivered"
    order.source = "self"  # Starts as self-logged
    order.confirm_token = "valid-token-xyz"
    order.token_expires_at = datetime.now(UTC) + timedelta(days=10)
    order.confirmed_at = None
    order.rating = None

    f_stats = MagicMock(spec=FounderStats)
    f_stats.entrepreneur_id = mock_business.owner_id
    f_stats.confirmed_orders_count = 1

    mock_order_res = MagicMock()
    mock_order_res.scalar_one_or_none.return_value = order

    mock_biz_res = MagicMock()
    mock_biz_res.scalar_one.return_value = mock_business

    mock_f_res = MagicMock()
    mock_f_res.scalar_one_or_none.return_value = f_stats

    async def mock_execute(stmt: Any) -> Any:
        s = str(stmt)
        if "FROM orders" in s:
            return mock_order_res
        if "FROM businesses" in s:
            return mock_biz_res
        if "FROM founder_stats" in s:
            return mock_f_res
        return MagicMock()

    db.execute = AsyncMock(side_effect=mock_execute)

    # Customer confirms receipt with 5 stars
    req = CustomerConfirmRequest(rating=5, feedback_text="Delicious fresh brownies!")

    with patch("app.services.order.create_notification", new_callable=AsyncMock):
        conf_res = await customer_confirm_order(db, "valid-token-xyz", req)

    assert conf_res.order_id == order.id
    assert conf_res.source == "customer_confirmed"
    assert order.source == "customer_confirmed"
    assert order.rating == 5
    # Token consumed (single-use)
    assert order.confirm_token is None
    # Verified founder record credited
    assert f_stats.confirmed_orders_count == 2

    # Second confirmation attempt fails (token invalid)
    mock_order_res.scalar_one_or_none.return_value = None
    with pytest.raises(HTTPException) as exc:
        await customer_confirm_order(db, "valid-token-xyz", req)
    assert exc.value.status_code == 404


@pytest.mark.asyncio
async def test_order_metrics_separates_confirmed_vs_self_logged_orders(
    mock_entrepreneur: User, mock_business: Business
) -> None:
    """Task 107: Revenue & counts strictly partition customer-confirmed vs self-logged."""
    db = AsyncMock()

    mock_biz_res = MagicMock()
    mock_biz_res.scalar_one_or_none.return_value = mock_business

    # 3 orders: 1 confirmed (Rs 2,000), 2 self-logged (Rs 1,000 + Rs 1,500)
    o1 = MagicMock(spec=Order, amount_pkr=2000, source="customer_confirmed")
    o2 = MagicMock(spec=Order, amount_pkr=1000, source="self")
    o3 = MagicMock(spec=Order, amount_pkr=1500, source="self")

    mock_orders_res = MagicMock()
    mock_orders_res.scalars.return_value.all.return_value = [o1, o2, o3]

    async def mock_execute(stmt: Any) -> Any:
        s = str(stmt)
        if "FROM businesses" in s:
            return mock_biz_res
        if "FROM orders" in s:
            return mock_orders_res
        return MagicMock()

    db.execute = AsyncMock(side_effect=mock_execute)

    metrics = await get_order_metrics(db, mock_entrepreneur)

    assert metrics.total_orders_count == 3
    assert metrics.confirmed_orders_count == 1
    assert metrics.self_logged_orders_count == 2
    assert metrics.total_revenue_pkr == 4500
    assert metrics.confirmed_revenue_pkr == 2000
    assert metrics.self_logged_revenue_pkr == 2500
