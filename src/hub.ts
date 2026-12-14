import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { EventEmitter } from "node:events";
import { db, save, DATA_DIR, type Project, type Thread } from "./store.js";
import { getProvider, type HubEvent } from "./providers/index.js";
import { addWorktree, cloneRepo, commitAll, diffStat, fullDiff, githubUrl, openPr, pushBranch } from "./git.js";

export const bus = new EventEmitter();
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
    .runTurn({ prompt, cwd: t.worktree, resumeId: t.resumeId, mode: t.mode }, (e) => {
      if (e.type === "done") {
        if (e.sessionId) t.resumeId = e.sessionId;
        return;
      }
      push(t, e);
    }, ac.signal)
    .catch((err) => push(t, { type: "error", text: String(err) }))
    .finally(async () => {
      running.delete(t.id);
      t.status = "idle";
      const changes = await diffStat(t.worktree).catch(() => "");
      push(t, { type: "done", ok: true });
      if (changes) push(t, { type: "raw", data: { changes } });
      emitState();
    });
}

export function interrupt(threadId: string) {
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
