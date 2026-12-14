# multi-agent-hub

Steuerzentrale für mehrere Coding-Agents (Claude Code, Codex, …) – ähnlich wie T3 Code.
Ein Node-Server startet die Agent-CLIs, streamt ihre Events per WebSocket in eine Web-UI.
Jeder Thread arbeitet in einem eigenen Git-Worktree auf einem eigenen Branch (`hub/<agent>-<id>`).

## Start

```bash
npm install
npm start          # http://127.0.0.1:4317
```

Voraussetzung: die Agents sind installiert und angemeldet (`claude`, `codex`).
Optional: `PORT`, `HOST`, `HUB_TOKEN` (dann `?token=…` an die URL), `HUB_DATA`, `CLAUDE_BIN`, `CODEX_BIN`.

## Benutzung

1. Oben links ein Projekt hinzufügen: `owner/repo`, GitHub-URL oder lokaler Pfad (GitHub-Repos werden nach `data/repos` geklont).
2. Pro Projekt Agent + Modus wählen, **+ Thread**.
3. Aufgabe eingeben. Parallele Threads laufen unabhängig voneinander.

Modi: *Fragen* (supervised; bei Claude Code erscheinen Freigaben als Karte im Browser mit Erlauben/Ablehnen, bei Codex nur Lesezugriff), *Auto-Edit* (Dateiänderungen erlaubt), *Voll* (keine Rückfragen – nur in Wegwerf-Worktrees nutzen).

## Aufbau

- `src/providers/` – ein Adapter pro Agent (`claude.ts`, `codex.ts`), gemeinsames Event-Format in `types.ts`. Neuer Agent = neue Datei + `registerProvider`.
- `src/hub.ts` – Projekte, Threads, Worktrees, Turn-Ablauf.
- `src/index.ts` – HTTP + WebSocket. `web/` – statische UI ohne Build-Schritt.
- `npm test` – Smoke-Test mit Fake-Agent.

## Änderungen übernehmen

„Änderungen“ zeigt den Diff des Threads, „Commit + Push + PR“ committet im Worktree, pusht den Branch und öffnet per `gh` einen PR (ohne `gh` kommt der Compare-Link).

## Bekannte Lücken (nächste Schritte)

- Browser-Freigaben gibt es nur für Claude Code (über `--permission-prompt-tool` + `src/mcp-approve.ts`); Codex läuft im Modus „Fragen“ read-only.
- Codex-Event-Format ist je nach Version unterschiedlich; unbekannte Events erscheinen als Rohdaten.
- Remote-Zugriff nur über selbst eingerichteten Tunnel (z. B. Tailscale/Cloudflare Tunnel); bei `HOST=0.0.0.0` ist ein Token Pflicht.
