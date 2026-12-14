import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { basename, join, resolve } from "node:path";
import { EventEmitter } from "node:events";
import { db, save, DATA_DIR, type Project, type Thread } from "./store.js";
import { getProvider, type HubEvent } from "./providers/index.js";
import { addWorktree, cloneRepo, commitAll, diffStat, fullDiff, githubUrl, openPr, pushBranch } from "./git.js";

export const bus = new EventEmitter();
export const config = { url: "" }; // wird von index.ts gesetzt
export const INTERNAL_SECRET = randomBytes(24).toString("hex");
const pending = new Map<string, { threadId: string; resolve: (allow: boolean) => void }>();
const running = new Map<string, AbortController>();

function push(t: Thread, e: HubEvent & { role?: "user" }) {
  const entry = { ...e, at: Date.now() };
  t.log.push(entry);
  save();
  bus.emit("event", { threadId: t.id, event: entry });
}
const emitState = () => bus.emit("state");

export async function addProject(input: string): Promise<Project> {
  let path: string;
  let remote: string | undefined;
  if (existsSync(resolve(input))) {
    path = resolve(input);
  } else {
    remote = githubUrl(input);
    if (!remote) throw new Error("Weder lokaler Pfad noch GitHub-Repo (owner/repo oder URL).");
    path = join(DATA_DIR, "repos", basename(remote, ".git"));
    if (!existsSync(path)) await cloneRepo(remote, path);
  }
  const existing = db().projects.find((p) => p.path === path);
  if (existing) return existing;
  const p: Project = { id: randomUUID(), name: basename(path), path, remote };
  db().projects.push(p);
  save();
  emitState();
  return p;
}

export async function createThread(projectId: string, provider: string, mode: Thread["mode"], title?: string) {
  const project = db().projects.find((p) => p.id === projectId);
  if (!project) throw new Error("Projekt nicht gefunden");
  if (!getProvider(provider)) throw new Error(`Unbekannter Provider: ${provider}`);
  const id = randomUUID();
  const branch = `hub/${provider}-${id.slice(0, 8)}`;
  const worktree = join(DATA_DIR, "worktrees", `${project.name}-${id.slice(0, 8)}`);
  await addWorktree(project.path, worktree, branch);
  const t: Thread = {
    id, projectId, provider, mode, worktree, branch,
    title: title || `${provider} ${new Date().toLocaleTimeString("de-DE")}`,
    status: "idle", createdAt: Date.now(), log: [],
  };
  db().threads.push(t);
  save();
  emitState();
  return t;
}

export function sendTurn(threadId: string, prompt: string) {
  const t = db().threads.find((x) => x.id === threadId);
  if (!t) throw new Error("Thread nicht gefunden");
  if (t.status === "running") throw new Error("Thread läuft schon");
  const adapter = getProvider(t.provider)!;
  const ac = new AbortController();
  running.set(t.id, ac);
  t.status = "running";
  push(t, { type: "text", text: prompt, role: "user" });
  emitState();
  adapter
    .runTurn({ prompt, cwd: t.worktree, resumeId: t.resumeId, mode: t.mode, approvalMcpConfig: t.provider === "claude" && t.mode === "supervised" && config.url ? writeApprovalConfig(t.id) : undefined }, (e) => {
      if (e.type === "done") {
        if (e.sessionId) t.resumeId = e.sessionId;
        return;
      }
      push(t, e);
    }, ac.signal)
    .catch((err) => push(t, { type: "error", text: String(err) }))
    .finally(async () => {
      running.delete(t.id);
      denyAllPending(t.id);
      t.status = "idle";
      const changes = await diffStat(t.worktree).catch(() => "");
      push(t, { type: "done", ok: true });
      if (changes) push(t, { type: "raw", data: { changes } });
      emitState();
    });
}

export function interrupt(threadId: string) {
  denyAllPending(threadId);
  running.get(threadId)?.abort();
}

export const snapshot = () => ({
  projects: db().projects,
  threads: db().threads.map(({ log, ...rest }) => rest),
});
export const getThread = (id: string) => db().threads.find((t) => t.id === id);

export const getDiff = (id: string) => fullDiff(mustThread(id).worktree);

function mustThread(id: string) {
  const t = getThread(id);
  if (!t) throw new Error("Thread nicht gefunden");
  return t;
}

/** Commit, Push und PR-Link in einem Schritt. */
export async function shipThread(id: string, message: string) {
  const t = mustThread(id);
  if (t.status === "running") throw new Error("Thread läuft noch");
  const project = db().projects.find((p) => p.id === t.projectId)!;
  const sha = await commitAll(t.worktree, message);
  push(t, { type: "raw", data: { commit: sha, message } });
  await pushBranch(t.worktree, t.branch);
  const pr = await openPr(t.worktree, t.branch, message, project.remote);
  push(t, { type: "raw", data: { pr } });
  return pr;
}

/** Legt eine Freigabe-Anfrage an. Der Promise wird durch resolveApproval (Browser) oder Abbruch aufgelöst. */
export function requestApproval(threadId: string, tool: string, input: unknown) {
  const t = mustThread(threadId);
  const id = randomUUID();
  const promise = new Promise<boolean>((resolve) => pending.set(id, { threadId, resolve }));
  push(t, { type: "approval", id, tool, input });
  return { id, promise };
}

export function resolveApproval(id: string, allow: boolean) {
  const p = pending.get(id);
  if (!p) return;
  pending.delete(id);
  p.resolve(allow);
  push(mustThread(p.threadId), { type: "approval_done", id, allow });
}

function denyAllPending(threadId: string) {
  for (const [id, p] of [...pending]) if (p.threadId === threadId) resolveApproval(id, false);
}

function writeApprovalConfig(threadId: string) {
  const dir = join(DATA_DIR, "mcp");
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${threadId}.json`);
  const script = fileURLToPath(new URL("./mcp-approve.ts", import.meta.url));
  writeFileSync(file, JSON.stringify({ mcpServers: { hub: {
    command: process.execPath,
    args: ["--import", "tsx", script],
    env: { HUB_APPROVE_URL: config.url, HUB_SECRET: INTERNAL_SECRET, HUB_THREAD: threadId },
  } } }, null, 2));
  return file;
}
