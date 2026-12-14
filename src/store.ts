import { mkdirSync, existsSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import type { HubEvent } from "./providers/index.js";

export const DATA_DIR = process.env.HUB_DATA || join(process.cwd(), "data");
mkdirSync(DATA_DIR, { recursive: true });

export interface Project {
  id: string;
  name: string;
  path: string; // local git repo
  remote?: string;
}
export interface Thread {
  id: string;
  projectId: string;
  title: string;
  provider: string;
  mode: "supervised" | "auto-edit" | "full-access";
  worktree: string;
  branch: string;
  resumeId?: string;
  status: "idle" | "running";
  createdAt: number;
  log: Array<HubEvent & { at: number; role?: "user" }>;
}
interface State {
  projects: Project[];
  threads: Thread[];
}

const FILE = join(DATA_DIR, "state.json");
let state: State = existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : { projects: [], threads: [] };
// A server restart kills child processes, so nothing can still be running.
for (const t of state.threads) t.status = "idle";

let timer: NodeJS.Timeout | undefined;
export function save() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    const tmp = FILE + ".tmp";
    writeFileSync(tmp, JSON.stringify(state, null, 2));
    renameSync(tmp, FILE);
  }, 200);
}
export const db = () => state;
