"""Decode an uploaded image and drop its metadata (EXIF, GPS, camera, device)."""

import io

from fastapi import HTTPException, status
from PIL import Image, ImageOps


def strip_image_metadata(content: bytes) -> tuple[bytes, str]:
    """Validate the image, strip all metadata, and return (clean bytes, "png"|"jpeg"|"webp").

    The EXIF orientation is applied to the pixels first, so phone photos that are stored
    sideways with a "rotate" tag still display upright once the tag is gone.
    """
    try:
        img = Image.open(io.BytesIO(content))
        img_format = (img.format or "PNG").upper()
        if img_format not in ("PNG", "JPEG", "JPG", "WEBP"):
            raise ValueError(f"Unsupported image format: {img_format}")

        upright = ImageOps.exif_transpose(img) or img
        # Re-rasterize into a fresh image so no metadata block survives.
        clean_img = Image.new(upright.mode, upright.size)
        clean_img.paste(upright)

        save_format = (
            "JPEG"
            if img_format in ("JPEG", "JPG")
            else ("WEBP" if img_format == "WEBP" else "PNG")
        )
        output_buf = io.BytesIO()
        clean_img.save(output_buf, format=save_format)
        return output_buf.getvalue(), save_format.lower()
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid image file or unable to strip metadata: {exc}",
        ) from exc
