// Prüft die Kette: MCP-Server (stdio) -> Hub-HTTP -> Freigabe im "Browser" -> Antwort an Claude.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn, execFileSync } from "node:child_process";

const tmp = mkdtempSync(join(tmpdir(), "hub-ap-"));
process.env.HUB_DATA = join(tmp, "data");
process.env.PORT = "4388";
const repo = join(tmp, "repo");
execFileSync("git", ["init", "-q", repo]);
execFileSync("git", ["-C", repo, "-c", "user.email=a@b.c", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "init"]);

await import("../src/index.js");
const { addProject, createThread, bus, resolveApproval, INTERNAL_SECRET, config } = await import("../src/hub.js");
const p = await addProject(repo);
const t = await createThread(p.id, "claude", "supervised", "ap");

const child = spawn(process.execPath, ["--import", "tsx", "src/mcp-approve.ts"], {
  env: { ...process.env, HUB_APPROVE_URL: config.url, HUB_SECRET: INTERNAL_SECRET, HUB_THREAD: t.id },
  stdio: ["pipe", "pipe", "inherit"],
});
const replies: any[] = [];
let buf = "";
child.stdout.on("data", (d) => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { replies.push(JSON.parse(buf.slice(0, i))); buf = buf.slice(i + 1); } });
const rpc = (m: object) => child.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...m }) + "\n");
const waitReply = (id: number) => new Promise<any>((r) => { const i = setInterval(() => { const x = replies.find((y) => y.id === id); if (x) { clearInterval(i); r(x); } }, 30); });

// Entscheidung im "Browser": 1. Anfrage erlauben, 2. ablehnen
let n = 0;
bus.on("event", (m: any) => { if (m.event.type === "approval") resolveApproval(m.event.id, ++n === 1); });

rpc({ id: 1, method: "initialize", params: { protocolVersion: "2024-11-05" } });
await waitReply(1);
rpc({ id: 2, method: "tools/list" });
const tools = await waitReply(2);
rpc({ id: 3, method: "tools/call", params: { name: "approve", arguments: { tool_name: "Bash", input: { command: "ls" } } } });
const a = JSON.parse((await waitReply(3)).result.content[0].text);
rpc({ id: 4, method: "tools/call", params: { name: "approve", arguments: { tool_name: "Bash", input: { command: "rm -rf /" } } } });
const b = JSON.parse((await waitReply(4)).result.content[0].text);
console.log(tools.result.tools[0].name, a, b);
const ok = a.behavior === "allow" && a.updatedInput.command === "ls" && b.behavior === "deny";
console.log(ok ? "OK" : "FAIL");
child.kill();
process.exit(ok ? 0 : 1);
