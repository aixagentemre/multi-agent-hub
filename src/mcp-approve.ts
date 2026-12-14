// Minimaler stdio-MCP-Server: stellt das Tool "approve" bereit, das Claude Code als
// --permission-prompt-tool aufruft. Leitet die Anfrage an den Hub weiter und wartet auf die Browser-Entscheidung.
import { createInterface } from "node:readline";

const URL_ = process.env.HUB_APPROVE_URL!;
const SECRET = process.env.HUB_SECRET!;
const THREAD = process.env.HUB_THREAD!;

const out = (m: unknown) => process.stdout.write(JSON.stringify(m) + "\n");

async function approve(args: any) {
  try {
    const r = await fetch(`${URL_}/internal/approve?thread=${encodeURIComponent(THREAD)}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-hub-secret": SECRET },
      body: JSON.stringify({ tool: args.tool_name, input: args.input }),
    });
    const { allow } = (await r.json()) as { allow: boolean };
    return allow
      ? { behavior: "allow", updatedInput: args.input ?? {} }
      : { behavior: "deny", message: "Im Hub abgelehnt." };
  } catch (e) {
    return { behavior: "deny", message: `Hub nicht erreichbar: ${e}` };
  }
}

createInterface({ input: process.stdin }).on("line", async (line) => {
  let m: any;
  try { m = JSON.parse(line); } catch { return; }
  if (m.id === undefined) return; // Notifications brauchen keine Antwort
  if (m.method === "initialize") {
    out({ jsonrpc: "2.0", id: m.id, result: { protocolVersion: m.params?.protocolVersion ?? "2024-11-05", capabilities: { tools: {} }, serverInfo: { name: "hub", version: "0.1.0" } } });
  } else if (m.method === "tools/list") {
    out({ jsonrpc: "2.0", id: m.id, result: { tools: [{
      name: "approve",
      description: "Fragt den Nutzer im Agent Hub um Erlaubnis.",
      inputSchema: { type: "object", properties: { tool_name: { type: "string" }, input: { type: "object" }, tool_use_id: { type: "string" } }, required: ["tool_name", "input"] },
    }] } });
  } else if (m.method === "tools/call") {
    const decision = await approve(m.params?.arguments ?? {});
    out({ jsonrpc: "2.0", id: m.id, result: { content: [{ type: "text", text: JSON.stringify(decision) }] } });
  } else {
    out({ jsonrpc: "2.0", id: m.id, error: { code: -32601, message: "method not found" } });
  }
});
