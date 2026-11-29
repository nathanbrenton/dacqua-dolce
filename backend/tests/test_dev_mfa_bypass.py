"""Development-only MFA bypass (DACQUA_DEV_MFA_BYPASS_EMAILS).

The bypass must work in development, do nothing in test, and stop the
app from starting in production. See docs/DEV_MFA_BYPASS.md.
"""

from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import select

from app.api.dependencies import auth as auth_dependencies
from app.core.config import Settings, get_settings
from app.db.session import SessionLocal
from app.main import app
from app.models.audit import AuditEvent
from app.models.identity import RoleName, User, UserRole
from app.services.authentication import attach_password
from app.services.mfa import (
    mfa_bypassed_in_development,
    session_needs_mfa,
)
from app.services.passwords import hash_password


def make_settings(**overrides: object) -> Settings:
    values: dict[str, object] = {
        "database_url": "sqlite+pysqlite:///:memory:",
        **overrides,
    }
    return Settings(**values)


def privileged_user(email: str) -> User:
    user = User(email=email)
    user.roles.append(UserRole(role=RoleName.developer))
    return user


def test_production_refuses_to_start_with_bypass_set() -> None:
    with pytest.raises(ValidationError, match="development-only"):
        make_settings(
            environment="production",
            dev_mfa_bypass_emails="*",
        )


def test_production_without_bypass_is_fine() -> None:
    settings = make_settings(environment="production")
    assert settings.dev_mfa_bypass_entries == frozenset()


def test_bypass_is_ignored_in_test_environment() -> None:
    settings = make_settings(
        environment="test",
        dev_mfa_bypass_emails="*",
    )
    user = privileged_user("dev@example.test")

    assert settings.dev_mfa_bypass_entries == frozenset()
    assert not mfa_bypassed_in_development(user, settings)
    assert session_needs_mfa(user, None, settings)


def test_bypass_matches_listed_emails_case_insensitively() -> None:
    settings = make_settings(
        environment="development",
        dev_mfa_bypass_emails=" Dev@Example.test , other@example.test ",
    )

    assert settings.dev_mfa_bypass_entries == frozenset(
        {"dev@example.test", "other@example.test"}
    )
    assert mfa_bypassed_in_development(
        privileged_user("dev@example.test"), settings
    )
    assert not mfa_bypassed_in_development(
        privileged_user("someone-else@example.test"), settings
    )


def test_star_bypasses_every_account() -> None:
    settings = make_settings(
        environment="development",
        dev_mfa_bypass_emails="*",
    )
    user = privileged_user("anyone@example.test")

    assert mfa_bypassed_in_development(user, settings)
    assert not session_needs_mfa(user, None, settings)


def test_empty_bypass_keeps_mfa_required() -> None:
    settings = make_settings(environment="development")
    user = privileged_user("dev@example.test")

    assert not mfa_bypassed_in_development(user, settings)
    assert session_needs_mfa(user, None, settings)


def csrf(client: TestClient) -> str:
    response = client.get("/api/auth/csrf")
    assert response.status_code == 200
    return response.json()["csrf_token"]


def create_privileged_account(email: str, password: str) -> None:
    with SessionLocal() as db:
        user = User(email=email)
        attach_password(user, hash_password(password))
        user.roles.append(UserRole(role=RoleName.administrator))
        db.add(user)
        db.commit()


def login(client: TestClient, email: str, password: str) -> dict:
    response = client.post(
        "/api/auth/login",
        json={"email": email, "password": password},
        headers={"X-CSRF-Token": csrf(client)},
    )
    assert response.status_code == 200
    return response.json()


@pytest.fixture
def development_bypass(monkeypatch: pytest.MonkeyPatch):
    """Run the app as development with a bypass list, then restore."""

    def apply(emails: str) -> None:
        settings = get_settings().model_copy(
            update={
                "environment": "development",
                "dev_mfa_bypass_emails": emails,
            }
        )
        app.dependency_overrides[get_settings] = lambda: settings
        monkeypatch.setattr(auth_dependencies, "settings", settings)

    yield apply
    app.dependency_overrides.pop(get_settings, None)


def test_listed_account_signs_in_without_mfa(development_bypass) -> None:
    email = f"bypass-{uuid4()}@example.test"
    password = "correct-horse-battery-staple"
    create_privileged_account(email, password)
    development_bypass(email)

    client = TestClient(app)
    payload = login(client, email, password)

    assert payload["authenticated"] is True
    assert payload["mfa_bypassed_in_development"] is True
    assert payload["mfa_enrollment_required"] is False
    assert "administrator" in payload["roles"]

    # Routes behind the signed-in check accept the session.
    assert client.get("/api/auth/sessions").status_code == 200

    with SessionLocal() as db:
        user_id = db.scalars(
            select(User.id).where(User.email == email)
        ).one()
        actions = db.scalars(
            select(AuditEvent.action).where(
                AuditEvent.entity_id == str(user_id)
            )
        ).all()

    assert "authentication.mfa_bypassed_development" in actions


def test_unlisted_account_still_needs_mfa(development_bypass) -> None:
    email = f"no-bypass-{uuid4()}@example.test"
    password = "correct-horse-battery-staple"
    create_privileged_account(email, password)
    development_bypass("someone-else@example.test")

    client = TestClient(app)
    payload = login(client, email, password)

    assert payload["authenticated"] is False
    assert payload["mfa_enrollment_required"] is True
    assert payload["mfa_bypassed_in_development"] is False

    denied = client.get("/api/auth/sessions")
    assert denied.status_code == 401
    assert denied.json()["detail"] == "MFA verification required."
