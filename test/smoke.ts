// Smoke-Test: Fake-Agent statt echter CLI. Prüft Projekt -> Worktree -> Turn -> Event-Stream.
import { mkdtempSync, writeFileSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

const tmp = mkdtempSync(join(tmpdir(), "hub-"));
process.env.HUB_DATA = join(tmp, "data");
const fake = join(tmp, "fake-claude.sh");
writeFileSync(fake, `#!/bin/sh
echo '{"type":"system","session_id":"s-1"}'
echo '{"type":"assistant","session_id":"s-1","message":{"content":[{"type":"text","text":"hallo"},{"type":"tool_use","name":"Write","input":{"p":1}}]}}'
echo hi > from-agent.txt
echo '{"type":"result","is_error":false,"session_id":"s-1"}'
`);
chmodSync(fake, 0o755);
process.env.CLAUDE_BIN = fake;

const repo = join(tmp, "repo");
execFileSync("git", ["init", "-q", repo]);
execFileSync("git", ["-C", repo, "-c", "user.email=a@b.c", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "init"]);

const { addProject, createThread, sendTurn, bus, getThread, getDiff } = await import("../src/hub.js");
const p = await addProject(repo);
const t = await createThread(p.id, "claude", "auto-edit", "test");
const types: string[] = [];
bus.on("event", (m: any) => types.push(m.event.type));
sendTurn(t.id, "mach was");
await new Promise<void>((r) => { const i = setInterval(() => getThread(t.id)!.status === "idle" && (clearInterval(i), r()), 50); });
const th = getThread(t.id)!;
const ok = types.includes("text") && types.includes("tool") && types.includes("done") && th.resumeId === "s-1";
console.log({ types, resumeId: th.resumeId, branch: th.branch });
const diff = await getDiff(t.id);
if (!diff.includes("from-agent.txt")) { console.error("FAIL diff"); process.exit(1); }
if (!ok) { console.error("FAIL"); process.exit(1); }
console.log("OK");
process.exit(0);
