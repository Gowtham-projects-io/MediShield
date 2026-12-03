from datetime import datetime, timezone
from typing import Any, Dict, Optional


def log_audit_event(
    db: Any,
    *,
    actor_uid: str,
    actor_email: str,
    actor_role: str,
    action: str,
    resource_type: str,
    resource_id: str,
    status: str = "allowed",
    details: Optional[Dict[str, Any]] = None,
) -> None:
    """Persist an immutable audit log entry in Firestore `audit_logs`."""
    entry = {
        "actorUid": actor_uid,
        "actorEmail": actor_email,
        "actorRole": actor_role,
        "action": action,
        "resourceType": resource_type,
        "resourceId": resource_id,
        "status": status,
        "details": details or {},
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    db.collection("audit_logs").add(entry)
