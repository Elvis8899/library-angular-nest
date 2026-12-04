// Measures one start of the built API: the time from spawning it to
// `GET /check/status` answering, its RSS idle (after --idle seconds), after
// a warm-up of --warmup requests, and after a fixed load on one route, with
// the load's req/s and p50/p99 latency. Prints one JSON line.
//
// node api.mjs --cmd "bun src/main.ts" --port 3901 --metrics-port 9901
//   [--idle 30] [--warmup 200] [--duration 10] [--connections 10]
//   [--startup-only] [--email admin@admin.com --password admin]
//
// The command runs through `sh -c "exec <cmd>"` in the current directory,
// with the environment this process has plus PORT and METRICS_PORT, so the
// measured process is the API itself (Bun: --cmd "bun src/main.ts").
// RSS is the API process's plus its descendants' (from /proc, so Linux only).
// The load is authenticated: it logs in with the seed's admin and reads
// GET /v1/bookInfos (one page of the catalogue) with the token; the warm-up alternates
// /check/status and the route. No dependency beyond Node's own modules.
import { spawn } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import http from "node:http";
import { parseArgs } from "node:util";

const { values: args } = parseArgs({
  options: {
    cmd: { type: "string" },
    port: { type: "string", default: "3901" },
    "metrics-port": { type: "string", default: "9901" },
    idle: { type: "string", default: "30" },
    warmup: { type: "string", default: "200" },
    duration: { type: "string", default: "10" },
    connections: { type: "string", default: "10" },
    route: { type: "string", default: "/v1/bookInfos" },
    email: { type: "string", default: "admin@admin.com" },
    password: { type: "string", default: "admin" },
    "startup-only": { type: "boolean", default: false },
  },
});
if (!args.cmd) throw new Error("--cmd is required");
const port = Number(args.port);
const agent = new http.Agent({ keepAlive: true, maxSockets: 64 });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const request = (method, path, { body, token } = {}) =>
  new Promise((resolve, reject) => {
    const payload = body === undefined ? undefined : JSON.stringify(body);
    const req = http.request(
      {
        host: "127.0.0.1",
        port,
        method,
        path,
        agent,
        headers: {
          ...(payload && { "content-type": "application/json" }),
          ...(token && { authorization: `Bearer ${token}` }),
        },
      },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () =>
          resolve({ status: res.statusCode, body: Buffer.concat(chunks) }),
        );
      },
    );
    req.on("error", reject);
    req.end(payload);
  });

// The process and its descendants, from /proc
const treeRssKb = (rootPid) => {
  const children = new Map();
  for (const entry of readdirSync("/proc")) {
    if (!/^\d+$/.test(entry)) continue;
    try {
      const stat = readFileSync(`/proc/${entry}/stat`, "utf8");
      const ppid = Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[1]);
      children.set(ppid, [...(children.get(ppid) ?? []), Number(entry)]);
    } catch {
      // gone meanwhile
    }
  }
  let total = 0;
  const visit = (pid) => {
    try {
      const status = readFileSync(`/proc/${pid}/status`, "utf8");
      total += Number(/VmRSS:\s+(\d+)/.exec(status)?.[1] ?? 0);
    } catch {
      return;
    }
    for (const child of children.get(pid) ?? []) visit(child);
  };
  visit(rootPid);
  return total;
};

const percentile = (sorted, p) =>
  sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];

const load = async (path, token, seconds, connections) => {
  const latencies = [];
  let errors = 0;
  const end = performance.now() + seconds * 1000;
  const worker = async () => {
    while (performance.now() < end) {
      const start = performance.now();
      const res = await request("GET", path, { token });
      if (res.status !== 200) errors++;
      latencies.push(performance.now() - start);
    }
  };
  const started = performance.now();
  await Promise.all(Array.from({ length: connections }, worker));
  const elapsed = (performance.now() - started) / 1000;
  latencies.sort((a, b) => a - b);
  return {
    requests: latencies.length,
    errors,
    reqPerSec: latencies.length / elapsed,
    p50Ms: percentile(latencies, 50),
    p99Ms: percentile(latencies, 99),
  };
};

const portTaken = await request("GET", "/check/status").then(
  () => true,
  () => false,
);
if (portTaken) throw new Error(`port ${port} already answers: pick another`);

const started = performance.now();
const api = spawn("sh", ["-c", `exec ${args.cmd}`], {
  env: {
    ...process.env,
    PORT: String(port),
    METRICS_PORT: args["metrics-port"],
  },
  stdio: ["ignore", "ignore", "inherit"],
});
let exited = false;
api.on("exit", () => (exited = true));

const result = {};
try {
  for (;;) {
    if (exited) throw new Error("the API exited before answering");
    if (performance.now() - started > 120_000)
      throw new Error("no answer in 120 s");
    try {
      const res = await request("GET", "/check/status");
      // "ok" from this process, not another one on the port
      if (res.status === 200 && res.body.toString() === "ok" && !exited) break;
    } catch {
      // not listening yet
    }
    await sleep(10);
  }
  result.startupMs = performance.now() - started;

  if (!args["startup-only"]) {
    await sleep(Number(args.idle) * 1000);
    result.rssIdleMb = treeRssKb(api.pid) / 1024;

    const login = await request("POST", "/v1/login", {
      body: { email: args.email, password: args.password },
    });
    if (login.status !== 200)
      throw new Error(`login answered ${login.status}: ${login.body}`);
    const token = JSON.parse(login.body.toString()).accessToken;
    if (!token) throw new Error(`no accessToken in ${login.body}`);
    const probe = await request("GET", args.route, { token });
    if (probe.status !== 200)
      throw new Error(`${args.route} answered ${probe.status}: ${probe.body}`);

    const warmup = Number(args.warmup);
    for (let i = 0; i < warmup; i++) {
      const res = await request("GET", i % 2 ? args.route : "/check/status", {
        token,
      });
      if (res.status !== 200) throw new Error(`warm-up got ${res.status}`);
    }
    await sleep(2000);
    result.rssWarmMb = treeRssKb(api.pid) / 1024;

    result.load = await load(
      args.route,
      token,
      Number(args.duration),
      Number(args.connections),
    );
    await sleep(2000);
    result.rssAfterLoadMb = treeRssKb(api.pid) / 1024;
  }
} finally {
  agent.destroy();
  api.kill("SIGTERM");
  const deadline = performance.now() + 10_000;
  while (!exited && performance.now() < deadline) await sleep(50);
  if (!exited) api.kill("SIGKILL");
}
console.log(JSON.stringify(result));
