# MediShield — Healthcare Role-Based Access Control (RBAC) System

A full-stack Healthcare Role-Based Access Control (RBAC) platform built with **React**, **Tailwind CSS**, **Lucide React**, **Firebase Authentication**, **Cloud Firestore**, **Firestore Security Rules**, and **Python FastAPI** with the **Firebase Admin SDK**.

---

## 1. Project Folder Structure

```text
desaster/
├── firebase.json                     # Firebase Emulator & Firestore config
├── firestore.rules                   # Strict RBAC Firestore Security Rules
├── firestore.indexes.json            # Composite Firestore query indexes
├── README.md
├── backend/
│   ├── .env.example                  # Backend environment template
│   ├── requirements.txt              # Python dependencies
│   ├── seed_data.py                  # Seeds fictional accounts & clinical records
│   ├── app/
│   │   ├── main.py                   # FastAPI application & CORS setup
│   │   ├── config.py                 # Settings loader (Emulator / Service Account)
│   │   ├── firebase_client.py        # Firebase Admin SDK initializer
│   │   ├── models.py                 # Pydantic schemas & permission catalog
│   │   ├── security.py               # ID token verification & RBAC dependencies
│   │   ├── audit.py                  # Immutable audit_logs writer
│   │   └── routers/
│   │       ├── auth.py               # Self-registration (patient-only) & /me
│   │       ├── admin.py              # User/role/permission CRUD, stats, audit logs
│   │       ├── patients.py           # Role-scoped records, vitals, status, diagnosis
│   │       ├── prescriptions.py      # Role-scoped prescriptions CRUD
│   │       └── appointments.py       # Role-scoped appointments CRUD
│   └── tests/
│       └── test_rbac_api.py          # Automated FastAPI RBAC & security tests
└── frontend/
    ├── .env.example                  # Public Firebase Web SDK env template
    ├── package.json
    ├── tailwind.config.js
    ├── vite.config.js
    └── src/
        ├── App.jsx                   # Server-verified role routing
        ├── config/firebase.js        # Firebase Web SDK + optional emulator connect
        ├── context/AuthContext.jsx   # Auth state, token refresh & demo role switcher
        ├── services/
        │   ├── api.js                # Authenticated FastAPI client (Bearer ID token)
        │   └── firestoreService.js   # Scoped Firestore listeners
        ├── components/
        │   ├── Layout.jsx            # Sidebar, header & RBAC route boundary tester
        │   ├── RoleSwitcherBanner.jsx# Live Firebase role-switching & API probe
        │   ├── AccessDenied.jsx      # HTTP 403 unauthorized view
        │   ├── StatusBadge.jsx
        │   └── Modal.jsx
        └── pages/
            ├── LoginPage.jsx
            ├── RegisterPage.jsx
            ├── AdminDashboard.jsx
            ├── DoctorDashboard.jsx
            ├── NurseDashboard.jsx
            └── PatientDashboard.jsx
```

---

## 2. Firestore Database Structure

| Collection | Purpose | Key Fields |
|---|---|---|
| `users` | Verified user profiles & RBAC metadata (never passwords) | `uid`, `email`, `displayName`, `role`, `permissions[]`, `isActive`, `department`, `specialization` |
| `patients` | Patient demographics, assignments, vitals & diagnoses | `id`, `userId`, `fullName`, `assignedDoctorId`, `assignedNurseId`, `status`, `latestVitals`, `vitalsHistory[]`, `diagnoses[]`, `medicalHistory[]`, `medicalInstructions` |
| `prescriptions` | Medications linked to patient & prescribing doctor | `id`, `patientId`, `patientUserId`, `doctorId`, `medicationName`, `dosage`, `frequency`, `duration`, `instructions`, `status` |
| `appointments` | Clinical consultations scoped by care team & patient | `id`, `patientId`, `patientUserId`, `doctorId`, `nurseId`, `scheduledAt`, `reason`, `department`, `status` |
| `audit_logs` | Immutable security & access trail written by Admin SDK | `actorUid`, `actorEmail`, `actorRole`, `action`, `resourceType`, `resourceId`, `status` (`allowed` / `denied`), `details`, `timestamp` |

---

## 3. Security Architecture

1. **Zero Self-Role Assignment**:
   - Self-registration (`POST /api/auth/register`) validates the Firebase ID token, rejects any `role` / `permissions` / `isActive` keys with HTTP `403`, and sets `role: "patient"` via Firebase Admin SDK `set_custom_user_claims`.
   - `firestore.rules` explicitly denies client-side `create` on `users/{userId}` and restricts self-updates to non-privileged fields (`displayName`, `phone`, `updatedAt`).
