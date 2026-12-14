import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { WebSocketServer, type WebSocket } from "ws";
import { addProject, bus, createThread, getThread, interrupt, sendTurn, snapshot } from "./hub.js";
import { listProviders } from "./providers/index.js";

const PORT = Number(process.env.PORT || 4317);
const HOST = process.env.HOST || "127.0.0.1"; // bewusst nur lokal; für Remote-Zugriff Tunnel + Token nutzen
const TOKEN = process.env.HUB_TOKEN; // optional
const WEB = join(process.cwd(), "web");
const MIME: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };

const server = createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://x");
  const rel = normalize(url.pathname === "/" ? "/index.html" : url.pathname).replace(/^(\.\.[/\\])+/, "");
  try {
    const body = await readFile(join(WEB, rel));
    res.writeHead(200, { "content-type": MIME[extname(rel)] || "application/octet-stream" }).end(body);
  } catch {
    res.writeHead(404).end("not found");
  }
});

const wss = new WebSocketServer({ server, path: "/ws" });
const send = (ws: WebSocket, m: unknown) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(m));

wss.on("connection", (ws, req) => {
  if (TOKEN && new URL(req.url || "", "http://x").searchParams.get("token") !== TOKEN) return ws.close(4401, "token");
  const hello = () => send(ws, { type: "state", ...snapshot(), providers: listProviders() });
  const onEvent = (m: unknown) => send(ws, { type: "event", ...(m as object) });
  bus.on("state", hello);
  bus.on("event", onEvent);
  ws.on("close", () => {
    bus.off("state", hello);
    bus.off("event", onEvent);
  });
  hello();

  ws.on("message", async (raw) => {
    try {
      const m = JSON.parse(raw.toString());
      switch (m.type) {
        case "addProject": await addProject(m.input); break;
        case "createThread": {
          const t = await createThread(m.projectId, m.provider, m.mode ?? "auto-edit", m.title);
          send(ws, { type: "selected", threadId: t.id });
          break;
        }
        case "openThread": {
          const t = getThread(m.threadId);
          if (t) send(ws, { type: "thread", thread: t });
          break;
        }
        case "send": sendTurn(m.threadId, m.prompt); break;
        case "interrupt": interrupt(m.threadId); break;
      }
    } catch (e) {
      send(ws, { type: "error", text: e instanceof Error ? e.message : String(e) });
    }
  });
});

server.listen(PORT, HOST, () => console.log(`Multi-Agent-Hub läuft auf http://${HOST}:${PORT}`));
