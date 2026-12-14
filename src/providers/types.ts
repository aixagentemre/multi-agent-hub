export type HubEvent =
  | { type: "text"; text: string }
  | { type: "tool"; name: string; input?: unknown }
  | { type: "tool_result"; text: string }
  | { type: "raw"; data: unknown }
  | { type: "error"; text: string }
  | { type: "done"; ok: boolean; sessionId?: string };

export interface TurnRequest {
  prompt: string;
  cwd: string;
  /** Provider-side session id from a previous turn, to continue the conversation. */
  resumeId?: string;
  mode: "supervised" | "auto-edit" | "full-access";
}

export interface ProviderAdapter {
  id: string;
  label: string;
  /** Starts one turn. Calls onEvent for each event; resolves when the process ends. */
  runTurn(req: TurnRequest, onEvent: (e: HubEvent) => void, signal: AbortSignal): Promise<void>;
}
