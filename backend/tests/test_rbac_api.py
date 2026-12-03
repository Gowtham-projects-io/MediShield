from copy import deepcopy
from typing import Any, Dict, List
import pytest
from fastapi.testclient import TestClient

from app.firebase_client import get_auth_client, get_firestore_client
from app.main import create_app
from app.models import ROLE_DEFAULT_PERMISSIONS


class FakeSnapshot:
    def __init__(self, doc_id: str, data: Dict[str, Any] | None):
        self.id = doc_id
        self._data = deepcopy(data) if data is not None else None
        self.exists = data is not None

    def to_dict(self) -> Dict[str, Any] | None:
        return deepcopy(self._data) if self._data is not None else None


class FakeDocumentRef:
    def __init__(self, store: Dict[str, Dict[str, Any]], doc_id: str):
        self._store = store
        self.id = doc_id

    def get(self) -> FakeSnapshot:
        return FakeSnapshot(self.id, self._store.get(self.id))

    def set(self, data: Dict[str, Any]) -> None:
        self._store[self.id] = deepcopy(data)

    def update(self, updates: Dict[str, Any]) -> None:
        if self.id not in self._store:
            raise KeyError(self.id)
        self._store[self.id].update(deepcopy(updates))


class FakeQuery:
    def __init__(self, store: Dict[str, Dict[str, Any]], filters: List[tuple] | None = None, limit_n: int | None = None):
        self._store = store
        self._filters = filters or []
        self._limit = limit_n

    def where(self, field: str, op: str, value: Any) -> "FakeQuery":
        return FakeQuery(self._store, self._filters + [(field, op, value)], self._limit)

    def limit(self, n: int) -> "FakeQuery":
        return FakeQuery(self._store, self._filters, n)

    def stream(self):
        results = []
        for doc_id, doc in self._store.items():
            matched = True
            for field, op, val in self._filters:
                if op == "==" and doc.get(field) != val:
                    matched = False
                    break
            if matched:
                results.append(FakeSnapshot(doc_id, doc))
        if self._limit is not None:
            results = results[: self._limit]
        return results


class FakeCollection(FakeQuery):
    def __init__(self, store: Dict[str, Dict[str, Any]]):
        super().__init__(store)

    def document(self, doc_id: str) -> FakeDocumentRef:
        return FakeDocumentRef(self._store, doc_id)

    def add(self, data: Dict[str, Any]) -> FakeDocumentRef:
        doc_id = f"auto_{len(self._store) + 1}"
        self._store[doc_id] = deepcopy(data)
        return FakeDocumentRef(self._store, doc_id)


class FakeFirestore:
    def __init__(self):
        self.collections: Dict[str, Dict[str, Dict[str, Any]]] = {
            "users": {},
            "patients": {},
            "prescriptions": {},
            "appointments": {},
            "audit_logs": {},
        }

    def collection(self, name: str) -> FakeCollection:
        if name not in self.collections:
            self.collections[name] = {}
        return FakeCollection(self.collections[name])


class FakeAuthRecord:
    def __init__(self, uid: str, email: str, display_name: str, disabled: bool = False):
        self.uid = uid
        self.email = email
        self.display_name = display_name
        self.disabled = disabled


class FakeFirebaseAuth:
    def __init__(self):
        self.tokens: Dict[str, Dict[str, Any]] = {}
        self.users: Dict[str, FakeAuthRecord] = {}
        self.claims: Dict[str, Dict[str, Any]] = {}

    def verify_id_token(self, token: str) -> Dict[str, Any]:
        if token not in self.tokens:
            raise ValueError("Invalid token")
        return deepcopy(self.tokens[token])

    def set_custom_user_claims(self, uid: str, claims: Dict[str, Any]) -> None:
        self.claims[uid] = deepcopy(claims)
        for tok, payload in self.tokens.items():
            if payload.get("uid") == uid:
                payload.update(claims)

    def create_user(self, *, email: str, password: str, display_name: str, disabled: bool = False, uid: str | None = None):
        new_uid = uid or f"uid_{len(self.users) + 1}"
        rec = FakeAuthRecord(new_uid, email, display_name, disabled)
        self.users[new_uid] = rec
        return rec

    def update_user(self, uid: str, **kwargs):
        rec = self.users[uid]
        if "disabled" in kwargs:
            rec.disabled = kwargs["disabled"]
        if "display_name" in kwargs:
            rec.display_name = kwargs["display_name"]
        return rec


