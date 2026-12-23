"""Shop, Orders, and Customer Confirmation API routes (v3 Phase 7 Tasks 103-107)."""

import uuid
from typing import Annotated

from fastapi import (
    APIRouter,
    Depends,
    File,
    HTTPException,
    Query,
    UploadFile,
    status,
)
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.dependencies import get_current_user, require_role
from app.core.database import get_db
from app.core.storage import product_photo_path
from app.models.user import User
from app.schemas.order import (
    CustomerConfirmRequest,
    CustomerConfirmResponse,
    OrderCreateRequest,
    OrderMetricsResponse,
    OrderResponse,
    OrderStatusUpdateRequest,
    ProductPhotoUploadResponse,
    ShopBusinessResponse,
    ShopSettingsResponse,
    ShopSettingsUpdateRequest,
)
from app.services.order import (
    create_order,
    customer_confirm_order,
    generate_order_confirm_token,
    get_order_by_id,
    get_order_metrics,
    get_public_shop_by_slug,
    get_shop_settings,
    list_orders,
    update_order_status,
    update_shop_settings,
    upload_product_photo,
)

# -------------------------------------------------------------------------
# 1. Public Shop & Customer Confirmation Routes (No login required)
# -------------------------------------------------------------------------

public_shop_router = APIRouter(
    prefix="/api/v1/shop",
    tags=["shop"],
)


@public_shop_router.get(
    "/photos/{filename}",
    summary="Product photo (public)",
    description="Serves an uploaded product photo for the public shop page. Public on purpose.",
    response_class=FileResponse,
)
async def get_product_photo(filename: str) -> FileResponse:
    path = product_photo_path(filename)
    if path is None or not path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Photo not found")
    # Names are random and never reused, so the file can be cached for a long time.
    return FileResponse(path, headers={"Cache-Control": "public, max-age=31536000, immutable"})


@public_shop_router.get(
    "/{slug}",
    response_model=ShopBusinessResponse,
    summary="Get Public Shop Page",
    description="Retrieve public shop details and products with WhatsApp order links (Task 103).",
)
async def get_public_shop(
    slug: str,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> ShopBusinessResponse:
    return await get_public_shop_by_slug(db, slug)


@public_shop_router.post(
    "/confirm/{token}",
    response_model=CustomerConfirmResponse,
    summary="Customer Order Confirmation",
    description="Single-use link for customers to confirm receiving an order and optionally rate it (Task 106).",
)
async def confirm_order_by_customer(
    token: str,
    payload: CustomerConfirmRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> CustomerConfirmResponse:
    return await customer_confirm_order(db, token, payload)


# -------------------------------------------------------------------------
# 2. Entrepreneur Shop Management Routes
# -------------------------------------------------------------------------

shop_settings_router = APIRouter(
    prefix="/api/v1/shop",
    tags=["shop-settings"],
    dependencies=[Depends(require_role("entrepreneur", "super_admin"))],
)


@shop_settings_router.get(
    "/settings/me",
    response_model=ShopSettingsResponse,
    summary="Get Own Shop Settings",
    description="Retrieve entrepreneur's shop slug and WhatsApp settings.",
)
async def get_my_shop_settings(
    db: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> ShopSettingsResponse:
    return await get_shop_settings(db, current_user)


@shop_settings_router.patch(
    "/settings/me",
    response_model=ShopSettingsResponse,
    summary="Update Own Shop Settings",
    description="Configure slug, WhatsApp phone, search visibility, and tagline (Task 103).",
)
async def update_my_shop_settings(
    payload: ShopSettingsUpdateRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> ShopSettingsResponse:
    return await update_shop_settings(db, current_user, payload)


@shop_settings_router.post(
    "/products/{product_id}/photo",
    response_model=ProductPhotoUploadResponse,
    summary="Upload Product Photo",
    description="Upload photo for a business product with image type & 5MB size limits (Task 104).",
)
async def upload_photo_for_product(
    product_id: uuid.UUID,
    file: Annotated[UploadFile, File(...)],
    db: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> ProductPhotoUploadResponse:
    file_bytes = await file.read()
    content_type = file.content_type or "image/jpeg"
    filename = file.filename or "product.jpg"
    return await upload_product_photo(
        db, current_user, product_id, file_bytes, filename, content_type
    )


# -------------------------------------------------------------------------
# 3. Order Management Routes (Task 105 & 107)
# -------------------------------------------------------------------------

orders_router = APIRouter(
    prefix="/api/v1/orders",
    tags=["orders"],
    dependencies=[Depends(require_role("entrepreneur", "super_admin"))],
)


@orders_router.get(
    "",
    response_model=list[OrderResponse],
    summary="List Orders",
    description="Retrieve order log for entrepreneur's business (Task 105).",
)
async def list_my_orders(
    db: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
    status: str | None = Query(default=None, description="Filter by status"),
    source: str | None = Query(
        default=None, description="Filter by source (self, customer_confirmed)"
    ),
) -> list[OrderResponse]:
    return await list_orders(db, current_user, status_filter=status, source_filter=source)


@orders_router.post(
    "",
    response_model=OrderResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create Order",
    description="Record a new order in one tap (Task 105).",
)
async def record_new_order(
    payload: OrderCreateRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> OrderResponse:
    return await create_order(db, current_user, payload)


@orders_router.get(
    "/metrics",
    response_model=OrderMetricsResponse,
    summary="Get Order Metrics",
    description="Get breakdown of confirmed vs self-logged revenue and order counts (Task 107).",
)
async def get_my_order_metrics(
    db: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> OrderMetricsResponse:
    return await get_order_metrics(db, current_user)


@orders_router.get(
    "/{order_id}",
    response_model=OrderResponse,
    summary="Get Order Detail",
    description="Retrieve details for a specific order.",
)
async def get_single_order(
    order_id: uuid.UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> OrderResponse:
    return await get_order_by_id(db, current_user, order_id)


@orders_router.patch(
    "/{order_id}/status",
    response_model=OrderResponse,
    summary="Update Order Status",
    description="Update order status (inquiry, confirmed, delivered, paid, cancelled) (Task 105).",
)
async def change_order_status(
    order_id: uuid.UUID,
    payload: OrderStatusUpdateRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> OrderResponse:
    return await update_order_status(db, current_user, order_id, payload.status)


@orders_router.post(
    "/{order_id}/token",
    response_model=OrderResponse,
    summary="Generate Confirmation Token",
    description="Generate or renew a 14-day single-use customer confirmation link for WhatsApp (Task 106).",
)
async def generate_confirmation_link(
    order_id: uuid.UUID,
    db: Annotated[AsyncSession, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> OrderResponse:
    return await generate_order_confirm_token(db, current_user, order_id)
