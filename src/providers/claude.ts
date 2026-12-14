import { runLines } from "./spawn.js";
import type { ProviderAdapter } from "./types.js";

const PERMISSION: Record<string, string> = {
  supervised: "default",
  "auto-edit": "acceptEdits",
  "full-access": "bypassPermissions",
};

export const claudeAdapter: ProviderAdapter = {
  id: "claude",
  label: "Claude Code",
  async runTurn(req, onEvent, signal) {
    const args = ["-p", req.prompt, "--output-format", "stream-json", "--verbose", "--permission-mode", PERMISSION[req.mode]];
    if (req.resumeId) args.push("--resume", req.resumeId);
    let sessionId = req.resumeId;
    let ok = true;
    const code = await runLines(
      process.env.CLAUDE_BIN || "claude",
      args,
      req.cwd,
      (line) => {
        let msg: any;
        try {
          msg = JSON.parse(line);
        } catch {
          return onEvent({ type: "raw", data: line });
        }
        if (msg.session_id) sessionId = msg.session_id;
        if (msg.type === "assistant") {
          for (const block of msg.message?.content ?? []) {
            if (block.type === "text") onEvent({ type: "text", text: block.text });
            else if (block.type === "tool_use") onEvent({ type: "tool", name: block.name, input: block.input });
          }
        } else if (msg.type === "user") {
          for (const block of msg.message?.content ?? []) {
            if (block.type === "tool_result") {
              const t = typeof block.content === "string" ? block.content : JSON.stringify(block.content);
              onEvent({ type: "tool_result", text: t.slice(0, 4000) });
            }
          }
        } else if (msg.type === "result") {
          ok = !msg.is_error;
        }
      },
      onEvent,
      signal,
    );
    onEvent({ type: "done", ok: ok && code === 0, sessionId });
  },
};
