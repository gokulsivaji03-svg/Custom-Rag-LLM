from __future__ import annotations

import asyncio
import os
import signal
import sys

from app_config import (
    BACKEND_HOST,
    BACKEND_PORT,
    entries_dir,
    load_environment,
    save_deepseek_api_key,
)
from deepseek_client import (
    DeepSeekAPIError,
    DeepSeekClient,
    DeepSeekConfigurationError,
    DeepSeekInvalidJSONError,
    DeepSeekSettings,
)
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from schemas import (
    ChatInput,
    DeepSeekKeyInput,
    SaveEntryRequest,
    model_dump_json_compat,
)
from storage import EntryNotFoundError, EntryStorage

load_environment()

app = FastAPI(title="Reflection Coach API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://tauri.localhost",
        "https://tauri.localhost",
        "tauri://localhost",
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type"],
)

storage = EntryStorage(entries_dir())


def get_deepseek_client() -> DeepSeekClient:
    settings = DeepSeekSettings.from_env()
    return DeepSeekClient(settings)


@app.get("/api/health")
async def health_check() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/settings")
async def get_settings() -> dict[str, bool]:
    return {"deepseek_api_key_configured": bool(os.getenv("DEEPSEEK_API_KEY", "").strip())}


@app.post("/api/settings/deepseek-key")
async def update_deepseek_key(request: DeepSeekKeyInput) -> dict[str, bool]:
    try:
        save_deepseek_api_key(request.api_key)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except OSError as exc:
        raise HTTPException(
            status_code=500,
            detail="Failed to save the API key locally.",
        ) from exc
    return {"saved": True, "deepseek_api_key_configured": True}


@app.post("/api/shutdown", include_in_schema=False)
async def shutdown_sidecar() -> dict[str, bool]:
    if not getattr(sys, "frozen", False):
        raise HTTPException(status_code=404, detail="Not available in development.")

    loop = asyncio.get_running_loop()
    loop.call_later(0.2, os.kill, os.getpid(), signal.SIGTERM)
    return {"stopping": True}


@app.post("/api/coach")
async def get_coaching(chat_input: ChatInput):
    try:
        client = get_deepseek_client()
        response = await client.get_coaching(chat_input)
        return response
    except DeepSeekConfigurationError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    except DeepSeekInvalidJSONError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except DeepSeekAPIError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@app.post("/api/save")
async def save_entry(request: SaveEntryRequest):
    try:
        saved = storage.create_saved_entry(request.message, request.response)
        return saved
    except OSError as exc:
        raise HTTPException(
            status_code=500,
            detail="Failed to save the entry locally.",
        ) from exc


@app.get("/api/entries")
async def list_entries():
    try:
        return storage.list_entries()
    except OSError as exc:
        raise HTTPException(
            status_code=500,
            detail="Failed to load saved entries.",
        ) from exc


@app.get("/api/entries/{entry_id}")
async def get_entry(entry_id: str):
    try:
        return storage.get_entry(entry_id)
    except EntryNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Entry not found.") from exc
    except OSError as exc:
        raise HTTPException(
            status_code=500,
            detail="Failed to load the saved entry.",
        ) from exc


@app.delete("/api/entries/{entry_id}")
async def delete_entry(entry_id: str):
    try:
        storage.delete_entry(entry_id)
        return {"deleted": True, "id": entry_id}
    except EntryNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Entry not found.") from exc
    except OSError as exc:
        raise HTTPException(
            status_code=500,
            detail="Failed to delete the entry.",
        ) from exc


@app.get("/api/export/{entry_id}/markdown")
async def export_markdown(entry_id: str):
    try:
        saved = storage.get_entry(entry_id)
        markdown = storage.export_markdown(saved)
    except EntryNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Entry not found.") from exc
    except OSError as exc:
        raise HTTPException(
            status_code=500,
            detail="Failed to export the entry.",
        ) from exc

    return Response(
        content=markdown,
        media_type="text/markdown",
        headers={
            "Content-Disposition": f'attachment; filename="{entry_id}.md"',
        },
    )


@app.get("/api/export/{entry_id}/json")
async def export_json(entry_id: str):
    try:
        saved = storage.get_entry(entry_id)
    except EntryNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Entry not found.") from exc
    except OSError as exc:
        raise HTTPException(
            status_code=500,
            detail="Failed to export the entry.",
        ) from exc

    return Response(
        content=model_dump_json_compat(saved, indent=2),
        media_type="application/json",
        headers={
            "Content-Disposition": f'attachment; filename="{entry_id}.json"',
        },
    )


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host=BACKEND_HOST, port=BACKEND_PORT, log_level="info")
