# Multi-Agent Hub

Steuerzentrale für Coding-Agents (Claude Code, Codex, Cursor, OpenCode, …) mit Web-, Desktop- und Mobile-Client.

> **Inoffizieller Fork.** Basiert auf dem Quellcode von [T3 Code](https://github.com/pingdotgg/t3code) (MIT-Lizenz, © 2026 T3 Tools Inc.).
> Dieses Projekt ist nicht mit T3 Tools, Inc. verbunden, wird nicht von ihr unterstützt oder betrieben.
> Name, Wortmarke, Logos und Icons von T3 Code sind nicht enthalten, siehe [TRADEMARK.md](./TRADEMARK.md).

## Start

```bash
corepack enable && pnpm install
pnpm dev            # Server + Web
```

Voraussetzung: die Agents sind auf dem Rechner installiert und angemeldet (`claude auth login`, `codex login`).
Weitere Hinweise: [AGENTS.md](./AGENTS.md) und `docs/`.

## Stand

- `main` / `t3-base`: Import von T3 Code (Upstream-Commit `42820e3`), Branding-Texte auf „Agent Hub“ umgestellt, T3-Icons/Logos entfernt.
- Der erste eigene Prototyp (Node-Server + schlanke UI) liegt im Branch `feat/mvp`.
- Offen: eigene App-Icons und Namen für Desktop/Mobile, Paketnamen (`@agenthub/*`, CLI `t3`) umbenennen, Hub-Features.
