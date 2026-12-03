from datetime import datetime, timezone
from typing import Any, Dict, List
import uuid

from fastapi import APIRouter, Depends, HTTPException, status

from app.audit import log_audit_event
from app.firebase_client import get_firestore_client
from app.models import (
    AuthenticatedUser,
    CreateAppointmentRequest,
    UpdateAppointmentRequest,
)
from app.security import ACCESS_DENIED_MESSAGE, get_current_user, require_access

router = APIRouter(prefix="/api/appointments", tags=["Appointments"])


@router.get("")
def list_appointments(
    user: AuthenticatedUser = Depends(get_current_user),
    db: Any = Depends(get_firestore_client),
) -> Dict[str, List[Dict[str, Any]]]:
    col = db.collection("appointments")
    if user.role == "admin" and "appointments:read" in user.permissions:
        docs = col.stream()
    elif user.role == "doctor" and "appointments:read" in user.permissions:
        docs = col.where("doctorId", "==", user.uid).stream()
    elif user.role == "nurse" and "appointments:read" in user.permissions:
        docs = col.where("nurseId", "==", user.uid).stream()
    elif user.role == "patient" and "appointments:read_own" in user.permissions:
        docs = col.where("patientUserId", "==", user.uid).stream()
    else:
        log_audit_event(
            db,
            actor_uid=user.uid,
            actor_email=user.email,
            actor_role=user.role,
            action="UNAUTHORIZED_APPOINTMENTS_LIST",
            resource_type="appointments",
            resource_id="collection",
            status="denied",
        )
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=ACCESS_DENIED_MESSAGE)

    items = []
    for doc in docs:
        data = doc.to_dict() or {}
        data["id"] = doc.id
        items.append(data)
    items.sort(key=lambda a: a.get("scheduledAt", ""))
    return {"appointments": items}


@router.post("", status_code=status.HTTP_201_CREATED)
def create_appointment(
    payload: CreateAppointmentRequest,
    user: AuthenticatedUser = Depends(
        require_access(roles=("admin", "doctor"), permission="appointments:write", resource_type="appointments")
    ),
    db: Any = Depends(get_firestore_client),
) -> Dict[str, Any]:
    pat_snap = db.collection("patients").document(payload.patientId).get()
    if not pat_snap.exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found.")
    patient = pat_snap.to_dict() or {}

    if user.role == "doctor" and payload.doctorId != user.uid:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=ACCESS_DENIED_MESSAGE)

    doc_snap = db.collection("users").document(payload.doctorId).get()
    if not doc_snap.exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Doctor not found.")
    doctor = doc_snap.to_dict() or {}

    nurse_name = "Unassigned"
    if payload.nurseId:
        nurse_snap = db.collection("users").document(payload.nurseId).get()
        if nurse_snap.exists:
            nurse_name = (nurse_snap.to_dict() or {}).get("displayName", "Nurse")

    now = datetime.now(timezone.utc).isoformat()
    appt_id = f"appt_{uuid.uuid4().hex[:10]}"
    appt_doc = {
        "id": appt_id,
        "patientId": payload.patientId,
        "patientUserId": patient.get("userId", ""),
        "patientName": patient.get("fullName", ""),
        "doctorId": payload.doctorId,
        "doctorName": doctor.get("displayName", ""),
        "nurseId": payload.nurseId or patient.get("assignedNurseId", ""),
        "nurseName": nurse_name,
        "scheduledAt": payload.scheduledAt,
        "reason": payload.reason,
        "department": payload.department,
        "status": "Scheduled",
        "notes": "",
        "createdAt": now,
        "updatedAt": now,
    }
    db.collection("appointments").document(appt_id).set(appt_doc)

    log_audit_event(
        db,
        actor_uid=user.uid,
        actor_email=user.email,
        actor_role=user.role,
        action="APPOINTMENT_CREATED",
        resource_type="appointments",
        resource_id=appt_id,
        status="allowed",
        details={"patientId": payload.patientId, "scheduledAt": payload.scheduledAt},
    )
    return {"appointment": appt_doc}


@router.patch("/{appointment_id}")
def update_appointment(
    appointment_id: str,
    payload: UpdateAppointmentRequest,
    user: AuthenticatedUser = Depends(
        require_access(roles=("admin", "doctor"), permission="appointments:write", resource_type="appointments")
    ),
    db: Any = Depends(get_firestore_client),
) -> Dict[str, Any]:
    ref = db.collection("appointments").document(appointment_id)
    snap = ref.get()
    if not snap.exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found.")

    appt = snap.to_dict() or {}
    if user.role == "doctor" and appt.get("doctorId") != user.uid:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=ACCESS_DENIED_MESSAGE)

    updates: Dict[str, Any] = {"updatedAt": datetime.now(timezone.utc).isoformat()}
    for field in ("status", "scheduledAt", "notes"):
        val = getattr(payload, field)
        if val is not None:
            updates[field] = val

    ref.update(updates)
    log_audit_event(
        db,
        actor_uid=user.uid,
        actor_email=user.email,
        actor_role=user.role,
        action="APPOINTMENT_UPDATED",
        resource_type="appointments",
        resource_id=appointment_id,
        status="allowed",
        details=updates,
    )
    updated = ref.get().to_dict() or {}
    updated["id"] = ref.id
    return {"appointment": updated}