2. **Dual Enforcement (Claims + Authoritative Firestore User Record)**:
   - Every FastAPI request verifies the Firebase ID token via `auth.verify_id_token`, confirms `users/{uid}.isActive == true`, and confirms the token's custom `role` claim matches `users/{uid}.role`.
   - Deactivated accounts are immediately rejected with `403` and disabled in Firebase Auth.
3. **Record-Level Isolation**:
   - **Doctors** can only access/diagnose/prescribe for patients where `assignedDoctorId == uid`.
   - **Nurses** can only access/record vitals/update status for patients where `assignedNurseId == uid`, and cannot create diagnoses or prescriptions.
   - **Patients** can only read records where `userId == uid` / `patientUserId == uid`.
4. **Immutable Audit Logging**:
   - Client writes to `audit_logs` are blocked (`allow write: if false`).
   - All sensitive reads, clinical writes, admin mutations, and denied `403` attempts are recorded via FastAPI Admin SDK.

---

## 4. Fictional Demo Accounts

All seeded demo accounts use the password `DemoUser#2026` (created in Firebase Auth by `backend/seed_data.py`, never stored in Firestore):

| Role | Name | Email | Scope |
|---|---|---|---|
| **Admin** | Elena Vance | `admin@medishield.demo` | Full user/role/permission management, patient care team assignment, audit logs |
| **Doctor** | Dr. Marcus Chen | `doctor@medishield.demo` | Assigned patient **Liam Patel** (isolated from Dr. Priya Nair's patient Maya Lin) |
| **Nurse** | Sarah Jenkins, RN | `nurse@medishield.demo` | Assigned ward patients (vitals, status, permitted medical instructions) |
| **Patient** | Liam Patel | `patient@medishield.demo` | Read-only access strictly to his own medical record, prescriptions & appointments |

---

## 5. Installation & Execution Instructions

### Option A: Local Development with Firebase Emulator Suite (Recommended)

#### Prerequisites
- **Python 3.11+**
- **Node.js 18+** & npm
- **Firebase CLI** (`npm install -g firebase-tools`) & **Java JDK 11+** (required by Firebase Local Emulator Suite)

#### Step 1: Start Firebase Emulators (Auth + Firestore)
From the project root (`desaster/`):
```bash
firebase emulators:start --only auth,firestore
```

#### Step 2: Configure & Start FastAPI Backend
```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate

pip install -r requirements.txt
copy .env.example .env
# Ensure FIREBASE_USE_EMULATOR=true in backend/.env

# Seed fictional demo accounts & clinical data
python seed_data.py

# Run FastAPI server
uvicorn app.main:app --reload --port 8000
```

#### Step 3: Configure & Start React Frontend
```bash
cd frontend
npm install
copy .env.example .env
# Ensure VITE_FIREBASE_USE_EMULATOR=true in frontend/.env
npm run dev
```
Open `http://localhost:5173` in your browser.

---

### Option B: Live Firebase Cloud Project

1. Create a Firebase project in the Firebase Console and enable **Email/Password** under **Authentication → Sign-in method** and **Cloud Firestore**.
2. Deploy security rules & indexes:
   ```bash
   firebase deploy --only firestore:rules,firestore:indexes
   ```
3. Download a Service Account JSON key from **Project Settings → Service Accounts** and save it as `backend/serviceAccountKey.json` (never commit this file).
4. Set `backend/.env`:
   ```env
   FIREBASE_USE_EMULATOR=false
   FIREBASE_PROJECT_ID=your-firebase-project-id
   FIREBASE_SERVICE_ACCOUNT_PATH=./serviceAccountKey.json
   ```
5. Set `frontend/.env` with your Firebase Web App config keys (`VITE_FIREBASE_USE_EMULATOR=false` and your `VITE_FIREBASE_*` keys).
6. Run `python seed_data.py` inside `backend/`, then start `uvicorn` and `npm run dev`.

---

## 6. Running Backend Security Tests

```bash
cd backend
pytest -v
```

---

## 7. Deploying Frontend via GitHub Pages (Settings → Pages → GitHub Actions)

This repository includes [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml), which runs backend `pytest` checks, builds the React frontend (`frontend/dist`) with `VITE_BASE_PATH=/MediShield/`, and deploys it to **GitHub Pages**.

1. In GitHub, open your repository **Settings → Pages**.
2. Under **Build and deployment → Source**, select **GitHub Actions**.
3. *(For live full-stack auth/API calls from the deployed Pages site)* Deploy the Python FastAPI backend (e.g., Google Cloud Run, Render, or Railway) with `CORS_ORIGINS=https://gowtham-projects-io.github.io`, then add `VITE_API_BASE_URL` under **Settings → Secrets and variables → Actions → Variables** and re-run the workflow.

