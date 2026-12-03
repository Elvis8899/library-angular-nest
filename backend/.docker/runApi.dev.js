// How the dev stack runs the API: restarted on a new build of its own code (SWC
// writes dist/) or of the contracts. `node --watch` can't do it: its messages to
// the process break pino's logging worker
const { spawn } = require("node:child_process");
const { watch } = require("node:fs");

// A rebuild writes many files; they make one restart
const settleMs = 1000;

let api;
const start = () => {
  api = spawn(process.execPath, process.argv.slice(2), { stdio: "inherit" });
};

let settling;
const restartSoon = () => {
  clearTimeout(settling);
  settling = setTimeout(() => {
    // A crashed one has nothing to wait for
    if (api.exitCode !== null || api.signalCode !== null) return start();
    // Started again once the old one has let go of the port
    api.once("exit", start);
    api.kill();
  }, settleMs);
};
// The API's own build: SWC writes dist/
watch("dist", { recursive: true }, (_event, file) => {
  if (file?.endsWith(".js")) restartSoon();
});
// The contracts' build ends with its tsbuildinfo, written after the changed
// files and before tsc touches the unchanged ones' times, seconds later (a
// second restart when this watched dist/ itself)
watch("../packages/contracts", (_event, file) => {
  if (file === "tsconfig.tsbuildinfo") restartSoon();
});

// The container stopping stops the API too
process.on("SIGTERM", () => {
  api.removeAllListeners("exit");
  api.kill();
  process.exit();
});

start();
