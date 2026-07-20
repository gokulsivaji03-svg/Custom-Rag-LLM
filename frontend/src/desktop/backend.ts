import { getCurrentWindow } from "@tauri-apps/api/window";
import { Child, Command } from "@tauri-apps/plugin-shell";
import { API_BASE_URL } from "../config";
import { isTauri } from "./runtime";

const SIDECAR_NAME = "binaries/reflection-coach-backend";
const HEALTH_ATTEMPTS = 50;
const HEALTH_DELAY_MS = 200;

let child: Child | null = null;
let startPromise: Promise<void> | null = null;
let stopPromise: Promise<void> | null = null;
let lifecyclePromise: Promise<void> | null = null;
let sidecarExitMessage = "";
let stopping = false;

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

async function healthCheck(): Promise<boolean> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 800);

  try {
    const response = await fetch(`${API_BASE_URL}/api/health`, {
      signal: controller.signal,
    });
    if (!response.ok) return false;
    const payload = (await response.json()) as { status?: string };
    return payload.status === "ok";
  } catch {
    return false;
  } finally {
    window.clearTimeout(timeout);
  }
}

async function startSidecar(): Promise<void> {
  sidecarExitMessage = "";
  stopping = false;
  const command = Command.sidecar(SIDECAR_NAME);

  command.on("close", ({ code, signal }) => {
    child = null;
    startPromise = null;
    if (!stopping) {
      sidecarExitMessage = `Backend stopped before it was ready (code ${String(code)}, signal ${String(signal)}).`;
    }
  });
  command.on("error", (message) => {
    sidecarExitMessage = `Backend process error: ${message}`;
  });
  command.stderr.on("data", (line) => {
    console.error(`[reflection-coach-backend] ${line}`);
  });

  child = await command.spawn();

  for (let attempt = 0; attempt < HEALTH_ATTEMPTS; attempt += 1) {
    if (await healthCheck()) return;
    if (sidecarExitMessage) throw new Error(sidecarExitMessage);
    await wait(HEALTH_DELAY_MS);
  }

  throw new Error(
    "The local coaching service did not become ready. Check that port 43121 is available and try again.",
  );
}

export function startBackend(): Promise<void> {
  if (!isTauri()) return Promise.resolve();
  if (child && !sidecarExitMessage) return Promise.resolve();
  if (startPromise) return startPromise;

  startPromise = startSidecar().catch(async (error: unknown) => {
    startPromise = null;
    await stopBackend();
    throw error;
  });
  return startPromise;
}

export function stopBackend(): Promise<void> {
  if (!child) return Promise.resolve();
  if (stopPromise) return stopPromise;

  const processToStop = child;
  stopping = true;
  stopPromise = (async () => {
    let stoppedGracefully = false;
    try {
      const response = await fetch(`${API_BASE_URL}/api/shutdown`, {
        method: "POST",
      });
      if (response.ok) {
        for (let attempt = 0; attempt < 25; attempt += 1) {
          await wait(100);
          if (!(await healthCheck())) {
            stoppedGracefully = true;
            break;
          }
        }
      }
    } catch (error) {
      console.warn("Could not request a graceful backend shutdown.", error);
    }

    if (!stoppedGracefully) await processToStop.kill();
  })()
    .catch((error: unknown) => {
      console.warn("Could not stop the local coaching service cleanly.", error);
    })
    .finally(() => {
      child = null;
      stopPromise = null;
      startPromise = null;
      stopping = false;
    });
  return stopPromise;
}

export function setupDesktopLifecycle(): Promise<void> {
  if (!isTauri()) return Promise.resolve();
  if (lifecyclePromise) return lifecyclePromise;

  lifecyclePromise = (async () => {
    const appWindow = getCurrentWindow();
    let closing = false;

    await appWindow.onCloseRequested(async (event) => {
      if (closing) return;
      event.preventDefault();
      closing = true;
      try {
        await stopBackend();
      } finally {
        await appWindow.destroy();
      }
    });
  })();

  return lifecyclePromise;
}
