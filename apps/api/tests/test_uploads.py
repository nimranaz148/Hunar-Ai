"""Uploaded files: fixed storage location, no path traversal, metadata stripped (2026-12-22)."""

import io
import uuid
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient
from PIL import Image

from app.core import storage
from app.core.config import settings
from app.core.images import strip_image_metadata
from app.main import app


def test_upload_root_does_not_depend_on_working_directory(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    monkeypatch.chdir(tmp_path)
    monkeypatch.setattr(settings, "UPLOAD_DIR", "")
    assert storage.upload_root() == Path(storage.__file__).resolve().parents[2] / "uploads"


def test_screenshot_path_refuses_other_businesses_and_traversal() -> None:
    biz = uuid.uuid4()
    name = f"{uuid.uuid4()}.png"
    good = storage.screenshot_url(biz, name)
    assert (
        storage.screenshot_path_from_url(good, biz) == storage.screenshots_dir() / str(biz) / name
    )

    other = storage.screenshot_url(uuid.uuid4(), name)
    assert storage.screenshot_path_from_url(other, biz) is None
    for bad in (
        "../../app/main.py",
        f"/uploads/screenshots/{biz}/../../../app/main.py",
        f"/uploads/screenshots/{biz}/{uuid.uuid4()}.py",
        f"/uploads/screenshots/{biz}/sub/{name}",
    ):
        assert storage.screenshot_path_from_url(bad, biz) is None, bad


def test_product_photo_names_are_strict() -> None:
    ok = f"{uuid.uuid4()}_0a1b2c3d.jpg"
    assert storage.product_photo_path(ok) == storage.product_photos_dir() / ok
    for bad in ("../secret.txt", "x.jpg", f"{uuid.uuid4()}_0a1b2c3d.svg"):
        assert storage.product_photo_path(bad) is None


def test_strip_metadata_drops_gps_and_keeps_orientation() -> None:
    img = Image.new("RGB", (40, 20), color=(200, 10, 10))
    exif = Image.Exif()
    exif[0x0112] = 6  # Orientation: rotate 90 CW to display
    exif[0x8825] = {2: (31, 30, 0)}  # GPSInfo
    buf = io.BytesIO()
    img.save(buf, format="JPEG", exif=exif)

    clean, fmt = strip_image_metadata(buf.getvalue())
    out = Image.open(io.BytesIO(clean))
    assert fmt == "jpeg"
    assert not out.getexif()
    assert out.size == (20, 40)  # rotated upright before the tag was dropped


@pytest.mark.asyncio
async def test_product_photo_route_serves_only_valid_files(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    monkeypatch.setattr(settings, "UPLOAD_DIR", str(tmp_path))
    name = f"{uuid.uuid4()}_0a1b2c3d.png"
    (tmp_path / "products").mkdir()
    (tmp_path / "products" / name).write_bytes(b"png-bytes")

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        ok = await ac.get(f"/api/v1/shop/photos/{name}")
        assert ok.status_code == 200
        assert ok.content == b"png-bytes"
        assert (await ac.get("/api/v1/shop/photos/..%2F..%2Fapp%2Fmain.py")).status_code == 404
        assert (
            await ac.get(f"/api/v1/shop/photos/{uuid.uuid4()}_0a1b2c3d.png")
        ).status_code == 404
