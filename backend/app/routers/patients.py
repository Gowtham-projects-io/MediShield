from datetime import datetime, timezone
from typing import Any, Dict, List
import uuid

from fastapi import APIRouter, Depends, HTTPException, status

from app.audit import log_audit_event
from app.firebase_client import get_firestore_client
from app.models import (
    AddDiagnosisRequest,
    AuthenticatedUser,
    RecordVitalsRequest,
    UpdatePatientStatusRequest,
)
from app.security import ACCESS_DENIED_MESSAGE, get_current_user, require_access

router = APIRouter(prefix="/api/patients", tags=["Patients"])


def _can_access_patient(user: AuthenticatedUser, patient: Dict[str, Any]) -> bool:
    if user.role == "admin" and "patients:read_all" in user.permissions:
        return True
    if user.role == "doctor" and "patients:read_assigned" in user.permissions:
        return patient.get("assignedDoctorId") == user.uid
    if user.role == "nurse" and "patients:read_assigned" in user.permissions:
        return patient.get("assignedNurseId") == user.uid
    if user.role == "patient" and "records:read_own" in user.permissions:
        return patient.get("userId") == user.uid
    return False


def _sanitize_for_nurse(patient: Dict[str, Any]) -> Dict[str, Any]:
    """Expose clinical care fields, vitals, status, and medical instructions permitted for nurses."""
    return {
        "id": patient.get("id"),
        "fullName": patient.get("fullName"),
        "dateOfBirth": patient.get("dateOfBirth"),
        "bloodGroup": patient.get("bloodGroup"),
        "allergies": patient.get("allergies", []),
        "status": patient.get("status"),
        "roomNumber": patient.get("roomNumber"),
        "assignedDoctorId": patient.get("assignedDoctorId"),
        "assignedDoctorName": patient.get("assignedDoctorName"),
        "assignedNurseId": patient.get("assignedNurseId"),
        "assignedNurseName": patient.get("assignedNurseName"),
        "latestVitals": patient.get("latestVitals"),
        "vitalsHistory": patient.get("vitalsHistory", []),
        "medicalInstructions": patient.get("medicalInstructions", ""),
        "updatedAt": patient.get("updatedAt"),
    }


@router.get("")
def list_patients(
    user: AuthenticatedUser = Depends(get_current_user),
    db: Any = Depends(get_firestore_client),
) -> Dict[str, List[Dict[str, Any]]]:
    col = db.collection("patients")
    results: List[Dict[str, Any]] = []

    if user.role == "admin" and "patients:read_all" in user.permissions:
        docs = col.stream()
    elif user.role == "doctor" and "patients:read_assigned" in user.permissions:
        docs = col.where("assignedDoctorId", "==", user.uid).stream()
    elif user.role == "nurse" and "patients:read_assigned" in user.permissions:
        docs = col.where("assignedNurseId", "==", user.uid).stream()
    elif user.role == "patient" and "records:read_own" in user.permissions:
        docs = col.where("userId", "==", user.uid).stream()
    else:
        log_audit_event(
            db,
            actor_uid=user.uid,
            actor_email=user.email,
            actor_role=user.role,
            action="UNAUTHORIZED_PATIENTS_LIST",
            resource_type="patients",
            resource_id="collection",
            status="denied",
        )
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=ACCESS_DENIED_MESSAGE)

    for doc in docs:
        data = doc.to_dict() or {}
        data["id"] = doc.id
        if user.role == "nurse":
            results.append(_sanitize_for_nurse(data))
        else:
            results.append(data)

    results.sort(key=lambda item: item.get("fullName", ""))
    return {"patients": results}


@router.get("/{patient_id}")
def get_patient_detail(
    patient_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Any = Depends(get_firestore_client),
) -> Dict[str, Any]:
    snap = db.collection("patients").document(patient_id).get()
    if not snap.exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient record not found.")

    patient = snap.to_dict() or {}
    patient["id"] = snap.id

    if not _can_access_patient(user, patient):
        log_audit_event(
            db,
            actor_uid=user.uid,
            actor_email=user.email,
            actor_role=user.role,
            action="UNAUTHORIZED_PATIENT_RECORD_ACCESS",
            resource_type="patients",
            resource_id=patient_id,
            status="denied",
        )
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=ACCESS_DENIED_MESSAGE)

    log_audit_event(
        db,
        actor_uid=user.uid,
        actor_email=user.email,
        actor_role=user.role,
        action="PATIENT_RECORD_VIEWED",
        resource_type="patients",
        resource_id=patient_id,
        status="allowed",
    )

    if user.role == "nurse":
        return {"patient": _sanitize_for_nurse(patient)}
    return {"patient": patient}


