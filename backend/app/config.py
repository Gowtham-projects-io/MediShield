from functools import lru_cache
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "MediShield RBAC API"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    firebase_use_emulator: bool = False
    firebase_project_id: str = "medishield-rbac-demo"
    firebase_auth_emulator_host: str = "127.0.0.1:9099"
    firestore_emulator_host: str = "127.0.0.1:8080"
    firebase_service_account_path: str = ""
    firebase_service_account_json: str = ""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> List[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
