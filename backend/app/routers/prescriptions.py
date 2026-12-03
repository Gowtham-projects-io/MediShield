from datetime import datetime, timezone
from typing import Any, Dict, List
import uuid

from fastapi import APIRouter, Depends, HTTPException, status

from app.audit import log_audit_event
from app.firebase_client import get_firestore_client
from app.models import (
    AuthenticatedUser,
    CreatePrescriptionRequest,
    UpdatePrescriptionRequest,
)
from app.security import ACCESS_DENIED_MESSAGE, get_current_user, require_access

router = APIRouter(prefix="/api/prescriptions", tags=["Prescriptions"])


@router.get("")
def list_prescriptions(
    user: AuthenticatedUser = Depends(get_current_user),
    db: Any = Depends(get_firestore_client),
) -> Dict[str, List[Dict[str, Any]]]:
    col = db.collection("prescriptions")
    results: List[Dict[str, Any]] = []

    if user.role == "admin" and "prescriptions:read" in user.permissions:
        docs = col.stream()
    elif user.role == "doctor" and "prescriptions:read" in user.permissions:
        assigned_ids = {
            p.id
            for p in db.collection("patients").where("assignedDoctorId", "==", user.uid).stream()
        }
        docs = [
            d
            for d in col.stream()
            if (d.to_dict() or {}).get("doctorId") == user.uid
            or (d.to_dict() or {}).get("patientId") in assigned_ids
        ]
    elif user.role == "nurse" and "prescriptions:read" in user.permissions:
        assigned_ids = {
            p.id
            for p in db.collection("patients").where("assignedNurseId", "==", user.uid).stream()
        }
        docs = [
            d
            for d in col.stream()
            if (d.to_dict() or {}).get("patientId") in assigned_ids
        ]
    elif user.role == "patient" and "prescriptions:read_own" in user.permissions:
        docs = col.where("patientUserId", "==", user.uid).stream()
    else:
        log_audit_event(
            db,
            actor_uid=user.uid,
            actor_email=user.email,
            actor_role=user.role,
            action="UNAUTHORIZED_PRESCRIPTIONS_LIST",
            resource_type="prescriptions",
            resource_id="collection",
            status="denied",
        )
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=ACCESS_DENIED_MESSAGE)

    for doc in docs:
        item = doc.to_dict() or {}
        item["id"] = doc.id
        results.append(item)

    results.sort(key=lambda r: r.get("createdAt", ""), reverse=True)
    return {"prescriptions": results}


@router.post("", status_code=status.HTTP_201_CREATED)
def create_prescription(
    payload: CreatePrescriptionRequest,
    user: AuthenticatedUser = Depends(
        require_access(roles=("doctor",), permission="prescriptions:write", resource_type="prescriptions")
    ),
    db: Any = Depends(get_firestore_client),
) -> Dict[str, Any]:
    pat_snap = db.collection("patients").document(payload.patientId).get()
    if not pat_snap.exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient record not found.")

    patient = pat_snap.to_dict() or {}
    if patient.get("assignedDoctorId") != user.uid:
        log_audit_event(
            db,
            actor_uid=user.uid,
            actor_email=user.email,
            actor_role=user.role,
            action="UNAUTHORIZED_PRESCRIPTION_CREATE",
            resource_type="prescriptions",
            resource_id=payload.patientId,
            status="denied",
        )
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=ACCESS_DENIED_MESSAGE)

    now = datetime.now(timezone.utc).isoformat()
    rx_id = f"rx_{uuid.uuid4().hex[:10]}"
    rx_doc = {
        "id": rx_id,
        "patientId": payload.patientId,
        "patientUserId": patient.get("userId", ""),
        "patientName": patient.get("fullName", ""),
        "doctorId": user.uid,
        "doctorName": user.displayName,
        "medicationName": payload.medicationName,
        "dosage": payload.dosage,
        "frequency": payload.frequency,
        "duration": payload.duration,
        "instructions": payload.instructions,
        "status": "Active",
        "createdAt": now,
        "updatedAt": now,
    }
    db.collection("prescriptions").document(rx_id).set(rx_doc)

    log_audit_event(
        db,
        actor_uid=user.uid,
        actor_email=user.email,
        actor_role=user.role,
        action="PRESCRIPTION_CREATED",
        resource_type="prescriptions",
        resource_id=rx_id,
        status="allowed",
        details={"patientId": payload.patientId, "medication": payload.medicationName},
    )
    return {"prescription": rx_doc}


@router.patch("/{prescription_id}")
def update_prescription(
    prescription_id: str,
    payload: UpdatePrescriptionRequest,
    user: AuthenticatedUser = Depends(
        require_access(roles=("doctor",), permission="prescriptions:write", resource_type="prescriptions")
    ),
    db: Any = Depends(get_firestore_client),
) -> Dict[str, Any]:
    ref = db.collection("prescriptions").document(prescription_id)
    snap = ref.get()
    if not snap.exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Prescription not found.")

    rx = snap.to_dict() or {}
    if rx.get("doctorId") != user.uid:
        log_audit_event(
            db,
            actor_uid=user.uid,
            actor_email=user.email,
            actor_role=user.role,
            action="UNAUTHORIZED_PRESCRIPTION_UPDATE",
            resource_type="prescriptions",
            resource_id=prescription_id,
            status="denied",
        )
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=ACCESS_DENIED_MESSAGE)

    updates: Dict[str, Any] = {"updatedAt": datetime.now(timezone.utc).isoformat()}
    for field in ("dosage", "frequency", "duration", "instructions", "status"):
        val = getattr(payload, field)
        if val is not None:
            updates[field] = val

    ref.update(updates)
    log_audit_event(
        db,
        actor_uid=user.uid,
        actor_email=user.email,
        actor_role=user.role,
        action="PRESCRIPTION_UPDATED",
        resource_type="prescriptions",
        resource_id=prescription_id,
        status="allowed",
        details=updates,
    )
    updated = ref.get().to_dict() or {}
    updated["id"] = ref.id
    return {"prescription": updated}
