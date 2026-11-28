"""Application configuration. All values come from environment variables."""
import json
import logging
from functools import lru_cache
from typing import Optional

from pydantic import AliasChoices, Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

log = logging.getLogger("bolta.config")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_env: str = "development"
    database_url: str  # required - startup fails if missing
    gemini_api_key: Optional[str] = None
    gemini_model: str = "gemini-2.5-flash"
    # Deepgram STT/TTS. Accepts DEEPGRAM_API_KEY or the legacy name Deepgram_api.
    deepgram_api_key: Optional[str] = Field(default=None, validation_alias=AliasChoices("deepgram_api_key", "deepgram_api"))
    deepgram_stt_model: str = "nova-3"
    deepgram_stt_language: str = "multi"  # nova-3 multilingual: Hindi + English code-switching
    deepgram_tts_model: str = "aura-2-thalia-en"
    # Hindi read-aloud: Deepgram has no Hindi voice, so Hindi speech uses Gemini TTS (backend only).
    gemini_tts_model: str = "gemini-3.8-flash-tts"
    gemini_tts_voice: str = "Kore"
    max_audio_bytes: int = 10 * 1024 * 1024
    frontend_url: str = ""

    # Configurable (prototype) values - must be clinically validated before real use.
    incentive_amounts_json: str = "{}"
    followup_days_anc: int = 30
    followup_days_high_risk: int = 2
    max_clarification_rounds: int = 2

    @field_validator("database_url")
    @classmethod
    def _check_db(cls, v: str) -> str:
        v = v.strip()
        if v.startswith("postgres://"):
            v = "postgresql://" + v[len("postgres://"):]
        if not v.startswith("postgresql"):
            raise ValueError("DATABASE_URL must be a PostgreSQL URL (SQLite/in-memory are not supported)")
        if v.startswith("postgresql://"):
            v = "postgresql+psycopg2://" + v[len("postgresql://"):]
        return v

    @property
    def is_production(self) -> bool:
        return self.app_env.lower() == "production"

    @property
    def cors_origins(self) -> list[str]:
        origins = [o.strip().rstrip("/") for o in self.frontend_url.split(",") if o.strip()]
        if not self.is_production:
            origins += ["http://localhost:3000", "http://localhost:5173"]
        return sorted(set(origins))

    @property
    def incentive_amounts(self) -> dict:
        try:
            data = json.loads(self.incentive_amounts_json or "{}")
        except json.JSONDecodeError as exc:
            raise ValueError(f"INCENTIVE_AMOUNTS_JSON is not valid JSON: {exc}") from exc
        if not isinstance(data, dict):
            raise ValueError("INCENTIVE_AMOUNTS_JSON must be a JSON object")
        return data

    def validate_for_startup(self) -> None:
        """Fail fast on essential configuration problems."""
        _ = self.incentive_amounts  # raises if invalid
        if self.is_production:
            missing = [
                n for n, v in (("GEMINI_API_KEY", self.gemini_api_key), ("DEEPGRAM_API_KEY", self.deepgram_api_key),
                 ("FRONTEND_URL", self.frontend_url)) if not v
            ]
            if missing:
                raise RuntimeError(f"Missing required production environment variables: {', '.join(missing)}")
        if not self.deepgram_api_key:
            log.error("DEEPGRAM_API_KEY is not set: voice input/output will return a configuration error.")
        if not self.is_production and not self.gemini_api_key:
            log.error(
                "GEMINI_API_KEY is not set: visit extraction will return a configuration error until it is provided."
            )


@lru_cache
def get_settings() -> Settings:
    return Settings()
