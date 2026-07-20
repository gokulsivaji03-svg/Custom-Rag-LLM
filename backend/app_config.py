from __future__ import annotations

import os
import sys
import json
from pathlib import Path

from dotenv import load_dotenv
from platformdirs import user_data_dir


APP_NAME = "Reflection Coach"
BACKEND_HOST = "127.0.0.1"
BACKEND_PORT = 43121


def application_support_dir() -> Path:
    """Return the per-user application directory on the current platform."""
    return Path(user_data_dir(APP_NAME, appauthor=False))


def load_environment() -> None:
    """Load configuration without overriding explicitly supplied environment values."""
    candidates = [settings_env_path()]

    for candidate in candidates:
        if candidate.is_file():
            load_dotenv(candidate, override=False)


def settings_env_path() -> Path:
    """Return the private configuration file used by the current runtime."""
    if getattr(sys, "frozen", False):
        return application_support_dir() / ".env"
    return Path(__file__).resolve().parent / ".env"


def save_deepseek_api_key(api_key: str) -> Path:
    """Persist the DeepSeek key without exposing it through the API response."""
    value = api_key.strip()
    if not value or "\n" in value or "\r" in value:
        raise ValueError("Enter a valid DeepSeek API key.")

    path = settings_env_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    lines = path.read_text(encoding="utf-8").splitlines() if path.exists() else []
    key_line = f"DEEPSEEK_API_KEY={json.dumps(value)}"
    updated: list[str] = []
    replaced = False

    for line in lines:
        normalized = line.lstrip()
        if normalized.startswith("export "):
            normalized = normalized[7:].lstrip()
        if normalized.startswith("DEEPSEEK_API_KEY="):
            if not replaced:
                updated.append(key_line)
                replaced = True
            continue
        updated.append(line)

    if not replaced:
        if updated and updated[-1]:
            updated.append("")
        updated.append(key_line)

    temporary = path.with_name(f"{path.name}.tmp")
    temporary.write_text("\n".join(updated) + "\n", encoding="utf-8")
    temporary.chmod(0o600)
    os.replace(temporary, path)
    path.chmod(0o600)
    os.environ["DEEPSEEK_API_KEY"] = value
    return path


def entries_dir() -> Path:
    configured = os.getenv("DATA_DIR", "").strip()
    if not configured:
        return application_support_dir() / "entries"

    path = Path(configured).expanduser()
    if path.is_absolute():
        return path

    base = (
        application_support_dir()
        if getattr(sys, "frozen", False)
        else Path(__file__).resolve().parent
    )
    return (base / path).resolve()
