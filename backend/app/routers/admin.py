from datetime import datetime, timezone
from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException, status

from app.audit import log_audit_event
from app.firebase_client import get_auth_client, get_firestore_client
from app.models import (
    ALL_PERMISSIONS,
    AssignCareTeamRequest,
    AssignRoleRequest,
    AuthenticatedUser,
    CreateUserRequest,
    ROLE_DEFAULT_PERMISSIONS,
    UpdatePermissionsRequest,
    UpdateUserRequest,
)
from app.security import require_access

router = APIRouter(prefix="/api/admin", tags=["Admin"])


@router.get("/stats")
def get_admin_stats(
    user: AuthenticatedUser = Depends(require_access(roles=("admin",), permission="users:read", resource_type="admin_stats")),
    db: Any = Depends(get_firestore_client),
) -> Dict[str, Any]:
    users = [doc.to_dict() for doc in db.collection("users").stream()]
    patients = list(db.collection("patients").stream())
    prescriptions = list(db.collection("prescriptions").stream())
    appointments = list(db.collection("appointments").stream())
    audit_logs = list(db.collection("audit_logs").stream())

    role_counts = {"admin": 0, "doctor": 0, "nurse": 0, "patient": 0}
    active_count = 0
    inactive_count = 0
    for u in users:
        r = u.get("role", "patient")
        if r in role_counts:
            role_counts[r] += 1
        if u.get("isActive", False):
            active_count += 1
        else:
            inactive_count += 1

    denied_events = sum(1 for log in audit_logs if (log.to_dict() or {}).get("status") == "denied")

    return {
        "doctors": role_counts["doctor"],
        "nurses": role_counts["nurse"],
        "patients": role_counts["patient"],
        "admins": role_counts["admin"],
        "totalUsers": len(users),
        "activeUsers": active_count,
        "inactiveUsers": inactive_count,
        "patientRecords": len(patients),
        "prescriptions": len(prescriptions),
        "appointments": len(appointments),
        "auditLogs": len(audit_logs),
        "deniedAttempts": denied_events,
    }


@router.get("/permissions-catalog")
def get_permissions_catalog(
    user: AuthenticatedUser = Depends(require_access(roles=("admin",), permission="permissions:manage", resource_type="permissions")),
) -> Dict[str, Any]:
    return {
        "allPermissions": ALL_PERMISSIONS,
        "roleDefaults": ROLE_DEFAULT_PERMISSIONS,
    }


@router.get("/users")
def list_users(
    user: AuthenticatedUser = Depends(require_access(roles=("admin",), permission="users:read", resource_type="users")),
    db: Any = Depends(get_firestore_client),
) -> Dict[str, List[Dict[str, Any]]]:
    docs = [doc.to_dict() for doc in db.collection("users").stream()]
    docs.sort(key=lambda d: d.get("createdAt", ""), reverse=True)
    return {"users": docs}


@router.post("/users", status_code=status.HTTP_201_CREATED)
def create_user(
    payload: CreateUserRequest,
    user: AuthenticatedUser = Depends(require_access(roles=("admin",), permission="users:write", resource_type="users")),
    auth_client: Any = Depends(get_auth_client),
    db: Any = Depends(get_firestore_client),
) -> Dict[str, Any]:
    try:
        created = auth_client.create_user(
            email=payload.email,
            password=payload.password,
            display_name=payload.displayName,
            disabled=False,
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Could not create Firebase Auth user: {exc}",
        ) from exc

    uid = created.uid
    auth_client.set_custom_user_claims(uid, {"role": payload.role})

    now = datetime.now(timezone.utc).isoformat()
    user_doc = {
        "uid": uid,
        "email": payload.email,
        "displayName": payload.displayName,
        "role": payload.role,
        "permissions": list(ROLE_DEFAULT_PERMISSIONS[payload.role]),
        "isActive": True,
        "department": payload.department,
        "specialization": payload.specialization,
        "phone": payload.phone,
        "createdAt": now,
        "updatedAt": now,
    }
    db.collection("users").document(uid).set(user_doc)

    if payload.role == "patient":
        patient_id = f"pat_{uid[:12]}"
        db.collection("patients").document(patient_id).set(
            {
                "id": patient_id,
                "userId": uid,
                "fullName": payload.displayName,
                "email": payload.email,
                "phone": payload.phone,
                "dateOfBirth": "1990-01-01",
                "bloodGroup": "O+",
                "allergies": [],
                "emergencyContact": "",
                "status": "Stable",
                "assignedDoctorId": "",
                "assignedDoctorName": "Unassigned",
                "assignedNurseId": "",
                "assignedNurseName": "Unassigned",
                "roomNumber": "Outpatient",
                "latestVitals": {
                    "temperature": 36.8,
                    "pulse": 72,
                    "bloodPressure": "120/80 mmHg",
                    "respiratoryRate": 16,
                    "oxygenSaturation": 99,
                    "recordedAt": now,
                    "recordedBy": user.displayName,
                    "notes": "Baseline intake",
                },
                "vitalsHistory": [],
                "diagnoses": [],
                "medicalHistory": ["Registered by Admin."],
                "medicalInstructions": "Pending care team assignment.",
                "createdAt": now,
                "updatedAt": now,
            }
        )

    log_audit_event(
        db,
        actor_uid=user.uid,
        actor_email=user.email,
        actor_role=user.role,
        action="ADMIN_USER_CREATED",
        resource_type="users",
        resource_id=uid,
        status="allowed",
        details={"email": payload.email, "role": payload.role},
    )
    return {"user": user_doc}