@pytest.fixture
def rbac_env():
    db = FakeFirestore()
    fb_auth = FakeFirebaseAuth()

    seed_users = [
        ("uid_admin", "admin@medishield.demo", "Elena Vance", "admin"),
        ("uid_doc1", "doctor@medishield.demo", "Dr. Marcus Chen", "doctor"),
        ("uid_doc2", "doctor2@medishield.demo", "Dr. Priya Nair", "doctor"),
        ("uid_nurse1", "nurse@medishield.demo", "Sarah Jenkins, RN", "nurse"),
        ("uid_pat1", "patient@medishield.demo", "Liam Patel", "patient"),
        ("uid_pat2", "patient2@medishield.demo", "Maya Lin", "patient"),
    ]
    for uid, email, name, role in seed_users:
        fb_auth.create_user(uid=uid, email=email, password="DemoUser#2026", display_name=name)
        fb_auth.tokens[f"tok_{uid}"] = {"uid": uid, "email": email, "role": role}
        fb_auth.claims[uid] = {"role": role}
        db.collections["users"][uid] = {
            "uid": uid,
            "email": email,
            "displayName": name,
            "role": role,
            "permissions": list(ROLE_DEFAULT_PERMISSIONS[role]),
            "isActive": True,
            "department": "Clinical",
            "specialization": "",
            "phone": "",
            "createdAt": "2026-12-01T00:00:00Z",
            "updatedAt": "2026-12-01T00:00:00Z",
        }

    # Unregistered token for self-registration test
    fb_auth.create_user(uid="uid_new_reg", email="newpat@example.com", password="Password123", display_name="New Patient")
    fb_auth.tokens["tok_new_reg"] = {"uid": "uid_new_reg", "email": "newpat@example.com"}

    db.collections["patients"]["pat_1"] = {
        "id": "pat_1",
        "userId": "uid_pat1",
        "fullName": "Liam Patel",
        "assignedDoctorId": "uid_doc1",
        "assignedDoctorName": "Dr. Marcus Chen",
        "assignedNurseId": "uid_nurse1",
        "assignedNurseName": "Sarah Jenkins, RN",
        "status": "Stable",
        "latestVitals": {"temperature": 36.8, "pulse": 72, "bloodPressure": "120/80 mmHg"},
        "vitalsHistory": [],
        "diagnoses": [],
        "medicalHistory": [],
        "medicalInstructions": "Monitor daily.",
        "allergies": [],
        "bloodGroup": "A+",
        "dateOfBirth": "1989-04-12",
        "roomNumber": "304-A",
        "updatedAt": "2026-12-01T00:00:00Z",
    }
    db.collections["patients"]["pat_2"] = {
        "id": "pat_2",
        "userId": "uid_pat2",
        "fullName": "Maya Lin",
        "assignedDoctorId": "uid_doc2",
        "assignedDoctorName": "Dr. Priya Nair",
        "assignedNurseId": "uid_nurse1",
        "assignedNurseName": "Sarah Jenkins, RN",
        "status": "Stable",
        "latestVitals": {"temperature": 36.7, "pulse": 70, "bloodPressure": "118/76 mmHg"},
        "vitalsHistory": [],
        "diagnoses": [],
        "medicalHistory": [],
        "medicalInstructions": "Routine monitoring.",
        "allergies": [],
        "bloodGroup": "O-",
        "dateOfBirth": "1993-09-23",
        "roomNumber": "212-B",
        "updatedAt": "2026-12-01T00:00:00Z",
    }
    db.collections["prescriptions"]["rx_1"] = {
        "id": "rx_1",
        "patientId": "pat_1",
        "patientUserId": "uid_pat1",
        "patientName": "Liam Patel",
        "doctorId": "uid_doc1",
        "doctorName": "Dr. Marcus Chen",
        "medicationName": "Lisinopril",
        "dosage": "10mg",
        "frequency": "Daily",
        "duration": "30 days",
        "instructions": "Morning",
        "status": "Active",
        "createdAt": "2026-12-01T00:00:00Z",
    }
    db.collections["appointments"]["appt_1"] = {
        "id": "appt_1",
        "patientId": "pat_1",
        "patientUserId": "uid_pat1",
        "patientName": "Liam Patel",
        "doctorId": "uid_doc1",
        "doctorName": "Dr. Marcus Chen",
        "nurseId": "uid_nurse1",
        "scheduledAt": "2026-12-10T09:00:00Z",
        "reason": "Follow-up",
        "department": "Cardiology",
        "status": "Scheduled",
    }

    app = create_app(init_firebase_on_startup=False)
    app.dependency_overrides[get_firestore_client] = lambda: db
    app.dependency_overrides[get_auth_client] = lambda: fb_auth
    return TestClient(app), db, fb_auth


