import { spawn } from "node:child_process";
import type { HubEvent } from "./types.js";

/** Runs a CLI and feeds each stdout line to onLine. Rejects only on spawn failure. */
export function runLines(
  cmd: string,
  args: string[],
  cwd: string,
  onLine: (line: string) => void,
  onEvent: (e: HubEvent) => void,
  signal: AbortSignal,
): Promise<number | null> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd, stdio: ["ignore", "pipe", "pipe"], env: process.env });
    let buf = "";
    let err = "";
    child.stdout.on("data", (d: Buffer) => {
      buf += d.toString("utf8");
      let i: number;
      while ((i = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (line) onLine(line);
      }
    });
    child.stderr.on("data", (d: Buffer) => (err += d.toString("utf8")));
    child.on("error", (e) => {
      onEvent({ type: "error", text: `Konnte '${cmd}' nicht starten: ${e.message}` });
      resolve(null);
    });
    child.on("close", (code) => {
      if (buf.trim()) onLine(buf.trim());
      if (code !== 0 && err.trim()) onEvent({ type: "error", text: err.trim().slice(-2000) });
      resolve(code);
    });
    signal.addEventListener("abort", () => child.kill("SIGTERM"), { once: true });
  });
}
