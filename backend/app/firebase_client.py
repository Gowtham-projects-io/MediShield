import json
import os
from pathlib import Path
from typing import Any

import firebase_admin
from firebase_admin import auth, credentials, firestore
from google.auth.credentials import AnonymousCredentials

from app.config import get_settings

_firebase_app = None


class _EmulatorCredential(credentials.Base):
    """Anonymous credential used exclusively when targeting Firebase Local Emulators."""

    def get_credential(self):
        return AnonymousCredentials()


def init_firebase() -> firebase_admin.App:
    """Initialize the Firebase Admin SDK once using emulator or service account credentials."""
    global _firebase_app
    if _firebase_app is not None:
        return _firebase_app

    try:
        _firebase_app = firebase_admin.get_app()
        return _firebase_app
    except ValueError:
        pass

    settings = get_settings()

    if settings.firebase_use_emulator:
        os.environ["FIREBASE_AUTH_EMULATOR_HOST"] = settings.firebase_auth_emulator_host
        os.environ["FIRESTORE_EMULATOR_HOST"] = settings.firestore_emulator_host
        _firebase_app = firebase_admin.initialize_app(
            _EmulatorCredential(),
            options={"projectId": settings.firebase_project_id},
        )
        return _firebase_app

    if settings.firebase_service_account_json:
        cred_info = json.loads(settings.firebase_service_account_json)
        cred = credentials.Certificate(cred_info)
        _firebase_app = firebase_admin.initialize_app(cred)
        return _firebase_app

    if settings.firebase_service_account_path:
        sa_path = Path(settings.firebase_service_account_path)
        if not sa_path.is_absolute():
            sa_path = Path(__file__).resolve().parent.parent / sa_path
        if sa_path.exists():
            cred = credentials.Certificate(str(sa_path))
            _firebase_app = firebase_admin.initialize_app(cred)
            return _firebase_app

    # Fallback to Application Default Credentials if running on GCP or configured locally
    cred = credentials.ApplicationDefault()
    _firebase_app = firebase_admin.initialize_app(
        cred,
        options={"projectId": settings.firebase_project_id},
    )
    return _firebase_app


def get_auth_client() -> Any:
    init_firebase()
    return auth


def get_firestore_client() -> Any:
    init_firebase()
    return firestore.client()
