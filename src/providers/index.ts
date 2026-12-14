import { claudeAdapter } from "./claude.js";
import { codexAdapter } from "./codex.js";
import type { ProviderAdapter } from "./types.js";

const adapters = new Map<string, ProviderAdapter>();
export function registerProvider(a: ProviderAdapter) {
  adapters.set(a.id, a);
}
registerProvider(claudeAdapter);
registerProvider(codexAdapter);

export const getProvider = (id: string) => adapters.get(id);
export const listProviders = () => [...adapters.values()].map(({ id, label }) => ({ id, label }));
export type { ProviderAdapter, HubEvent, TurnRequest } from "./types.js";
