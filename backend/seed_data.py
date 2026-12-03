"""
Seed fictional healthcare RBAC demonstration data into Firebase Auth & Cloud Firestore.
Run against Firebase Emulator Suite or a configured Cloud Firebase project:
    python seed_data.py
"""

from datetime import datetime, timedelta, timezone
from typing import Dict

from app.firebase_client import get_auth_client, get_firestore_client
from app.models import ROLE_DEFAULT_PERMISSIONS

DEMO_PASSWORD = "DemoUser#2026"

DEMO_USERS = [
    {
        "uid": "demo_admin_elena",
        "email": "admin@medishield.demo",
        "displayName": "Elena Vance",
        "role": "admin",
        "department": "Hospital Administration",
        "specialization": "Health IT & Compliance",
        "phone": "+1 (555) 100-0001",
    },
    {
        "uid": "demo_doctor_marcus",
        "email": "doctor@medishield.demo",
        "displayName": "Dr. Marcus Chen",
        "role": "doctor",
        "department": "Cardiology",
        "specialization": "Interventional Cardiology",
        "phone": "+1 (555) 100-0002",
    },
    {
        "uid": "demo_doctor_priya",
        "email": "doctor2@medishield.demo",
        "displayName": "Dr. Priya Nair",
        "role": "doctor",
        "department": "Pulmonology",
        "specialization": "Respiratory Medicine",
        "phone": "+1 (555) 100-0005",
    },
    {
        "uid": "demo_nurse_sarah",
        "email": "nurse@medishield.demo",
        "displayName": "Sarah Jenkins, RN",
        "role": "nurse",
        "department": "Cardiology Ward",
        "specialization": "Critical Care Nursing",
        "phone": "+1 (555) 100-0003",
    },
    {
        "uid": "demo_patient_liam",
        "email": "patient@medishield.demo",
        "displayName": "Liam Patel",
        "role": "patient",
        "department": "Outpatient",
        "specialization": "",
        "phone": "+1 (555) 100-0004",
    },
    {
        "uid": "demo_patient_maya",
        "email": "patient2@medishield.demo",
        "displayName": "Maya Lin",
        "role": "patient",
        "department": "Pulmonology Ward",
        "specialization": "",
        "phone": "+1 (555) 100-0006",
    },
]


def ensure_auth_user(auth_client, user_spec: Dict) -> str:
    uid = user_spec["uid"]
    try:
        auth_client.get_user(uid)
        auth_client.update_user(
            uid,
            email=user_spec["email"],
            password=DEMO_PASSWORD,
            display_name=user_spec["displayName"],
            disabled=False,
        )
    except Exception:
        auth_client.create_user(
            uid=uid,
            email=user_spec["email"],
            password=DEMO_PASSWORD,
            display_name=user_spec["displayName"],
            disabled=False,
        )
    auth_client.set_custom_user_claims(uid, {"role": user_spec["role"]})
    return uid