def auth_header(token: str) -> Dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_unauthenticated_access_rejected(rbac_env):
    client, _, _ = rbac_env
    res = client.get("/api/patients")
    assert res.status_code == 401


def test_self_registration_forces_patient_and_blocks_role_injection(rbac_env):
    client, db, fb_auth = rbac_env

    # Attempt self-elevation to admin
    bad = client.post(
        "/api/auth/register",
        headers=auth_header("tok_new_reg"),
        json={"displayName": "Mallory", "role": "admin"},
    )
    assert bad.status_code == 403

    # Legitimate registration forces 'patient'
    ok = client.post(
        "/api/auth/register",
        headers=auth_header("tok_new_reg"),
        json={"displayName": "Jordan Rivera", "bloodGroup": "B+"},
    )
    assert ok.status_code == 201
    assert ok.json()["user"]["role"] == "patient"
    assert fb_auth.claims["uid_new_reg"] == {"role": "patient"}
    assert db.collections["users"]["uid_new_reg"]["role"] == "patient"


def test_admin_user_role_permission_and_deactivation_lifecycle(rbac_env):
    client, db, fb_auth = rbac_env

    # Admin reads stats
    stats = client.get("/api/admin/stats", headers=auth_header("tok_uid_admin"))
    assert stats.status_code == 200
    assert stats.json()["doctors"] == 2
    assert stats.json()["nurses"] == 1
    assert stats.json()["patients"] == 2

    # Admin creates a nurse
    created = client.post(
        "/api/admin/users",
        headers=auth_header("tok_uid_admin"),
        json={
            "email": "nurse2@medishield.demo",
            "password": "StrongPassword1",
            "displayName": "Alex Kim, RN",
            "role": "nurse",
            "department": "ER",
        },
    )
    assert created.status_code == 201
    new_uid = created.json()["user"]["uid"]
    assert fb_auth.claims[new_uid] == {"role": "nurse"}

    # Admin assigns new role
    role_res = client.patch(
        f"/api/admin/users/{new_uid}/role",
        headers=auth_header("tok_uid_admin"),
        json={"role": "doctor"},
    )
    assert role_res.status_code == 200
    assert role_res.json()["user"]["role"] == "doctor"

    # Admin deactivates patient1; patient1 is immediately blocked
    deact = client.post("/api/admin/users/uid_pat1/deactivate", headers=auth_header("tok_uid_admin"))
    assert deact.status_code == 200
    blocked = client.get("/api/patients", headers=auth_header("tok_uid_pat1"))
    assert blocked.status_code == 403
    assert db.collections["users"]["uid_pat1"]["isActive"] is False


