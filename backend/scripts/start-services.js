const { spawn, spawnSync } = require("child_process");
const path = require("path");

const backendRoot = path.resolve(__dirname, "..");
const embeddingRoot = path.resolve(backendRoot, "..", "embedding-service");

const nodeCommand = process.execPath;

console.log("🚀 Starting VeriCore services...");
console.log(`📁 Backend root: ${backendRoot}`);
console.log(`📁 Embedding root: ${embeddingRoot}`);

const backendServer = spawn(nodeCommand, ["server.js"], {
  cwd: backendRoot,
  stdio: "inherit",
});

console.log("✅ Backend server started (PID: " + backendServer.pid + ")");

const pythonCandidates = process.platform === "win32"
  ? [
      path.join(embeddingRoot, "venv", "Scripts", "python.exe"),
      path.join(embeddingRoot, ".venv", "Scripts", "python.exe"),
      "python",
    ]
  : [
      path.join(embeddingRoot, "venv", "bin", "python"),
      path.join(embeddingRoot, ".venv", "bin", "python"),
      "python3",
      "python",
    ];

let pythonExecutable = "python";
for (const candidate of pythonCandidates) {
  if (candidate === "python" || candidate === "python3") {
    pythonExecutable = candidate;
    break;
  }

  try {
    const res = spawnSync(candidate, ["--version"], { stdio: "ignore" });
    if (res && res.status === 0) {
      pythonExecutable = candidate;
      break;
    }
  } catch (err) {
    // ignore and try next candidate
  }
}

console.log(`🐍 Using Python executable: ${pythonExecutable}`);

const embeddingService = spawn(pythonExecutable, ["app.py"], {
  cwd: embeddingRoot,
  stdio: "inherit",
});

console.log("✅ Embedding service started (PID: " + embeddingService.pid + ")");

const children = [backendServer, embeddingService];

function shutdown(signal) {
  console.log(`\n⛔ Shutting down services (${signal})...`);
  for (const child of children) {
    if (!child.killed) {
      child.kill(signal);
    }
  }
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

backendServer.on("exit", (code) => {
  console.log(`Backend server exited with code ${code}`);
  shutdown("SIGTERM");
});

embeddingService.on("exit", (code) => {
  console.log(`Embedding service exited with code ${code}`);
  shutdown("SIGTERM");
});