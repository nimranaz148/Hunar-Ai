"""Where the API keeps uploaded files, independent of the directory it was started from.

Product photos are public (shown on the public shop page and served by the API).
Metrics screenshots are private audit references and are never served.
"""

import re
import uuid
from pathlib import Path

from app.core.config import settings

# apps/api/uploads by default; override with UPLOAD_DIR in production (a mounted volume).
_DEFAULT_ROOT = Path(__file__).resolve().parents[2] / "uploads"

PRODUCT_PHOTO_NAME = re.compile(r"^[0-9a-f-]{36}_[0-9a-f]{8}\.(png|jpg|jpeg|webp)$")
PRODUCT_PHOTO_URL_PREFIX = "/api/v1/shop/photos/"
SCREENSHOT_URL_PREFIX = "/uploads/screenshots/"
_SCREENSHOT_NAME = re.compile(r"^[0-9a-f-]{36}\.(png|jpeg|webp)$")


def upload_root() -> Path:
    return Path(settings.UPLOAD_DIR).resolve() if settings.UPLOAD_DIR else _DEFAULT_ROOT


def product_photos_dir() -> Path:
    return upload_root() / "products"


def screenshots_dir() -> Path:
    return upload_root() / "screenshots"


def screenshot_url(business_id: uuid.UUID, filename: str) -> str:
    return f"{SCREENSHOT_URL_PREFIX}{business_id}/{filename}"


def screenshot_path_from_url(url: str, business_id: uuid.UUID) -> Path | None:
    """The file behind a stored screenshot reference, only if it is this business's own.

    Stored URLs can come from the client, so anything that is not exactly
    /uploads/screenshots/<business_id>/<uuid>.<ext> is refused (no path traversal).
    """
    prefix = screenshot_url(business_id, "")
    if not url.startswith(prefix):
        return None
    name = url[len(prefix) :]
    if not _SCREENSHOT_NAME.match(name):
        return None
    return screenshots_dir() / str(business_id) / name


def product_photo_path(filename: str) -> Path | None:
    if not PRODUCT_PHOTO_NAME.match(filename):
        return None
    return product_photos_dir() / filename
