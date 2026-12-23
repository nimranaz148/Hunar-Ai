"""Agora RTC token generation and session presence service (PRD §5 F-019, Hunar v3 Phase 4)."""

import base64
import hashlib
import hmac
import secrets
import struct
import time
import uuid
import zlib

from app.core.config import settings


def generate_rtc_uid(user_id: uuid.UUID) -> int:
    """Deterministically derive a 32-bit positive integer UID from a user UUID for Agora RTC."""
    # Agora integer UIDs must be in 1 .. (2^32 - 1)
    crc = zlib.crc32(user_id.bytes) & 0x7FFFFFFF
    return crc if crc > 0 else 1


# Agora AccessToken2 ("007" tokens), following Agora's published RtcTokenBuilder2.
# Integers are little-endian; strings are a uint16 length followed by the bytes.
_SERVICE_RTC = 1
_PRIVILEGE_JOIN_CHANNEL = 1
_PRIVILEGE_PUBLISH_AUDIO = 2
_PRIVILEGE_PUBLISH_VIDEO = 3
_PRIVILEGE_PUBLISH_DATA = 4


def _pack_uint16(value: int) -> bytes:
    return struct.pack("<H", value)


def _pack_uint32(value: int) -> bytes:
    return struct.pack("<I", value)


def _pack_string(value: bytes) -> bytes:
    return _pack_uint16(len(value)) + value


def build_access_token2(
    app_id: str,
    app_certificate: str,
    channel_name: str,
    uid: int,
    expire_seconds: int,
    *,
    issue_ts: int | None = None,
    salt: int | None = None,
) -> str:
    """Build an Agora AccessToken2 for an RTC publisher, valid for expire_seconds."""
    issued = issue_ts if issue_ts is not None else int(time.time())
    salt_value = salt if salt is not None else secrets.randbelow(99_999_999) + 1
    cert = app_certificate.encode("utf-8")

    privileges = {
        _PRIVILEGE_JOIN_CHANNEL: expire_seconds,
        _PRIVILEGE_PUBLISH_AUDIO: expire_seconds,
        _PRIVILEGE_PUBLISH_VIDEO: expire_seconds,
        _PRIVILEGE_PUBLISH_DATA: expire_seconds,
    }
    service = _pack_uint16(_SERVICE_RTC) + _pack_uint16(len(privileges))
    for key in sorted(privileges):
        service += _pack_uint16(key) + _pack_uint32(privileges[key])
    service += _pack_string(channel_name.encode("utf-8"))
    service += _pack_string(b"" if uid == 0 else str(uid).encode("utf-8"))

    signing_info = (
        _pack_string(app_id.encode("utf-8"))
        + _pack_uint32(issued)
        + _pack_uint32(expire_seconds)
        + _pack_uint32(salt_value)
        + _pack_uint16(1)  # one service: RTC
        + service
    )
    signing_key = hmac.new(_pack_uint32(issued), cert, hashlib.sha256).digest()
    signing_key = hmac.new(_pack_uint32(salt_value), signing_key, hashlib.sha256).digest()
    signature = hmac.new(signing_key, signing_info, hashlib.sha256).digest()

    payload = zlib.compress(_pack_string(signature) + signing_info)
    return "007" + base64.b64encode(payload).decode("utf-8")


def generate_rtc_token(
    channel_name: str,
    uid: int,
    expire_seconds: int = 3600,
) -> tuple[str, str]:
    """Generate an Agora RTC token.

    Returns:
        (token, app_id)

    The AGORA_APP_CERTIFICATE is used only on the server to sign the token and is never
    sent to the browser. Without credentials (dev/test) a clearly fake token is returned.
    """
    app_id = settings.AGORA_APP_ID.strip() if settings.AGORA_APP_ID else ""
    app_cert = settings.AGORA_APP_CERTIFICATE.strip() if settings.AGORA_APP_CERTIFICATE else ""
    expire = max(60, expire_seconds)

    if not app_id or not app_cert:
        expire_ts = int(time.time()) + expire
        mock_token = f"mock-agora-rtc-token-{channel_name}-{uid}-{expire_ts}"
        return mock_token, app_id or "mock-agora-app-id"

    return build_access_token2(app_id, app_cert, channel_name, uid, expire), app_id
