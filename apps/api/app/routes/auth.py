"""Authentication API endpoints: register, login, refresh, logout, me."""

from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.dependencies import get_current_user
from app.core.config import settings
from app.core.database import get_db
from app.models.user import User
from app.schemas.admin import ChangePasswordRequest
from app.schemas.auth import (
    DemoLoginRequest,
    LoginRequest,
    MentorApplyRequest,
    MentorApplyResponse,
    RefreshTokenRequest,
    RegisterRequest,
    TokenResponse,
    UserResponse,
)
from app.services.auth import (
    apply_mentor,
    authenticate,
    change_user_password,
    demo_login,
    register_user,
    revoke_user_refresh_token,
    rotate_refresh_token,
)
from app.services.feature_flags import ensure_enabled

router = APIRouter(prefix="/auth", tags=["auth"])


def _set_auth_cookies(
    response: Response, refresh_token: str, access_token: str | None = None
) -> None:
    """Set secure httpOnly cookie for refresh token and access token cookie."""
    response.set_cookie(
        key="refresh_token",
        value=refresh_token,
        httponly=True,
        secure=_secure_cookies(),
        samesite=settings.COOKIE_SAMESITE,
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 24 * 3600,
        path="/api/v1/auth",
    )
    if access_token:
        response.set_cookie(
            key="access_token",
            value=access_token,
            httponly=False,
            secure=_secure_cookies(),
            samesite=settings.COOKIE_SAMESITE,
            max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
            path="/",
        )


def _secure_cookies() -> bool:
    # Browsers drop SameSite=None cookies that are not Secure.
    return settings.ENVIRONMENT == "production" or settings.COOKIE_SAMESITE == "none"


def _clear_auth_cookies(response: Response) -> None:
    """Clear auth cookies (same attributes as when set, or cross-site browsers keep them)."""
    response.delete_cookie(
        key="refresh_token",
        path="/api/v1/auth",
        secure=_secure_cookies(),
        samesite=settings.COOKIE_SAMESITE,
    )
    response.delete_cookie(
        key="access_token",
        path="/",
        secure=_secure_cookies(),
        samesite=settings.COOKIE_SAMESITE,
    )


@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new entrepreneur account (F-001)",
)
async def register(
    data: RegisterRequest,
    db: AsyncSession = Depends(get_db),
) -> UserResponse:
    """Register a new user account with entrepreneur role."""
    await ensure_enabled(db, "user_registration", "New sign-ups")
    user = await register_user(db, data)
    return UserResponse.model_validate(user)


@router.post(
    "/mentor-apply",
    response_model=MentorApplyResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Submit mentor registration application (F-040)",
)
async def mentor_apply(
    data: MentorApplyRequest,
    db: AsyncSession = Depends(get_db),
) -> MentorApplyResponse:
    """Submit application to register as a mentor awaiting Super Admin approval."""
    return await apply_mentor(db, data)


@router.post(
    "/login",
    response_model=TokenResponse,
    status_code=status.HTTP_200_OK,
    summary="Authenticate user and receive token pair (F-002)",
)
async def login(
    data: LoginRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> TokenResponse:
    """Authenticate with email and password."""
    client_ip = request.client.host if request.client else None
    user_agent = request.headers.get("user-agent")
    user, access_token, raw_refresh_token = await authenticate(
        db, data, ip=client_ip, user_agent=user_agent
    )
    _set_auth_cookies(response, raw_refresh_token, access_token=access_token)
    return TokenResponse(
        access_token=access_token,
        token_type="bearer",  # noqa: S106
        user=UserResponse.model_validate(user),
    )


@router.post(
    "/demo-login",
    response_model=TokenResponse,
    status_code=status.HTTP_200_OK,
    summary="One-click sign-in to a shared demo account (entrepreneur or mentor)",
)
async def demo_login_route(
    data: DemoLoginRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> TokenResponse:
    """Public on purpose, like /login. Off when the demo_login feature flag is off."""
    await ensure_enabled(db, "demo_login", "Demo sign-in")
    client_ip = request.client.host if request.client else None
    user, access_token, raw_refresh_token = await demo_login(
        db, data.role, ip=client_ip, user_agent=request.headers.get("user-agent")
    )
    _set_auth_cookies(response, raw_refresh_token, access_token=access_token)
    return TokenResponse(
        access_token=access_token,
        token_type="bearer",  # noqa: S106
        user=UserResponse.model_validate(user),
    )


@router.post(
    "/refresh",
    response_model=TokenResponse,
    status_code=status.HTTP_200_OK,
    summary="Rotate refresh token and get a new access token",
)
async def refresh(
    response: Response,
    body: RefreshTokenRequest | None = None,
    refresh_token: Annotated[str | None, Cookie()] = None,
    db: AsyncSession = Depends(get_db),
) -> TokenResponse:
    """Rotate an active refresh token."""
    token_to_use = refresh_token or (body.refresh_token if body else None)
    if not token_to_use:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token required in cookie or body",
        )

    user, new_access_token, new_raw_rt = await rotate_refresh_token(db, token_to_use)
    _set_auth_cookies(response, new_raw_rt, access_token=new_access_token)
    return TokenResponse(
        access_token=new_access_token,
        token_type="bearer",  # noqa: S106
        user=UserResponse.model_validate(user),
    )


@router.post(
    "/logout",
    status_code=status.HTTP_200_OK,
    summary="Revoke refresh token and clear authentication session",
)
async def logout(
    response: Response,
    body: RefreshTokenRequest | None = None,
    refresh_token: Annotated[str | None, Cookie()] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    """Revoke refresh token and log user out."""
    token_to_use = refresh_token or (body.refresh_token if body else None)
    await revoke_user_refresh_token(db, token_to_use, user_id=current_user.id)
    _clear_auth_cookies(response)
    return {"status": "ok", "message": "Successfully logged out"}


@router.get(
    "/me",
    response_model=UserResponse,
    status_code=status.HTTP_200_OK,
    summary="Get current authenticated user profile",
)
async def get_me(
    current_user: User = Depends(get_current_user),
) -> UserResponse:
    """Return profile for the currently logged-in user."""
    return UserResponse.model_validate(current_user)


@router.post(
    "/change-password",
    status_code=status.HTTP_200_OK,
    summary="Change user password (F-039)",
)
async def change_password(
    data: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    """Change current authenticated user password and invalidate old sessions."""
    await change_user_password(
        db,
        current_user,
        current_password=data.current_password,
        new_password=data.new_password,
    )
    return {"status": "ok", "message": "Password changed successfully"}
