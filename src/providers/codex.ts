import { runLines } from "./spawn.js";
import type { ProviderAdapter } from "./types.js";

const SANDBOX: Record<string, string[]> = {
  supervised: ["--sandbox", "read-only"],
  "auto-edit": ["--sandbox", "workspace-write"],
  "full-access": ["--dangerously-bypass-approvals-and-sandbox"],
};

/** Codex via `codex exec --json`. Event shapes vary between versions, so unknown ones pass through as raw. */
export const codexAdapter: ProviderAdapter = {
  id: "codex",
  label: "Codex",
  async runTurn(req, onEvent, signal) {
    const base = ["exec", "--json", "--skip-git-repo-check", ...SANDBOX[req.mode]];
    const args = req.resumeId ? [...base, "resume", req.resumeId, req.prompt] : [...base, req.prompt];
    let sessionId = req.resumeId;
    const code = await runLines(
      process.env.CODEX_BIN || "codex",
      args,
      req.cwd,
      (line) => {
        let msg: any;
        try {
          msg = JSON.parse(line);
        } catch {
          return onEvent({ type: "raw", data: line });
        }
        const id = msg.session_id ?? msg.thread_id ?? msg.msg?.session_id;
        if (id) sessionId = id;
        const item = msg.item ?? msg.msg;
        if ((item?.type === "agent_message" || item?.type === "assistant_message") && (item.text || item.message)) {
          onEvent({ type: "text", text: item.text ?? item.message });
        } else if (item?.type === "command_execution") {
          onEvent({ type: "tool", name: "shell", input: item.command });
        } else {
          onEvent({ type: "raw", data: msg });
        }
      },
      onEvent,
      signal,
    );
    onEvent({ type: "done", ok: code === 0, sessionId });
  },
};
