"""Pydantic schemas for Shop, Orders, and Customer Confirmations (v3 Phase 7 Tasks 103-107)."""

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class ShopProductResponse(BaseModel):
    """Product item on public shop page."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    description: str | None = None
    price_pkr: int
    image_url: str | None = None
    order_whatsapp_url: str


class ShopBusinessResponse(BaseModel):
    """Public business shop profile (Task 103)."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    slug: str
    niche: str
    city: str
    tagline: str | None = None
    target_customer: str | None = None
    whatsapp_phone: str | None = None
    whatsapp_link: str
    show_whatsapp_phone: bool
    shop_opt_in_search: bool
    products: list[ShopProductResponse] = Field(default_factory=list)


class ShopSettingsResponse(BaseModel):
    """Current shop configuration for entrepreneur (Task 103)."""

    model_config = ConfigDict(from_attributes=True)

    business_id: uuid.UUID
    name: str
    slug: str
    tagline: str | None = None
    whatsapp_phone: str | None = None
    show_whatsapp_phone: bool
    shop_opt_in_search: bool
    public_url: str


class ShopSettingsUpdateRequest(BaseModel):
    """Update shop settings and WhatsApp preferences (Task 103)."""

    slug: str | None = Field(default=None, min_length=2, max_length=100)
    tagline: str | None = Field(default=None, max_length=255)
    whatsapp_phone: str | None = Field(default=None, max_length=50)
    show_whatsapp_phone: bool | None = None
    shop_opt_in_search: bool | None = None


class ProductPhotoUploadResponse(BaseModel):
    """Product photo upload response (Task 104)."""

    product_id: uuid.UUID
    image_url: str
    message: str


class OrderCreateRequest(BaseModel):
    """Request payload to log an order (Task 105)."""

    product_id: uuid.UUID | None = None
    quantity: int = Field(default=1, ge=1)
    amount_pkr: int = Field(gt=0)
    customer_name: str | None = Field(default=None, max_length=100)
    customer_phone: str | None = Field(default=None, max_length=50)
    status: str = Field(
        default="inquiry", pattern="^(inquiry|confirmed|delivered|paid|cancelled)$"
    )


class OrderStatusUpdateRequest(BaseModel):
    """Request payload to change order status (Task 105)."""

    status: str = Field(pattern="^(inquiry|confirmed|delivered|paid|cancelled)$")


class OrderResponse(BaseModel):
    """Order item response (Task 105)."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    business_id: uuid.UUID
    product_id: uuid.UUID | None = None
    product_name: str | None = None
    quantity: int
    amount_pkr: int
    status: str
    source: str
    customer_name: str | None = None
    customer_phone: str | None = None
    confirm_token: str | None = None
    confirmation_url: str | None = None
    token_expires_at: datetime | None = None
    confirmed_at: datetime | None = None
    rating: int | None = None
    feedback_text: str | None = None
    created_at: datetime
    updated_at: datetime | None = None


class CustomerConfirmRequest(BaseModel):
    """Payload when a customer confirms an order via link /c/[token] (Task 106)."""

    rating: int | None = Field(default=None, ge=1, le=5)
    feedback_text: str | None = Field(default=None, max_length=1000)


class CustomerConfirmResponse(BaseModel):
    """Response returned upon successful customer confirmation (Task 106)."""

    order_id: uuid.UUID
    status: str
    source: str
    confirmed_at: datetime
    business_name: str
    message: str


class OrderMetricsResponse(BaseModel):
    """Metrics breakdown of self-logged vs customer-confirmed orders (Task 107)."""

    total_orders_count: int
    confirmed_orders_count: int
    self_logged_orders_count: int
    total_revenue_pkr: int
    confirmed_revenue_pkr: int
    self_logged_revenue_pkr: int