@router.patch("/users/{target_uid}")
def update_user(
    target_uid: str,
    payload: UpdateUserRequest,
    user: AuthenticatedUser = Depends(require_access(roles=("admin",), permission="users:write", resource_type="users")),
    auth_client: Any = Depends(get_auth_client),
    db: Any = Depends(get_firestore_client),
) -> Dict[str, Any]:
    ref = db.collection("users").document(target_uid)
    snap = ref.get()
    if not snap.exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    updates: Dict[str, Any] = {"updatedAt": datetime.now(timezone.utc).isoformat()}
    auth_updates: Dict[str, Any] = {}

    if payload.displayName is not None:
        updates["displayName"] = payload.displayName
        auth_updates["display_name"] = payload.displayName
    if payload.department is not None:
        updates["department"] = payload.department
    if payload.specialization is not None:
        updates["specialization"] = payload.specialization
    if payload.phone is not None:
        updates["phone"] = payload.phone
    if payload.isActive is not None:
        if target_uid == user.uid and not payload.isActive:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot deactivate your own admin account.")
        updates["isActive"] = payload.isActive
        auth_updates["disabled"] = not payload.isActive

    if auth_updates:
        auth_client.update_user(target_uid, **auth_updates)

    ref.update(updates)
    updated_doc = ref.get().to_dict()

    log_audit_event(
        db,
        actor_uid=user.uid,
        actor_email=user.email,
        actor_role=user.role,
        action="ADMIN_USER_UPDATED",
        resource_type="users",
        resource_id=target_uid,
        status="allowed",
        details={"updatedFields": list(updates.keys())},
    )
    return {"user": updated_doc}


@router.patch("/users/{target_uid}/role")
def assign_user_role(
    target_uid: str,
    payload: AssignRoleRequest,
    user: AuthenticatedUser = Depends(require_access(roles=("admin",), permission="users:assign_role", resource_type="users")),
    auth_client: Any = Depends(get_auth_client),
    db: Any = Depends(get_firestore_client),
) -> Dict[str, Any]:
    if target_uid == user.uid and payload.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Admins cannot demote their own active session account.",
        )

    ref = db.collection("users").document(target_uid)
    snap = ref.get()
    if not snap.exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    previous_role = (snap.to_dict() or {}).get("role")
    auth_client.set_custom_user_claims(target_uid, {"role": payload.role})

    new_perms = list(ROLE_DEFAULT_PERMISSIONS[payload.role])
    ref.update(
        {
            "role": payload.role,
            "permissions": new_perms,
            "updatedAt": datetime.now(timezone.utc).isoformat(),
        }
    )
    updated_doc = ref.get().to_dict()

    log_audit_event(
        db,
        actor_uid=user.uid,
        actor_email=user.email,
        actor_role=user.role,
        action="ADMIN_ROLE_ASSIGNED",
        resource_type="users",
        resource_id=target_uid,
        status="allowed",
        details={"previousRole": previous_role, "newRole": payload.role},
    )
    return {"user": updated_doc}


@router.patch("/users/{target_uid}/permissions")
def update_user_permissions(
    target_uid: str,
    payload: UpdatePermissionsRequest,
    user: AuthenticatedUser = Depends(require_access(roles=("admin",), permission="permissions:manage", resource_type="permissions")),
    db: Any = Depends(get_firestore_client),
) -> Dict[str, Any]:
    invalid = [p for p in payload.permissions if p not in ALL_PERMISSIONS]
    if invalid:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unknown permissions requested: {invalid}",
        )

    ref = db.collection("users").document(target_uid)
    if not ref.get().exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    deduped = sorted(set(payload.permissions))
    ref.update({"permissions": deduped, "updatedAt": datetime.now(timezone.utc).isoformat()})
    updated_doc = ref.get().to_dict()

    log_audit_event(
        db,
        actor_uid=user.uid,
        actor_email=user.email,
        actor_role=user.role,
        action="ADMIN_PERMISSIONS_UPDATED",
        resource_type="users",
        resource_id=target_uid,
        status="allowed",
        details={"permissions": deduped},
    )
    return {"user": updated_doc}