def seed() -> None:
    auth_client = get_auth_client()
    db = get_firestore_client()
    now = datetime.now(timezone.utc)
    now_iso = now.isoformat()

    for spec in DEMO_USERS:
        uid = ensure_auth_user(auth_client, spec)
        db.collection("users").document(uid).set(
            {
                "uid": uid,
                "email": spec["email"],
                "displayName": spec["displayName"],
                "role": spec["role"],
                "permissions": list(ROLE_DEFAULT_PERMISSIONS[spec["role"]]),
                "isActive": True,
                "department": spec["department"],
                "specialization": spec["specialization"],
                "phone": spec["phone"],
                "createdAt": now_iso,
                "updatedAt": now_iso,
            }
        )

    patients = [
        {
            "id": "pat_demo_001",
            "userId": "demo_patient_liam",
            "fullName": "Liam Patel",
            "email": "patient@medishield.demo",
            "phone": "+1 (555) 100-0004",
            "dateOfBirth": "1989-04-12",
            "bloodGroup": "A+",
            "allergies": ["Penicillin"],
            "emergencyContact": "Neha Patel • +1 (555) 812-3344",
            "status": "Observation",
            "assignedDoctorId": "demo_doctor_marcus",
            "assignedDoctorName": "Dr. Marcus Chen",
            "assignedNurseId": "demo_nurse_sarah",
            "assignedNurseName": "Sarah Jenkins, RN",
            "roomNumber": "304-A",
            "latestVitals": {
                "id": "vit_seed_001",
                "temperature": 37.1,
                "pulse": 84,
                "bloodPressure": "138/88 mmHg",
                "respiratoryRate": 18,
                "oxygenSaturation": 97,
                "recordedAt": now_iso,
                "recordedBy": "Sarah Jenkins, RN",
                "recordedByUid": "demo_nurse_sarah",
                "recordedByRole": "nurse",
                "notes": "Mildly elevated blood pressure; resting comfortably.",
            },
            "vitalsHistory": [],
            "diagnoses": [
                {
                    "id": "diag_seed_001",
                    "condition": "Stage 1 Essential Hypertension",
                    "icdCode": "I10",
                    "severity": "Moderate",
                    "notes": "Monitor ambulatory blood pressure morning and evening; lifestyle counseling initiated.",
                    "diagnosedBy": "Dr. Marcus Chen",
                    "diagnosedByUid": "demo_doctor_marcus",
                    "diagnosedAt": now_iso,
                }
            ],
            "medicalHistory": [
                "2026-11-18 — Baseline ECG normal sinus rhythm.",
                "2025-05-10 — Seasonal allergic rhinitis managed conservatively.",
            ],
            "medicalInstructions": "Check BP every 4 hours. Low-sodium cardiac diet. Administer morning antihypertensive at 08:00.",
            "createdAt": now_iso,
            "updatedAt": now_iso,
        },
        {
            "id": "pat_demo_002",
            "userId": "demo_patient_maya",
            "fullName": "Maya Lin",
            "email": "patient2@medishield.demo",
            "phone": "+1 (555) 100-0006",
            "dateOfBirth": "1993-09-23",
            "bloodGroup": "O-",
            "allergies": ["Sulfa Drugs"],
            "emergencyContact": "David Lin • +1 (555) 394-1109",
            "status": "Stable",
            "assignedDoctorId": "demo_doctor_priya",
            "assignedDoctorName": "Dr. Priya Nair",
            "assignedNurseId": "demo_nurse_sarah",
            "assignedNurseName": "Sarah Jenkins, RN",
            "roomNumber": "212-B",
            "latestVitals": {
                "id": "vit_seed_002",
                "temperature": 36.7,
                "pulse": 72,
                "bloodPressure": "116/74 mmHg",
                "respiratoryRate": 15,
                "oxygenSaturation": 99,
                "recordedAt": now_iso,
                "recordedBy": "Sarah Jenkins, RN",
                "recordedByUid": "demo_nurse_sarah",
                "recordedByRole": "nurse",
                "notes": "Peak flow stable; no wheezing on auscultation.",
            },
            "vitalsHistory": [],
            "diagnoses": [
                {
                    "id": "diag_seed_002",
                    "condition": "Mild Persistent Asthma",
                    "icdCode": "J45.30",
                    "severity": "Mild",
                    "notes": "Well controlled on daily inhaled corticosteroid.",
                    "diagnosedBy": "Dr. Priya Nair",
                    "diagnosedByUid": "demo_doctor_priya",
                    "diagnosedAt": now_iso,
                }
            ],
            "medicalHistory": [
                "2026-10-02 — Pulmonary function test FEV1 92% predicted.",
            ],
            "medicalInstructions": "Monitor SpO2 twice daily. Keep rescue inhaler at bedside.",
            "createdAt": now_iso,
            "updatedAt": now_iso,
        },
    ]

    for pat in patients:
        db.collection("patients").document(pat["id"]).set(pat)

    prescriptions = [
        {
            "id": "rx_demo_001",
            "patientId": "pat_demo_001",
            "patientUserId": "demo_patient_liam",
            "patientName": "Liam Patel",
            "doctorId": "demo_doctor_marcus",
            "doctorName": "Dr. Marcus Chen",
            "medicationName": "Lisinopril",
            "dosage": "10 mg",
            "frequency": "Once daily",
            "duration": "30 days",
            "instructions": "Take orally every morning with water. Monitor for dizziness.",
            "status": "Active",
            "createdAt": now_iso,
            "updatedAt": now_iso,
        },
        {
            "id": "rx_demo_002",
            "patientId": "pat_demo_002",
            "patientUserId": "demo_patient_maya",
            "patientName": "Maya Lin",
            "doctorId": "demo_doctor_priya",
            "doctorName": "Dr. Priya Nair",
            "medicationName": "Budesonide Inhaler",
            "dosage": "180 mcg",
            "frequency": "Twice daily",
            "duration": "60 days",
            "instructions": "Rinse mouth after each inhalation.",
            "status": "Active",
            "createdAt": now_iso,
            "updatedAt": now_iso,
        },
    ]

    for rx in prescriptions:
        db.collection("prescriptions").document(rx["id"]).set(rx)

    appointments = [
        {
            "id": "appt_demo_001",
            "patientId": "pat_demo_001",
            "patientUserId": "demo_patient_liam",
            "patientName": "Liam Patel",
            "doctorId": "demo_doctor_marcus",
            "doctorName": "Dr. Marcus Chen",
            "nurseId": "demo_nurse_sarah",
            "nurseName": "Sarah Jenkins, RN",
            "scheduledAt": (now + timedelta(days=2)).isoformat(),
            "reason": "Hypertension Follow-up & ECG Review",
            "department": "Cardiology",
            "status": "Scheduled",
            "notes": "Bring 7-day home blood pressure log.",
            "createdAt": now_iso,
            "updatedAt": now_iso,
        },
        {
            "id": "appt_demo_002",
            "patientId": "pat_demo_002",
            "patientUserId": "demo_patient_maya",
            "patientName": "Maya Lin",
            "doctorId": "demo_doctor_priya",
            "doctorName": "Dr. Priya Nair",
            "nurseId": "demo_nurse_sarah",
            "nurseName": "Sarah Jenkins, RN",
            "scheduledAt": (now + timedelta(days=5)).isoformat(),
            "reason": "Spirometry & Asthma Action Plan Check",
            "department": "Pulmonology",
            "status": "Scheduled",
            "notes": "",
            "createdAt": now_iso,
            "updatedAt": now_iso,
        },
    ]

    for appt in appointments:
        db.collection("appointments").document(appt["id"]).set(appt)

    db.collection("audit_logs").document("audit_seed_001").set(
        {
            "actorUid": "demo_admin_elena",
            "actorEmail": "admin@medishield.demo",
            "actorRole": "admin",
            "action": "SYSTEM_DEMO_SEEDED",
            "resourceType": "system",
            "resourceId": "medishield",
            "status": "allowed",
            "details": {"seededUsers": len(DEMO_USERS), "seededPatients": len(patients)},
            "timestamp": now_iso,
        }
    )

    print("Seeded MediShield fictional accounts and clinical records successfully.")
    print("Demo password for all seeded accounts:", DEMO_PASSWORD)


if __name__ == "__main__":
    seed()
