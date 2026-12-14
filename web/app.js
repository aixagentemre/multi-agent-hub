const $ = (id) => document.getElementById(id);
const q = new URLSearchParams(location.search);
const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws${q.get("token") ? "?token=" + q.get("token") : ""}`);
let st = { projects: [], threads: [], providers: [] };
let cur = null;
const send = (m) => ws.send(JSON.stringify(m));

ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.type === "state") { st = m; renderSide(); renderHead(); }
  else if (m.type === "thread") { cur = m.thread; $("log").innerHTML = ""; cur.log.forEach(addEntry); renderHead(); }
  else if (m.type === "selected") send({ type: "openThread", threadId: m.threadId });
  else if (m.type === "event" && cur && m.threadId === cur.id) { cur.log.push(m.event); addEntry(m.event); }
  else if (m.type === "diff") { $("diffText").textContent = m.diff || "Keine Änderungen."; $("diffText").innerHTML = colorDiff($("diffText").textContent); $("diffPanel").hidden = false; }
  else if (m.type === "shipped") { $("diffPanel").hidden = true; const a = el("a", "msg text", "PR / Compare: " + m.pr); a.href = m.pr; a.target = "_blank"; $("log").append(a); }
  else if (m.type === "error") { $("err").textContent = m.text; setTimeout(() => ($("err").textContent = ""), 6000); }
};

function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

function renderSide() {
  const box = $("projects"); box.innerHTML = "";
  for (const p of st.projects) {
    const d = el("div", "proj"); d.append(el("h2", "", p.name));
    for (const t of st.threads.filter((t) => t.projectId === p.id)) {
      const r = el("div", "thread" + (cur && cur.id === t.id ? " sel" : ""));
      r.append(el("span", "", t.title), el("small", "", t.status === "running" ? "● läuft" : t.mode));
      if (t.status === "running") r.lastChild.className = "dot";
      r.onclick = () => send({ type: "openThread", threadId: t.id });
      d.append(r);
    }
    const n = el("div", "new");
    const sel = el("select"); st.providers.forEach((pr) => sel.append(new Option(pr.label, pr.id)));
    const mode = el("select"); [["auto-edit", "Auto-Edit"], ["supervised", "Fragen"], ["full-access", "Voll"]].forEach(([v, l]) => mode.append(new Option(l, v)));
    const b = el("button", "", "+ Thread");
    b.onclick = () => send({ type: "createThread", projectId: p.id, provider: sel.value, mode: mode.value });
    n.append(sel, mode, b); d.append(n); box.append(d);
  }
}

function renderHead() {
  const t = cur && st.threads.find((x) => x.id === cur.id);
  $("title").textContent = t ? `${t.title} · ${t.branch}` : "Wähle links einen Thread";
  $("prompt").hidden = !t;
  $("diffBtn").hidden = !t;
  $("stop").hidden = !t || t.status !== "running";
  $("text").disabled = !!t && t.status === "running";
}

function addEntry(e) {
  const log = $("log");
  let n;
  if (e.type === "approval") {
    n = el("div", "msg approval"); n.id = "ap-" + e.id;
    n.append(el("div", "", `Freigabe nötig: ${e.tool}`), el("pre", "", JSON.stringify(e.input ?? "", null, 2).slice(0, 800)));
    const done = cur && cur.log.some((x) => x.type === "approval_done" && x.id === e.id);
    if (!done) {
      const yes = el("button", "", "Erlauben"), no = el("button", "no", "Ablehnen");
      yes.onclick = () => send({ type: "approve", id: e.id, allow: true });
      no.onclick = () => send({ type: "approve", id: e.id, allow: false });
      n.append(yes, " ", no);
    } else n.append(el("small", "", "bereits entschieden"));
    log.append(n); log.scrollTop = log.scrollHeight; return;
  }
  if (e.type === "approval_done") {
    const a = document.getElementById("ap-" + e.id);
    if (a) { a.querySelectorAll("button").forEach((b) => b.remove()); a.append(el("small", "", e.allow ? "✓ erlaubt" : "✗ abgelehnt")); }
    return;
  }
  if (e.type === "text") n = el("div", "msg " + (e.role === "user" ? "user" : "text"), e.text);
  else if (e.type === "tool") n = el("div", "msg tool", `▸ ${e.name} ${typeof e.input === "string" ? e.input : JSON.stringify(e.input ?? "").slice(0, 300)}`);
  else if (e.type === "tool_result") n = el("div", "msg res", e.text.slice(0, 600));
  else if (e.type === "error") n = el("div", "msg error", e.text);
  else if (e.type === "done") n = el("div", "msg raw", "— fertig —");
  else n = el("div", "msg raw", typeof e.data === "string" ? e.data : JSON.stringify(e.data).slice(0, 500));
  const stick = log.scrollTop + log.clientHeight >= log.scrollHeight - 40;
  log.append(n);
  if (stick) log.scrollTop = log.scrollHeight;
}

$("addProject").onsubmit = (e) => { e.preventDefault(); send({ type: "addProject", input: $("repo").value.trim() }); $("repo").value = ""; };
$("prompt").onsubmit = (e) => { e.preventDefault(); const v = $("text").value.trim(); if (!v || !cur) return; send({ type: "send", threadId: cur.id, prompt: v }); $("text").value = ""; };
$("text").onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("prompt").requestSubmit(); } };
$("stop").onclick = () => cur && send({ type: "interrupt", threadId: cur.id });

function colorDiff(t) {
  const esc = (x) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return t.split("\n").map((l) => {
    const c = l.startsWith("+") && !l.startsWith("+++") ? "#3fb950" : l.startsWith("-") && !l.startsWith("---") ? "#ff6b6b" : l.startsWith("@@") ? "#58a6ff" : "";
    return c ? `<span style="color:${c}">${esc(l)}</span>` : esc(l);
  }).join("\n");
}
$("diffBtn").onclick = () => cur && send({ type: "diff", threadId: cur.id });
$("closeDiff").onclick = () => ($("diffPanel").hidden = true);
$("ship").onsubmit = (e) => { e.preventDefault(); cur && send({ type: "ship", threadId: cur.id, message: $("msg").value.trim() }); };
