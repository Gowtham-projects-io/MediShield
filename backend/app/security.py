from typing import Any, Callable, Dict, Tuple

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.audit import log_audit_event
from app.firebase_client import get_auth_client, get_firestore_client
from app.models import AuthenticatedUser, ROLE_DEFAULT_PERMISSIONS

ACCESS_DENIED_MESSAGE = "Access Denied: You do not have permission to access this resource."

bearer_scheme = HTTPBearer(auto_error=False)


def verify_raw_token(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    auth_client: Any = Depends(get_auth_client),
) -> Dict[str, Any]:
    """Verify the Firebase ID token from Authorization: Bearer <token>."""
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Firebase authentication token.",
        )

    try:
        decoded = auth_client.verify_id_token(credentials.credentials)
        return decoded
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid or expired Firebase authentication token: {exc}",
        ) from exc


def get_current_user(
    decoded_token: Dict[str, Any] = Depends(verify_raw_token),
    db: Any = Depends(get_firestore_client),
) -> AuthenticatedUser:
    """
    Validate Firebase ID token claims against the authoritative Firestore `users` document.
    Prevents disabled users or mismatched/forged claims from accessing resources.
    """
    uid = decoded_token.get("uid") or decoded_token.get("sub")
    if not uid:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token missing subject UID.",
        )

    user_snap = db.collection("users").document(uid).get()
    if not user_snap.exists:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=ACCESS_DENIED_MESSAGE,
        )

    user_data = user_snap.to_dict() or {}
    if not user_data.get("isActive", False):
        log_audit_event(
            db,
            actor_uid=uid,
            actor_email=user_data.get("email", decoded_token.get("email", "")),
            actor_role=user_data.get("role", "unknown"),
            action="ACCESS_BLOCKED_INACTIVE_ACCOUNT",
            resource_type="auth",
            resource_id=uid,
            status="denied",
            details={"reason": "Account is deactivated"},
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access Denied: This user account has been deactivated.",
        )

    db_role = user_data.get("role")
    claim_role = decoded_token.get("role")
    if not db_role or claim_role != db_role:
        log_audit_event(
            db,
            actor_uid=uid,
            actor_email=user_data.get("email", decoded_token.get("email", "")),
            actor_role=str(db_role or "none"),
            action="ACCESS_BLOCKED_ROLE_MISMATCH",
            resource_type="auth",
            resource_id=uid,
            status="denied",
            details={"claimRole": claim_role, "dbRole": db_role},
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=ACCESS_DENIED_MESSAGE,
        )

    permissions = user_data.get("permissions")
    if permissions is None:
        permissions = ROLE_DEFAULT_PERMISSIONS.get(db_role, [])

    return AuthenticatedUser(
        uid=uid,
        email=user_data.get("email", decoded_token.get("email", "")),
        displayName=user_data.get("displayName", ""),
        role=db_role,
        permissions=list(permissions),
        isActive=True,
        department=user_data.get("department"),
        specialization=user_data.get("specialization"),
    )


def require_access(
    *,
    roles: Tuple[str, ...] = (),
    permission: str = "",
    resource_type: str = "endpoint",
) -> Callable[..., AuthenticatedUser]:
    """FastAPI dependency factory enforcing role membership and granular permission."""

    def _checker(
        user: AuthenticatedUser = Depends(get_current_user),
        db: Any = Depends(get_firestore_client),
    ) -> AuthenticatedUser:
        role_ok = (not roles) or (user.role in roles)
        perm_ok = (not permission) or (permission in user.permissions)
        if not (role_ok and perm_ok):
            log_audit_event(
                db,
                actor_uid=user.uid,
                actor_email=user.email,
                actor_role=user.role,
                action="UNAUTHORIZED_ACCESS_ATTEMPT",
                resource_type=resource_type,
                resource_id=permission or ",".join(roles),
                status="denied",
                details={
                    "requiredRoles": list(roles),
                    "requiredPermission": permission,
                    "userPermissions": user.permissions,
                },
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=ACCESS_DENIED_MESSAGE,
            )
        return user

    return _checker