def test_doctor_scope_and_clinical_writes(rbac_env):
    client, db, _ = rbac_env

    # Doctor 1 sees only pat_1
    pat_list = client.get("/api/patients", headers=auth_header("tok_uid_doc1"))
    assert pat_list.status_code == 200
    assert [p["id"] for p in pat_list.json()["patients"]] == ["pat_1"]

    # Doctor 1 cannot access pat_2 (assigned to Doctor 2)
    denied = client.get("/api/patients/pat_2", headers=auth_header("tok_uid_doc1"))
    assert denied.status_code == 403
    assert denied.json()["detail"] == "Access Denied: You do not have permission to access this resource."

    # Doctor 1 can add diagnosis and prescription for pat_1
    diag = client.post(
        "/api/patients/pat_1/diagnosis",
        headers=auth_header("tok_uid_doc1"),
        json={
            "condition": "Hypertension",
            "icdCode": "I10",
            "severity": "Moderate",
            "notes": "Continue medication.",
        },
    )
    assert diag.status_code == 200
    assert len(diag.json()["patient"]["diagnoses"]) == 1

    rx = client.post(
        "/api/prescriptions",
        headers=auth_header("tok_uid_doc1"),
        json={
            "patientId": "pat_1",
            "medicationName": "Amlodipine",
            "dosage": "5 mg",
            "frequency": "Once daily",
            "duration": "30 days",
            "instructions": "Take with water",
        },
    )
    assert rx.status_code == 201

    # Doctor 1 cannot access Admin endpoints
    admin_denied = client.get("/api/admin/audit-logs", headers=auth_header("tok_uid_doc1"))
    assert admin_denied.status_code == 403


def test_nurse_can_record_vitals_and_status_but_cannot_diagnose_or_prescribe(rbac_env):
    client, _, _ = rbac_env

    vitals = client.post(
        "/api/patients/pat_1/vitals",
        headers=auth_header("tok_uid_nurse1"),
        json={
            "temperature": 37.2,
            "pulse": 88,
            "bloodPressure": "132/84 mmHg",
            "status": "Observation",
            "notes": "Vitals checked on evening round.",
        },
    )
    assert vitals.status_code == 200
    assert vitals.json()["patient"]["latestVitals"]["pulse"] == 88
    assert vitals.json()["patient"]["status"] == "Observation"

    # Nurse cannot add diagnosis
    diag_denied = client.post(
        "/api/patients/pat_1/diagnosis",
        headers=auth_header("tok_uid_nurse1"),
        json={"condition": "Test", "severity": "Mild", "notes": "Unauthorized"},
    )
    assert diag_denied.status_code == 403
    assert diag_denied.json()["detail"] == "Access Denied: You do not have permission to access this resource."

    # Nurse cannot create prescription
    rx_denied = client.post(
        "/api/prescriptions",
        headers=auth_header("tok_uid_nurse1"),
        json={
            "patientId": "pat_1",
            "medicationName": "Ibuprofen",
            "dosage": "400mg",
            "frequency": "TID",
            "duration": "5 days",
        },
    )
    assert rx_denied.status_code == 403


def test_patient_strictly_isolated_to_own_records(rbac_env):
    client, db, _ = rbac_env

    own = client.get("/api/patients", headers=auth_header("tok_uid_pat1"))
    assert own.status_code == 200
    assert [p["id"] for p in own.json()["patients"]] == ["pat_1"]

    # Attempt to read pat_2 directly
    other = client.get("/api/patients/pat_2", headers=auth_header("tok_uid_pat1"))
    assert other.status_code == 403
    assert other.json()["detail"] == "Access Denied: You do not have permission to access this resource."

    # Attempt to record vitals on self
    vitals_denied = client.post(
        "/api/patients/pat_1/vitals",
        headers=auth_header("tok_uid_pat1"),
        json={"temperature": 36.8, "pulse": 72, "bloodPressure": "120/80 mmHg"},
    )
    assert vitals_denied.status_code == 403

    # Verify audit_logs captured denied attempts
    denied_logs = [l for l in db.collections["audit_logs"].values() if l["status"] == "denied"]
    assert len(denied_logs) >= 2
