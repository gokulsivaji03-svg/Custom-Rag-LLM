import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");
const backendDir = path.join(rootDir, "backend");
const frontendDir = path.join(rootDir, "frontend");

const processes = [];
let shuttingDown = false;
let exitCode = 0;

function prefixLines(prefix, chunk, stream) {
  const text = chunk.toString();
  const lines = text.split("\n");

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (line.length === 0 && index === lines.length - 1) {
      continue;
    }
    stream.write(`[${prefix}] ${line}\n`);
  }
}

function killAll(signal = "SIGTERM") {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;
  for (const child of processes) {
    if (!child.killed) {
      child.kill(signal);
    }
  }
}

function resolveBackendPython() {
  const venvPython = path.join(backendDir, "venv", "bin", "python");
  if (existsSync(venvPython)) {
    return venvPython;
  }

  return process.env.PYTHON_BIN || "python3";
}

function startProcess(name, command, args, cwd) {
  const child = spawn(command, args, {
    cwd,
    env: process.env,
    stdio: ["inherit", "pipe", "pipe"],
  });

  processes.push(child);

  child.stdout.on("data", (chunk) => prefixLines(name, chunk, process.stdout));
  child.stderr.on("data", (chunk) => prefixLines(name, chunk, process.stderr));

  child.on("exit", (code, signal) => {
    if (shuttingDown) {
      return;
    }

    if (signal) {
      prefixLines(name, `stopped with signal ${signal}`, process.stderr);
      exitCode = 1;
    } else if ((code ?? 0) !== 0) {
      prefixLines(name, `exited with code ${code}`, process.stderr);
      exitCode = code ?? 1;
    } else {
      prefixLines(name, "exited normally", process.stdout);
    }

    killAll();
  });

  child.on("error", (error) => {
    prefixLines(name, `failed to start: ${error.message}`, process.stderr);
    exitCode = 1;
    killAll();
  });

  return child;
}

process.on("SIGINT", () => {
  killAll("SIGINT");
});

process.on("SIGTERM", () => {
  killAll("SIGTERM");
});

process.on("exit", () => {
  if (!shuttingDown) {
    killAll();
  }
});

startProcess(
  "backend",
  resolveBackendPython(),
  ["-m", "uvicorn", "main:app", "--reload", "--host", "127.0.0.1", "--port", "8000"],
  backendDir,
);

startProcess("frontend", "npm", ["run", "dev"], frontendDir);

Promise.all(
  processes.map(
    (child) =>
      new Promise((resolve) => {
        child.on("close", resolve);
      }),
  ),
).then(() => {
  process.exit(exitCode);
});