@router.post("/{patient_id}/vitals")
def record_patient_vitals(
    patient_id: str,
    payload: RecordVitalsRequest,
    user: AuthenticatedUser = Depends(
        require_access(roles=("doctor", "nurse"), permission="vitals:write", resource_type="vitals")
    ),
    db: Any = Depends(get_firestore_client),
) -> Dict[str, Any]:
    ref = db.collection("patients").document(patient_id)
    snap = ref.get()
    if not snap.exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient record not found.")

    patient = snap.to_dict() or {}
    is_assigned = (
        (user.role == "doctor" and patient.get("assignedDoctorId") == user.uid)
        or (user.role == "nurse" and patient.get("assignedNurseId") == user.uid)
    )
    if not is_assigned:
        log_audit_event(
            db,
            actor_uid=user.uid,
            actor_email=user.email,
            actor_role=user.role,
            action="UNAUTHORIZED_VITALS_WRITE",
            resource_type="patients",
            resource_id=patient_id,
            status="denied",
        )
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=ACCESS_DENIED_MESSAGE)

    now = datetime.now(timezone.utc).isoformat()
    vital_entry = {
        "id": f"vit_{uuid.uuid4().hex[:10]}",
        "temperature": payload.temperature,
        "pulse": payload.pulse,
        "bloodPressure": payload.bloodPressure,
        "respiratoryRate": payload.respiratoryRate,
        "oxygenSaturation": payload.oxygenSaturation,
        "notes": payload.notes,
        "recordedAt": now,
        "recordedBy": user.displayName,
        "recordedByUid": user.uid,
        "recordedByRole": user.role,
    }

    history = list(patient.get("vitalsHistory", []))
    history.insert(0, vital_entry)
    updates: Dict[str, Any] = {
        "latestVitals": vital_entry,
        "vitalsHistory": history[:30],
        "updatedAt": now,
    }
    if payload.status is not None:
        updates["status"] = payload.status

    ref.update(updates)

    log_audit_event(
        db,
        actor_uid=user.uid,
        actor_email=user.email,
        actor_role=user.role,
        action="VITALS_RECORDED",
        resource_type="patients",
        resource_id=patient_id,
        status="allowed",
        details={
            "temperature": payload.temperature,
            "pulse": payload.pulse,
            "bloodPressure": payload.bloodPressure,
        },
    )
    updated = ref.get().to_dict() or {}
    updated["id"] = ref.id
    return {"patient": _sanitize_for_nurse(updated) if user.role == "nurse" else updated}


@router.patch("/{patient_id}/status")
def update_patient_status(
    patient_id: str,
    payload: UpdatePatientStatusRequest,
    user: AuthenticatedUser = Depends(
        require_access(roles=("doctor", "nurse"), permission="status:update", resource_type="patient_status")
    ),
    db: Any = Depends(get_firestore_client),
) -> Dict[str, Any]:
    ref = db.collection("patients").document(patient_id)
    snap = ref.get()
    if not snap.exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient record not found.")

    patient = snap.to_dict() or {}
    is_assigned = (
        (user.role == "doctor" and patient.get("assignedDoctorId") == user.uid)
        or (user.role == "nurse" and patient.get("assignedNurseId") == user.uid)
    )
    if not is_assigned:
        log_audit_event(
            db,
            actor_uid=user.uid,
            actor_email=user.email,
            actor_role=user.role,
            action="UNAUTHORIZED_STATUS_UPDATE",
            resource_type="patients",
            resource_id=patient_id,
            status="denied",
        )
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=ACCESS_DENIED_MESSAGE)

    now = datetime.now(timezone.utc).isoformat()
    previous_status = patient.get("status")
    ref.update({"status": payload.status, "updatedAt": now})

    log_audit_event(
        db,
        actor_uid=user.uid,
        actor_email=user.email,
        actor_role=user.role,
        action="PATIENT_STATUS_UPDATED",
        resource_type="patients",
        resource_id=patient_id,
        status="allowed",
        details={"previousStatus": previous_status, "newStatus": payload.status, "note": payload.note},
    )
    updated = ref.get().to_dict() or {}
    updated["id"] = ref.id
    return {"patient": _sanitize_for_nurse(updated) if user.role == "nurse" else updated}


@router.post("/{patient_id}/diagnosis")
def add_diagnosis(
    patient_id: str,
    payload: AddDiagnosisRequest,
    user: AuthenticatedUser = Depends(
        require_access(roles=("doctor",), permission="diagnosis:write", resource_type="diagnosis")
    ),
    db: Any = Depends(get_firestore_client),
) -> Dict[str, Any]:
    ref = db.collection("patients").document(patient_id)
    snap = ref.get()
    if not snap.exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient record not found.")

    patient = snap.to_dict() or {}
    if patient.get("assignedDoctorId") != user.uid:
        log_audit_event(
            db,
            actor_uid=user.uid,
            actor_email=user.email,
            actor_role=user.role,
            action="UNAUTHORIZED_DIAGNOSIS_WRITE",
            resource_type="patients",
            resource_id=patient_id,
            status="denied",
        )
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=ACCESS_DENIED_MESSAGE)

    now = datetime.now(timezone.utc).isoformat()
    diag_entry = {
        "id": f"diag_{uuid.uuid4().hex[:10]}",
        "condition": payload.condition,
        "icdCode": payload.icdCode,
        "severity": payload.severity,
        "notes": payload.notes,
        "diagnosedBy": user.displayName,
        "diagnosedByUid": user.uid,
        "diagnosedAt": now,
    }

    diagnoses = list(patient.get("diagnoses", []))
    diagnoses.insert(0, diag_entry)

    history = list(patient.get("medicalHistory", []))
    history.insert(0, f"{now[:10]} — {payload.condition} ({payload.severity}) by {user.displayName}")

    updates: Dict[str, Any] = {
        "diagnoses": diagnoses,
        "medicalHistory": history[:40],
        "updatedAt": now,
    }
    if payload.medicalInstructions:
        updates["medicalInstructions"] = payload.medicalInstructions

    ref.update(updates)

    log_audit_event(
        db,
        actor_uid=user.uid,
        actor_email=user.email,
        actor_role=user.role,
        action="DIAGNOSIS_ADDED",
        resource_type="patients",
        resource_id=patient_id,
        status="allowed",
        details={"condition": payload.condition, "severity": payload.severity},
    )

    updated = ref.get().to_dict() or {}
    updated["id"] = ref.id
    return {"patient": updated}