@router.post("/users/{target_uid}/deactivate")
def deactivate_user(
    target_uid: str,
    user: AuthenticatedUser = Depends(require_access(roles=("admin",), permission="users:write", resource_type="users")),
    auth_client: Any = Depends(get_auth_client),
    db: Any = Depends(get_firestore_client),
) -> Dict[str, Any]:
    if target_uid == user.uid:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot deactivate your own account.")

    ref = db.collection("users").document(target_uid)
    if not ref.get().exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    auth_client.update_user(target_uid, disabled=True)
    ref.update({"isActive": False, "updatedAt": datetime.now(timezone.utc).isoformat()})

    log_audit_event(
        db,
        actor_uid=user.uid,
        actor_email=user.email,
        actor_role=user.role,
        action="ADMIN_USER_DEACTIVATED",
        resource_type="users",
        resource_id=target_uid,
        status="allowed",
    )
    return {"user": ref.get().to_dict()}


@router.post("/users/{target_uid}/activate")
def activate_user(
    target_uid: str,
    user: AuthenticatedUser = Depends(require_access(roles=("admin",), permission="users:write", resource_type="users")),
    auth_client: Any = Depends(get_auth_client),
    db: Any = Depends(get_firestore_client),
) -> Dict[str, Any]:
    ref = db.collection("users").document(target_uid)
    if not ref.get().exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    auth_client.update_user(target_uid, disabled=False)
    ref.update({"isActive": True, "updatedAt": datetime.now(timezone.utc).isoformat()})

    log_audit_event(
        db,
        actor_uid=user.uid,
        actor_email=user.email,
        actor_role=user.role,
        action="ADMIN_USER_ACTIVATED",
        resource_type="users",
        resource_id=target_uid,
        status="allowed",
    )
    return {"user": ref.get().to_dict()}


@router.patch("/patients/{patient_id}/assign")
def assign_patient_care_team(
    patient_id: str,
    payload: AssignCareTeamRequest,
    user: AuthenticatedUser = Depends(require_access(roles=("admin",), permission="patients:assign", resource_type="patients")),
    db: Any = Depends(get_firestore_client),
) -> Dict[str, Any]:
    pat_ref = db.collection("patients").document(patient_id)
    pat_snap = pat_ref.get()
    if not pat_snap.exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient record not found.")

    updates: Dict[str, Any] = {"updatedAt": datetime.now(timezone.utc).isoformat()}

    if payload.assignedDoctorId is not None:
        if payload.assignedDoctorId == "":
            updates["assignedDoctorId"] = ""
            updates["assignedDoctorName"] = "Unassigned"
        else:
            doc_snap = db.collection("users").document(payload.assignedDoctorId).get()
            if not doc_snap.exists or (doc_snap.to_dict() or {}).get("role") != "doctor":
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid doctor UID.")
            updates["assignedDoctorId"] = payload.assignedDoctorId
            updates["assignedDoctorName"] = (doc_snap.to_dict() or {}).get("displayName", "Doctor")

    if payload.assignedNurseId is not None:
        if payload.assignedNurseId == "":
            updates["assignedNurseId"] = ""
            updates["assignedNurseName"] = "Unassigned"
        else:
            nurse_snap = db.collection("users").document(payload.assignedNurseId).get()
            if not nurse_snap.exists or (nurse_snap.to_dict() or {}).get("role") != "nurse":
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid nurse UID.")
            updates["assignedNurseId"] = payload.assignedNurseId
            updates["assignedNurseName"] = (nurse_snap.to_dict() or {}).get("displayName", "Nurse")

    pat_ref.update(updates)
    log_audit_event(
        db,
        actor_uid=user.uid,
        actor_email=user.email,
        actor_role=user.role,
        action="ADMIN_CARE_TEAM_ASSIGNED",
        resource_type="patients",
        resource_id=patient_id,
        status="allowed",
        details=updates,
    )
    return {"patient": pat_ref.get().to_dict()}


@router.get("/audit-logs")
def get_audit_logs(
    limit: int = 100,
    user: AuthenticatedUser = Depends(require_access(roles=("admin",), permission="audit:read", resource_type="audit_logs")),
    db: Any = Depends(get_firestore_client),
) -> Dict[str, List[Dict[str, Any]]]:
    capped = max(1, min(limit, 300))
    logs = []
    for doc in db.collection("audit_logs").stream():
        item = doc.to_dict() or {}
        item["id"] = doc.id
        logs.append(item)
    logs.sort(key=lambda item: item.get("timestamp", ""), reverse=True)
    return {"auditLogs": logs[:capped]}
