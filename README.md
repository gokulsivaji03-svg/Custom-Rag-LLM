# Reflection Coach

Reflection Coach is a local-first React application that sends a reflection to DeepSeek for structured coaching and stores saved entries as JSON on your computer. It runs either as a normal Vite web app or as a native macOS application built with Tauri 2.

## Architecture

```txt
Tauri 2 macOS shell
├── React + TypeScript + Vite UI
├── native save dialog for JSON/Markdown exports
└── PyInstaller FastAPI sidecar on 127.0.0.1:43121
```

The desktop app starts the bundled Python backend, waits for `/api/health`, and stops the process when its window closes. Python is required to build the sidecar, but users of the finished `.app` do not need Python installed.

## Prerequisites

- macOS 10.15 or later
- Apple Silicon (`arm64`) for the included build path
- Node.js and npm
- Python 3 with `venv` support (builds only)
- Xcode Command Line Tools: `xcode-select --install`
- Rust stable and Cargo: <https://v2.tauri.app/start/prerequisites/>

## Configuration

Never commit a real DeepSeek key.

You can add or replace the DeepSeek key from the app's **Settings** button. In
the packaged macOS app it is saved locally with user-only file permissions at:

```txt
~/Library/Application Support/Reflection Coach/.env
```

The key is never returned to the UI after it is saved. It becomes available to
coaching requests immediately, without restarting the app.

For web development, you can also copy the example file:

```bash
cp backend/.env.example backend/.env
```

For the packaged desktop app, create:

```txt
~/Library/Application Support/Reflection Coach/.env
```

Use the following content:

```env
DEEPSEEK_API_KEY=your_api_key_here
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-chat
```

`DATA_DIR` is optional. An explicit environment value takes priority and can be absolute or relative. In development, a relative path is resolved from `backend/`; in the packaged app, it is resolved from the Reflection Coach Application Support directory.

## Web development

Create the backend environment once:

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cd ..
```

Run both servers from the repository root:

```bash
npm run dev:all
```

- Frontend: `http://127.0.0.1:5173`
- FastAPI development backend: `http://127.0.0.1:8000`

They can also be run separately:

```bash
npm run dev:backend
npm run dev:frontend
```

Set `VITE_API_BASE_URL` only when the frontend must target a non-default development backend.

## Desktop development

From the frontend directory:

```bash
cd frontend
npm install
npm run desktop
```

`npm run desktop` automatically runs `../scripts/build-sidecar.sh`, starts Vite, launches the Tauri window, and starts the bundled backend on `127.0.0.1:43121`.

The sidecar can also be built directly:

```bash
./scripts/build-sidecar.sh
```

The Apple Silicon executable is written to:

```txt
frontend/src-tauri/binaries/reflection-coach-backend-aarch64-apple-darwin
```

The sidecar script uses `backend/.venv-sidecar/`. Override the Python executable or environment location with `PYTHON_BIN` or `SIDECAR_VENV_DIR` if needed.

## Production macOS build

```bash
cd frontend
npm install
npm run desktop:build
```

The sidecar build runs automatically. Tauri produces the `.app` and `.dmg` under `frontend/src-tauri/target/release/bundle/`.

Unsigned local builds may require Control-clicking the app and choosing **Open**. Distribution to other users requires normal Apple code signing and notarization.

## Data and privacy

Saved reflections live at:

```txt
~/Library/Application Support/Reflection Coach/entries
```

Directories are created automatically. Existing files are not migrated, deleted, or overwritten by setup. To keep using a previous development archive such as `backend/data/entries`, set `DATA_DIR=./data/entries` in `backend/.env`.

Entries remain local, but reflection text is sent to the configured DeepSeek API for coaching. The API key is read at runtime and is never bundled into the app.

## Exports

Open a saved entry and choose **Export JSON** or **Export Markdown**. The web app downloads the existing backend export content. The desktop app opens a native macOS save dialog and writes the same content to the selected file.

## Routes and API

Frontend routes:

- `/` — new reflection
- `/saved` — saved reflection history
- `/saved/:id` — reflection detail and exports

Backend endpoints:

- `GET /api/health`
- `POST /api/coach`
- `POST /api/save`
- `GET /api/entries`
- `GET /api/entries/{id}`
- `DELETE /api/entries/{id}`
- `GET /api/export/{id}/json`
- `GET /api/export/{id}/markdown`

## Troubleshooting

- **`cargo` or `rustc` not found:** install Rust stable, restart the terminal, then rerun the desktop command.
- **Backend startup timeout:** make sure another process is not using port `43121`, then retry.
- **Missing DeepSeek key:** create the appropriate `.env` file described above and restart the backend or app.
- **Sidecar build failure:** verify `python3 -m venv` works and that PyPI is reachable. Delete `backend/.venv-sidecar/` only if the build environment itself is corrupt.
- **Old entries are missing:** point `DATA_DIR` at the previous entry directory. Reflection Coach does not move or delete old archives automatically.
- **DeepSeek request fails:** check network access, API account status, base URL, and model name. Keys and raw Python tracebacks are not shown in the UI.
