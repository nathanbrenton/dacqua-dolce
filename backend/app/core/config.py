from functools import lru_cache
from typing import Literal

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

EnvironmentName = Literal["development", "test", "production"]


class Settings(BaseSettings):
    """D'Acqua Dolce application configuration."""

    app_name: str = "D'Acqua Dolce"
    environment: EnvironmentName = "development"
    api_prefix: str = "/api"
    database_url: str
    migration_database_url: str | None = None

    # Production-safe default. Local development explicitly overrides this.
    session_cookie_name: str = "dacqua_session"
    session_cookie_secure: bool = True
    session_cookie_samesite: Literal["lax", "strict", "none"] = "lax"
    session_max_age_seconds: int = 12 * 60 * 60
    max_active_sessions_per_user: int = 5

    csrf_cookie_name: str = "dacqua_csrf"
    csrf_request_header_name: str = "X-CSRF-Token"
    csrf_response_header_name: str = "X-CSRF-Token"
    csrf_token_max_age_seconds: int = 12 * 60 * 60
    csrf_protection_enabled: bool = True

    turnstile_enabled: bool = False
    turnstile_secret: str | None = None
    turnstile_expected_hostname: str | None = None

    request_user_agent_max_length: int = 512

    security_hsts_enabled: bool = True
    security_hsts_max_age_seconds: int = 365 * 24 * 60 * 60
    security_hsts_include_subdomains: bool = False

    auth_rate_limit_window_seconds: int = 15 * 60
    auth_rate_limit_ip_attempts: int = 25
    auth_rate_limit_account_attempts: int = 10
    registration_rate_limit_ip_attempts: int = 10

    mfa_encryption_key: str | None = None
    mfa_issuer: str = "D'Acqua Dolce"
    mfa_totp_period_seconds: int = 30
    mfa_totp_digits: int = 6
    mfa_totp_valid_window: int = 1
    mfa_recovery_code_count: int = 10
    mfa_rate_limit_ip_attempts: int = 20
    mfa_rate_limit_account_attempts: int = 10

    # DEVELOPMENT ONLY. Comma-separated account emails (or "*" for every
    # account) that sign in without the MFA step. Honoured only when
    # environment == "development"; ignored in test; the app refuses to
    # start if it is set in production. See docs/DEV_MFA_BYPASS.md.
    dev_mfa_bypass_emails: str = ""

    @property
    def alembic_database_url(self) -> str:
        """Use the deploy-only database identity when one is supplied."""
        return self.migration_database_url or self.database_url

    @field_validator("environment", mode="before")
    @classmethod
    def normalize_environment(cls, value: object) -> object:
        if not isinstance(value, str):
            return value

        normalized = value.strip().lower()
        aliases = {
            "dev": "development",
            "testing": "test",
            "prod": "production",
        }
        return aliases.get(normalized, normalized)

    @model_validator(mode="after")
    def refuse_mfa_bypass_outside_development(self) -> "Settings":
        if self.is_production and self.dev_mfa_bypass_emails.strip():
            raise ValueError(
                "DACQUA_DEV_MFA_BYPASS_EMAILS is a development-only setting "
                "and must not be set in production. Remove it from the "
                "production environment file."
            )
        return self

    @property
    def dev_mfa_bypass_entries(self) -> frozenset[str]:
        """Bypass list in effect; always empty outside development."""
        if not self.is_development:
            return frozenset()
        return frozenset(
            entry.strip().lower()
            for entry in self.dev_mfa_bypass_emails.split(",")
            if entry.strip()
        )

    @property
    def is_development(self) -> bool:
        return self.environment == "development"

    @property
    def is_test(self) -> bool:
        return self.environment == "test"

    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_prefix="DACQUA_",
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()
