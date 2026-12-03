from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, ConfigDict, EmailStr, Field

RoleType = Literal["admin", "doctor", "nurse", "patient"]
PatientStatusType = Literal["Stable", "Observation", "Critical", "Recovering", "Discharged"]
PrescriptionStatusType = Literal["Active", "Completed", "Discontinued"]
AppointmentStatusType = Literal["Scheduled", "Completed", "Cancelled"]

ALL_ROLES: List[str] = ["admin", "doctor", "nurse", "patient"]

ALL_PERMISSIONS: List[str] = [
    "users:read",
    "users:write",
    "users:assign_role",
    "permissions:manage",
    "patients:read_all",
    "patients:read_assigned",
    "patients:assign",
    "records:read",
    "records:read_own",
    "diagnosis:write",
    "vitals:write",
    "instructions:read",
    "status:update",
    "prescriptions:read",
    "prescriptions:read_own",
    "prescriptions:write",
    "appointments:read",
    "appointments:read_own",
    "appointments:write",
    "profile:read_own",
    "audit:read",
]

ROLE_DEFAULT_PERMISSIONS: Dict[str, List[str]] = {
    "admin": [
        "users:read",
        "users:write",
        "users:assign_role",
        "permissions:manage",
        "patients:read_all",
        "patients:assign",
        "prescriptions:read",
        "appointments:read",
        "appointments:write",
        "audit:read",
    ],
    "doctor": [
        "patients:read_assigned",
        "records:read",
        "diagnosis:write",
        "vitals:write",
        "instructions:read",
        "status:update",
        "prescriptions:read",
        "prescriptions:write",
        "appointments:read",
        "appointments:write",
    ],
    "nurse": [
        "patients:read_assigned",
        "vitals:write",
        "instructions:read",
        "status:update",
        "prescriptions:read",
        "appointments:read",
    ],
    "patient": [
        "records:read_own",
        "prescriptions:read_own",
        "appointments:read_own",
        "profile:read_own",
    ],
}


class AuthenticatedUser(BaseModel):
    uid: str
    email: str
    displayName: str
    role: RoleType
    permissions: List[str] = Field(default_factory=list)
    isActive: bool = True
    department: Optional[str] = None
    specialization: Optional[str] = None


class RegisterPatientRequest(BaseModel):
    """Self-registration payload. Rejects any attempt to inject `role` or `permissions`."""

    model_config = ConfigDict(extra="forbid")

    displayName: str = Field(..., min_length=2, max_length=100)
    phone: str = Field(default="", max_length=30)
    dateOfBirth: str = Field(default="1995-01-01", max_length=20)
    bloodGroup: str = Field(default="O+", max_length=10)
    allergies: List[str] = Field(default_factory=list)
    emergencyContact: str = Field(default="", max_length=120)


class CreateUserRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)
    displayName: str = Field(..., min_length=2, max_length=100)
    role: RoleType
    department: str = Field(default="General Medicine", max_length=100)
    specialization: str = Field(default="", max_length=100)
    phone: str = Field(default="", max_length=30)


class UpdateUserRequest(BaseModel):
    displayName: Optional[str] = Field(default=None, min_length=2, max_length=100)
    department: Optional[str] = Field(default=None, max_length=100)
    specialization: Optional[str] = Field(default=None, max_length=100)
    phone: Optional[str] = Field(default=None, max_length=30)
    isActive: Optional[bool] = None


class AssignRoleRequest(BaseModel):
    role: RoleType


class UpdatePermissionsRequest(BaseModel):
    permissions: List[str]


class AssignCareTeamRequest(BaseModel):
    assignedDoctorId: Optional[str] = None
    assignedNurseId: Optional[str] = None


class RecordVitalsRequest(BaseModel):
    temperature: float = Field(..., ge=30.0, le=45.0, description="Celsius")
    pulse: int = Field(..., ge=20, le=250, description="BPM")
    bloodPressure: str = Field(..., min_length=3, max_length=20, description="e.g. 120/80 mmHg")
    respiratoryRate: Optional[int] = Field(default=16, ge=5, le=60)
    oxygenSaturation: Optional[int] = Field(default=98, ge=50, le=100)
    notes: str = Field(default="", max_length=500)
    status: Optional[PatientStatusType] = None


class UpdatePatientStatusRequest(BaseModel):
    status: PatientStatusType
    note: str = Field(default="", max_length=300)


class AddDiagnosisRequest(BaseModel):
    condition: str = Field(..., min_length=2, max_length=150)
    icdCode: str = Field(default="", max_length=20)
    severity: Literal["Mild", "Moderate", "Severe", "Critical"] = "Moderate"
    notes: str = Field(..., min_length=2, max_length=1000)
    medicalInstructions: str = Field(default="", max_length=1000)


class CreatePrescriptionRequest(BaseModel):
    patientId: str
    medicationName: str = Field(..., min_length=2, max_length=150)
    dosage: str = Field(..., min_length=1, max_length=100)
    frequency: str = Field(..., min_length=2, max_length=100)
    duration: str = Field(..., min_length=1, max_length=100)
    instructions: str = Field(default="", max_length=500)


class UpdatePrescriptionRequest(BaseModel):
    dosage: Optional[str] = Field(default=None, max_length=100)
    frequency: Optional[str] = Field(default=None, max_length=100)
    duration: Optional[str] = Field(default=None, max_length=100)
    instructions: Optional[str] = Field(default=None, max_length=500)
    status: Optional[PrescriptionStatusType] = None


class CreateAppointmentRequest(BaseModel):
    patientId: str
    doctorId: str
    nurseId: Optional[str] = None
    scheduledAt: str
    reason: str = Field(..., min_length=2, max_length=300)
    department: str = Field(default="General Medicine", max_length=100)


class UpdateAppointmentRequest(BaseModel):
    status: Optional[AppointmentStatusType] = None
    scheduledAt: Optional[str] = None
    notes: Optional[str] = Field(default=None, max_length=500)
