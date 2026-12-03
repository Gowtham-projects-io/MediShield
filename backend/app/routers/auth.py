from datetime import datetime, timezone
from typing import Any, Dict

from fastapi import APIRouter, Depends, HTTPException, Request, status

from app.audit import log_audit_event
from app.firebase_client import get_auth_client, get_firestore_client
from app.models import AuthenticatedUser, ROLE_DEFAULT_PERMISSIONS, RegisterPatientRequest
from app.security import ACCESS_DENIED_MESSAGE, get_current_user, verify_raw_token

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


@router.post("/register", status_code=status.HTTP_201_CREATED)
async def register_patient(
    request: Request,
    decoded_token: Dict[str, Any] = Depends(verify_raw_token),
    auth_client: Any = Depends(get_auth_client),
    db: Any = Depends(get_firestore_client),
) -> Dict[str, Any]:
    """
    Complete self-registration for a newly signed-up Firebase Auth user.
    Strictly forces role='patient' and rejects any attempt to self-assign a role.
    """
    raw_body = await request.json()
    if any(k in raw_body for k in ("role", "permissions", "isActive")):
        uid = decoded_token.get("uid", "unknown")
        log_audit_event(
            db,
            actor_uid=uid,
            actor_email=decoded_token.get("email", ""),
            actor_role="unassigned",
            action="SELF_ROLE_ASSIGNMENT_BLOCKED",
            resource_type="users",
            resource_id=uid,
            status="denied",
            details={"attemptedFields": list(raw_body.keys())},
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access Denied: Users cannot assign their own roles or permissions.",
        )

    payload = RegisterPatientRequest(**raw_body)
    uid = decoded_token.get("uid") or decoded_token.get("sub")
    email = decoded_token.get("email", "")
    if not uid:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token UID.")

    user_ref = db.collection("users").document(uid)
    existing = user_ref.get()
    if existing.exists:
        return {"message": "Account already initialized.", "user": existing.to_dict()}

    now = datetime.now(timezone.utc).isoformat()
    assigned_role = "patient"
    default_perms = ROLE_DEFAULT_PERMISSIONS[assigned_role]

    auth_client.set_custom_user_claims(uid, {"role": assigned_role})

    user_doc = {
        "uid": uid,
        "email": email,
        "displayName": payload.displayName,
        "role": assigned_role,
        "permissions": default_perms,
        "isActive": True,
        "department": "Outpatient",
        "specialization": "",
        "phone": payload.phone,
        "createdAt": now,
        "updatedAt": now,
    }
    user_ref.set(user_doc)

    patient_id = f"pat_{uid[:12]}"
    patient_doc = {
        "id": patient_id,
        "userId": uid,
        "fullName": payload.displayName,
        "email": email,
        "phone": payload.phone,
        "dateOfBirth": payload.dateOfBirth,
        "bloodGroup": payload.bloodGroup,
        "allergies": payload.allergies,
        "emergencyContact": payload.emergencyContact,
        "status": "Stable",
        "assignedDoctorId": "",
        "assignedDoctorName": "Unassigned",
        "assignedNurseId": "",
        "assignedNurseName": "Unassigned",
        "roomNumber": "Intake",
        "latestVitals": {
            "temperature": 36.8,
            "pulse": 72,
            "bloodPressure": "120/80 mmHg",
            "respiratoryRate": 16,
            "oxygenSaturation": 99,
            "recordedAt": now,
            "recordedBy": "System Intake",
            "notes": "Initial intake baseline",
        },
        "vitalsHistory": [],
        "diagnoses": [],
        "medicalHistory": ["Self-registered patient profile created."],
        "medicalInstructions": "Awaiting initial physician consultation.",
        "createdAt": now,
        "updatedAt": now,
    }
    db.collection("patients").document(patient_id).set(patient_doc)

    log_audit_event(
        db,
        actor_uid=uid,
        actor_email=email,
        actor_role=assigned_role,
        action="USER_SELF_REGISTERED",
        resource_type="users",
        resource_id=uid,
        status="allowed",
        details={"forcedRole": assigned_role, "patientId": patient_id},
    )

    return {
        "message": "Patient account registered securely.",
        "user": user_doc,
        "patientId": patient_id,
    }


@router.get("/me")
def get_me(
    user: AuthenticatedUser = Depends(get_current_user),
    db: Any = Depends(get_firestore_client),
) -> Dict[str, Any]:
    """Return the authenticated user's verified profile, role, and permissions."""
    patient_id = None
    if user.role == "patient":
        matches = db.collection("patients").where("userId", "==", user.uid).limit(1).stream()
        for doc in matches:
            patient_id = doc.id
            break

    return {
        "user": user.model_dump(),
        "patientId": patient_id,
    }


@router.get("/verify-access/{target_role}")
def verify_role_route_access(
    target_role: str,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Any = Depends(get_firestore_client),
) -> Dict[str, Any]:
    """Server-side verification check used to enforce dashboard route access."""
    if user.role != target_role:
        log_audit_event(
            db,
            actor_uid=user.uid,
            actor_email=user.email,
            actor_role=user.role,
            action="UNAUTHORIZED_ROUTE_ACCESS",
            resource_type="dashboard",
            resource_id=target_role,
            status="denied",
            details={"userRole": user.role, "attemptedRoute": target_role},
        )
        return {
            "authorized": False,
            "role": user.role,
            "detail": ACCESS_DENIED_MESSAGE,
        }
    return {"authorized": True, "role": user.role}


@router.post("/probe-restricted")
def probe_restricted_access(
    user: AuthenticatedUser = Depends(get_current_user),
    db: Any = Depends(get_firestore_client),
) -> Dict[str, Any]:
    """
    Demonstrate server-side RBAC enforcement cleanly for the UI Test Restricted API button
    while recording the denied attempt in `audit_logs`.
    """
    if user.role == "admin":
        tested_endpoint = "POST /api/patients/pat_demo_001/diagnosis"
        required_roles = ["doctor"]
        required_perm = "diagnosis:write"
    else:
        tested_endpoint = "GET /api/admin/stats"
        required_roles = ["admin"]
        required_perm = "users:read"

    allowed = (user.role in required_roles) and (required_perm in user.permissions)
    if not allowed:
        log_audit_event(
            db,
            actor_uid=user.uid,
            actor_email=user.email,
            actor_role=user.role,
            action="UNAUTHORIZED_ACCESS_ATTEMPT",
            resource_type="rbac_probe",
            resource_id=tested_endpoint,
            status="denied",
            details={
                "requiredRoles": required_roles,
                "requiredPermission": required_perm,
                "userPermissions": user.permissions,
            },
        )
        return {
            "allowed": False,
            "role": user.role,
            "testedEndpoint": tested_endpoint,
            "detail": ACCESS_DENIED_MESSAGE,
        }

    return {
        "allowed": True,
        "role": user.role,
        "testedEndpoint": tested_endpoint,
        "detail": "Permitted",
    }
