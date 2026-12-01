(() => {
  "use strict";
  const SUBJECTS = window.SUBJECTS || [];
  const STORE_KEY = "lernapp3_v1";
  const DAY = 86400000;
  const INTERVALS = [0, 1, 3, 7, 14, 30]; // Tage je Box

  // ---------- Persistenz ----------
  const load = () => {
    try { return Object.assign({ cards: {}, tasks: {}, exams: [], examDates: {}, theme: null }, JSON.parse(localStorage.getItem(STORE_KEY) || "{}")); }
    catch { return { cards: {}, tasks: {}, exams: [], examDates: {}, theme: null }; }
  };
  let S = load();
  const save = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch {} };

  // ---------- Hilfen ----------
  const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  SUBJECTS.forEach((sub) => {
    sub.cards.forEach((c) => (c.id = sub.id + ":" + hash(c.q)));
    sub.tasks.forEach((t) => (t.id = sub.id + ":T:" + hash(t.title + t.q)));
    sub.topicMap = Object.fromEntries(sub.topics.map((t) => [t.id, t]));
  });
  const $ = (sel, el = document) => el.querySelector(sel);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const now = () => Date.now();
  const app = $("#app");
  const getSub = (id) => SUBJECTS.find((s) => s.id === id);
  const cardState = (c) => S.cards[c.id] || null;
  const isDue = (c) => { const st = cardState(c); return !st || st.due <= now(); };
  const isNew = (c) => !cardState(c);
  const mastered = (c) => { const st = cardState(c); return st && st.box >= 3; };
  const topicName = (sub, tid) => (sub.topicMap[tid] ? sub.topicMap[tid].name : tid);

  function subjStats(sub) {
    const total = sub.cards.length;
    const seen = sub.cards.filter((c) => !isNew(c)).length;
    const m = sub.cards.filter(mastered).length;
    const due = sub.cards.filter((c) => !isNew(c) && isDue(c)).length;
    return { total, seen, mastered: m, due, newCount: total - seen };
  }
  function topicScore(sub, tid) {
    const cards = sub.cards.filter((c) => c.t === tid);
    const seen = cards.filter((c) => !isNew(c));
    const cardPart = cards.length ? cards.reduce((s, c) => s + Math.min((cardState(c)?.box || 0) / 4, 1), 0) / cards.length : null;
    const tasks = sub.tasks.filter((t) => t.t === tid && S.tasks[t.id]);
    const taskPart = tasks.length ? tasks.reduce((s, t) => s + S.tasks[t.id].score / t.pts, 0) / tasks.length : null;
    const parts = [cardPart, taskPart].filter((x) => x !== null);
    return { value: parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : 0, seen: seen.length, total: cards.length, tasksDone: tasks.length };
  }
  const dayLabel = (n) => (n === 1 ? "1 Tag" : n + " Tage");
  const daysUntil = (iso) => { if (!iso) return null; const d = new Date(iso + "T08:00:00"); return Math.ceil((d - new Date()) / DAY); };

  // ---------- Theme ----------
  const applyTheme = () => {
    const t = S.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    document.documentElement.dataset.theme = t;
  };
  applyTheme();
  $("#themeBtn").onclick = () => { S.theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark"; save(); applyTheme(); };

  // ---------- Routing ----------
  let route = { view: "home" };
  let keyHandler = null;
  let timerId = null;
  function go(r) {
    route = r;
    keyHandler = null;
    if (timerId) { clearInterval(timerId); timerId = null; }
    render();
    app.focus({ preventScroll: true });
    window.scrollTo(0, 0);
    requestAnimationFrame(() => window.scrollTo(0, 0));
  }
  $("#homeBtn").onclick = () => go({ view: "home" });
  document.addEventListener("keydown", (e) => {
    if (e.target && e.target.matches && e.target.matches("textarea, input, select")) return;
    if (keyHandler && keyHandler(e) === true) { e.preventDefault(); return; }
    if (e.key === "Escape") {
      if (route.view === "home") return;
      if (route.view === "subject") go({ view: "home" });
      else if (route.view === "exam" && route.running && !confirm("Probeklausur abbrechen?")) return;
      else go({ view: "subject", sid: route.sid });
    }
  });

  function crumbs(parts) {
    $("#crumbs").innerHTML = parts.map((p, i) => (p.go ? `<a data-i="${i}">${esc(p.label)}</a>` : `<span>${esc(p.label)}</span>`)).join(' <span>›</span> ');
    $("#crumbs").querySelectorAll("a").forEach((a) => (a.onclick = () => go(parts[+a.dataset.i].go)));
  }

  function render() {
    const sub = route.sid ? getSub(route.sid) : null;
    if (sub) document.documentElement.style.setProperty("--subj", sub.color);
    else document.documentElement.style.removeProperty("--subj");
    const views = { home: renderHome, subject: renderSubject, study: renderStudy, setup: renderSetup, summary: renderSummary, prep: renderPrep, pool: renderPool, exam: renderExam, examResult: renderExamResult };
    (views[route.view] || renderHome)(sub);
  }

  // ---------- Startseite ----------
  function renderHome() {
    crumbs([{ label: "Fachauswahl" }]);
    const tot = SUBJECTS.reduce((a, s) => { const st = subjStats(s); a.c += st.total; a.m += st.mastered; a.d += st.due; a.t += s.tasks.length; return a; }, { c: 0, m: 0, d: 0, t: 0 });
    app.innerHTML = `
      <h1>Klausurvorbereitung 3. Semester</h1>
      <p class="lead">Wähle ein Fach. Danach entscheidest du: <b>Karteikarten lernen</b> (mit Wiederholungsintervallen) oder <b>Prüfungsvorbereitung</b> (Aufgabenpool im Stil der Altklausuren und Probeklausur mit Timer).</p>
      <div class="grid grid-2">
        ${SUBJECTS.map((s) => {
          const st = subjStats(s);
          const pct = st.total ? Math.round((st.mastered / st.total) * 100) : 0;
          const dl = daysUntil(S.examDates[s.id]);
          return `<button class="subject-tile" style="--c:${s.color}" data-sid="${s.id}">
            <div class="icon">${s.icon}</div>
            <h3>${esc(s.name)}</h3>
            <div class="meta">${st.total} Karteikarten · ${s.tasks.length} Prüfungsaufgaben · ${s.topics.length} Themen</div>
            <div class="bar"><span style="width:${pct}%"></span></div>
            <div class="stat-row"><span><b>${pct}%</b> gefestigt</span><span><b>${st.due}</b> fällig</span><span><b>${st.newCount}</b> neu</span>${dl !== null ? `<span><b>${dl >= 0 ? dl : "–"}</b> Tage bis Klausur</span>` : ""}</div>
          </button>`;
        }).join("")}
      </div>
      <h2>Gesamtstand</h2>
      <div class="panel row" style="gap:32px">
        <div><div class="big-num">${tot.c}</div><div class="muted small">Karteikarten</div></div>
        <div><div class="big-num">${tot.m}</div><div class="muted small">gefestigt (Box ≥ 3)</div></div>
        <div><div class="big-num">${tot.d}</div><div class="muted small">heute fällig</div></div>
        <div><div class="big-num">${tot.t}</div><div class="muted small">Prüfungsaufgaben</div></div>
        <div class="spacer"></div>
        <div class="row">
          <button class="btn small" id="exportBtn">Fortschritt exportieren</button>
          <label class="btn small" style="cursor:pointer">Importieren<input type="file" id="importIn" accept=".json" hidden></label>
          <button class="btn small" id="resetBtn">Zurücksetzen</button>
        </div>
      </div>`;
    app.querySelectorAll(".subject-tile").forEach((b) => (b.onclick = () => go({ view: "subject", sid: b.dataset.sid })));
    $("#exportBtn").onclick = () => {
      const blob = new Blob([JSON.stringify(S, null, 1)], { type: "application/json" });
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "lernapp-fortschritt.json"; a.click();
    };
    $("#importIn").onchange = (e) => {
      const f = e.target.files[0]; if (!f) return;
      f.text().then((t) => { try { S = Object.assign(load(), JSON.parse(t)); save(); go({ view: "home" }); } catch { alert("Datei konnte nicht gelesen werden."); } });
    };
    $("#resetBtn").onclick = () => { if (confirm("Gesamten Lernfortschritt löschen?")) { S = { cards: {}, tasks: {}, exams: [], examDates: {}, theme: S.theme }; save(); go({ view: "home" }); } };
  }

  // ---------- Fach ----------
  function renderSubject(sub) {
    crumbs([{ label: "Fachauswahl", go: { view: "home" } }, { label: sub.short }]);
    const st = subjStats(sub);
    const dl = daysUntil(S.examDates[sub.id]);
    const ranked = sub.topics.map((t) => ({ t, s: topicScore(sub, t.id) })).sort((a, b) => a.s.value - b.s.value);
    app.innerHTML = `
      <h1>${sub.icon} ${esc(sub.name)}</h1>
      <p class="lead">${st.total} Karteikarten · ${sub.tasks.length} Prüfungsaufgaben · ${st.mastered} gefestigt · ${st.due} fällig · ${st.newCount} neu</p>
      <div class="grid grid-3">
        <button class="mode-card" data-go="setup"><div class="big">🗂</div><h3>Karteikarten lernen</h3><p>Fällige und neue Karten nach Wiederholungsintervallen, oder gezielt nach Themen.</p></button>
        <button class="mode-card" data-go="prep"><div class="big">📝</div><h3>Prüfungsvorbereitung</h3><p>Klausurschema, Aufgabenpool mit Musterlösungen, Probeklausur mit Timer, Schwachstellen.</p></button>
        <button class="mode-card" data-go="summary"><div class="big">📖</div><h3>Zusammenfassung</h3><p>Der komplette Stoff strukturiert nach Themen – zum Nachlesen vor dem Abfragen.</p></button>
      </div>
      <h2>Wo stehst du?</h2>
      <div class="grid grid-2">
        <div class="panel">
          <h3>Themen – schwächste zuerst</h3>
          <div class="topic-bars">
            ${ranked.map(({ t, s }) => `<div class="tb"><span>${esc(t.name)}</span><div class="bar"><span style="width:${Math.round(s.value * 100)}%"></span></div><span class="num">${Math.round(s.value * 100)}%</span></div>`).join("")}
          </div>
        </div>
        <div class="panel">
          <h3>Klausurtermin</h3>
          <p class="muted small">Optional – dann siehst du die verbleibenden Tage und ein Tagesziel.</p>
          <div class="row"><input type="date" id="examDate" value="${S.examDates[sub.id] || ""}"><button class="btn small" id="saveDate">Speichern</button></div>
          ${dl !== null && dl > 0 ? `<p style="margin-top:14px"><b>${dl}</b> Tage verbleibend → Tagesziel: <b>${Math.max(5, Math.ceil((st.total - st.mastered) / Math.max(1, dl - 2)))}</b> Karten + 1 Prüfungsaufgabe (2 Tage Puffer für Probeklausuren).</p>` : ""}
          <h3 style="margin-top:18px">Quellen</h3>
          <ul class="small muted" style="margin:0;padding-left:18px">${sub.sources.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
        </div>
      </div>`;
    app.querySelectorAll("[data-go]").forEach((b) => (b.onclick = () => go({ view: b.dataset.go, sid: sub.id })));
    $("#saveDate").onclick = () => { S.examDates[sub.id] = $("#examDate").value; save(); render(); };
  }

  // ---------- Karteikarten: Auswahl ----------
  function renderSetup(sub) {
    crumbs([{ label: "Fachauswahl", go: { view: "home" } }, { label: sub.short, go: { view: "subject", sid: sub.id } }, { label: "Karteikarten" }]);
    const sel = new Set(route.topics || sub.topics.map((t) => t.id));
    let mode = route.mode || "due";
    let limit = route.limit || 20;
    const draw = () => {
      const pool = sub.cards.filter((c) => sel.has(c.t));
      const counts = { due: pool.filter(isDue).length, all: pool.length, hard: pool.filter((c) => (cardState(c)?.lapses || 0) > 0 || (cardState(c) && cardState(c).box <= 1)).length };
      app.innerHTML = `
        <h1>Karteikarten · ${esc(sub.short)}</h1>
        <p class="lead">Wähle Themen und Modus. Bewertung nach jeder Karte: <b>Nochmal</b> kommt in derselben Runde wieder, <b>Gut</b>/<b>Einfach</b> schiebt die Karte in eine höhere Box (1 → 3 → 7 → 14 → 30 Tage).</p>
        <div class="panel">
          <div class="row" style="margin-bottom:10px"><h3 style="margin:0">Themen</h3><span class="spacer"></span><button class="btn small" id="allT">Alle</button><button class="btn small" id="noneT">Keine</button></div>
          <div class="chips">${sub.topics.map((t) => { const n = sub.cards.filter((c) => c.t === t.id).length; return `<button class="chip ${sel.has(t.id) ? "on" : ""}" data-t="${t.id}">${esc(t.name)} <span class="muted">(${n})</span></button>`; }).join("")}</div>
          <div class="row" style="margin-top:22px;gap:22px">
            <label class="field">Modus
              <div class="seg" id="modeSeg">
                <button data-m="due" class="${mode === "due" ? "on" : ""}">Fällig + neu (${counts.due})</button>
                <button data-m="all" class="${mode === "all" ? "on" : ""}">Alle (${counts.all})</button>
                <button data-m="hard" class="${mode === "hard" ? "on" : ""}">Schwierige (${counts.hard})</button>
              </div>
            </label>
            <label class="field">Kartenanzahl
              <select id="limitSel">${[10, 20, 40, 9999].map((n) => `<option value="${n}" ${n === limit ? "selected" : ""}>${n === 9999 ? "alle" : n}</option>`).join("")}</select>
            </label>
            <span class="spacer"></span>
            <button class="btn primary" id="startBtn">Lernen starten →</button>
          </div>
        </div>`;
      app.querySelectorAll(".chip").forEach((b) => (b.onclick = () => { sel.has(b.dataset.t) ? sel.delete(b.dataset.t) : sel.add(b.dataset.t); draw(); }));
      $("#allT").onclick = () => { sub.topics.forEach((t) => sel.add(t.id)); draw(); };
      $("#noneT").onclick = () => { sel.clear(); draw(); };
      app.querySelectorAll("#modeSeg button").forEach((b) => (b.onclick = () => { mode = b.dataset.m; draw(); }));
      $("#limitSel").onchange = (e) => (limit = +e.target.value);
      $("#startBtn").onclick = () => {
        let pool = sub.cards.filter((c) => sel.has(c.t));
        if (mode === "due") {
          const due = shuffle(pool.filter((c) => !isNew(c) && isDue(c))).sort((a, b) => (cardState(a).box - cardState(b).box));
          const fresh = pool.filter(isNew); // neue Karten in Themenreihenfolge = strukturiert
          pool = due.concat(fresh);
        } else if (mode === "hard") pool = shuffle(pool.filter((c) => (cardState(c)?.lapses || 0) > 0 || (cardState(c) && cardState(c).box <= 1)));
        else pool = shuffle(pool);
        pool = pool.slice(0, limit);
        if (!pool.length) { alert(mode === "due" ? "Für diese Auswahl ist gerade nichts fällig – wähle „Alle“ oder andere Themen." : "Keine Karten für diese Auswahl."); return; }
        go({ view: "study", sid: sub.id, queue: pool.map((c) => c.id), total: pool.length, stats: { 1: 0, 2: 0, 3: 0, 4: 0 }, back: { view: "setup", sid: sub.id, topics: [...sel], mode, limit } });
      };
    };
    draw();
  }

  // ---------- Karteikarten: Lernen ----------
  function rateCard(card, r) {
    const st = cardState(card) || { box: 0, due: 0, reps: 0, lapses: 0 };
    st.reps++; st.last = now();
    if (r === 1) { st.lapses++; st.box = 0; st.due = now(); }
    else if (r === 2) { st.box = Math.max(1, st.box); st.due = now() + 1 * DAY; }
    else if (r === 3) { st.box = Math.min(5, st.box + 1); st.due = now() + INTERVALS[st.box] * DAY; }
    else { st.box = Math.min(5, st.box + 2); st.due = now() + INTERVALS[st.box] * DAY; }
    S.cards[card.id] = st; save();
  }
  function renderStudy(sub) {
    crumbs([{ label: "Fachauswahl", go: { view: "home" } }, { label: sub.short, go: { view: "subject", sid: sub.id } }, { label: "Karteikarten", go: route.back }, { label: "Lernen" }]);
    const byId = Object.fromEntries(sub.cards.map((c) => [c.id, c]));
    const q = route.queue;
    if (!q.length) return renderStudyDone(sub);
    const card = byId[q[0]];
    let flipped = false;
    const doneCount = route.total - new Set(q).size;
    const st = cardState(card);
    const draw = () => {
      app.innerHTML = `
        <div class="study-wrap">
          <div class="study-head"><span>${doneCount} / ${route.total}</span><div class="bar"><span style="width:${(doneCount / route.total) * 100}%"></span></div><button class="btn small" id="endBtn">Beenden</button></div>
          <div class="flashcard" id="fc">
            <span class="box-badge">${st ? "Box " + st.box : "neu"}</span>
            <div class="topic">${esc(topicName(sub, card.t))}</div>
            <div class="q">${card.q}</div>
            ${flipped ? `<div class="a rich">${card.a}</div>` : `<div class="hint">Erst selbst beantworten – dann klicken oder <kbd>Leertaste</kbd></div>`}
          </div>
          ${flipped ? `<div class="rate">
            <button class="r1" data-r="1">Nochmal<small>1 · nicht gewusst</small></button>
            <button class="r2" data-r="2">Schwer<small>2 · morgen</small></button>
            <button class="r3" data-r="3">Gut<small>3 · ${dayLabel(INTERVALS[Math.min(5, (st?.box || 0) + 1)])}</small></button>
            <button class="r4" data-r="4">Einfach<small>4 · ${dayLabel(INTERVALS[Math.min(5, (st?.box || 0) + 2)])}</small></button>
          </div>` : ""}
        </div>`;
      $("#fc").onclick = () => { if (!flipped) { flipped = true; draw(); } };
      $("#endBtn").onclick = () => renderStudyDone(sub);
      app.querySelectorAll(".rate button").forEach((b) => (b.onclick = () => rate(+b.dataset.r)));
    };
    const rate = (r) => {
      rateCard(card, r);
      route.stats[r]++;
      q.shift();
      if (r === 1) q.splice(Math.min(3, q.length), 0, card.id);
      render();
    };
    keyHandler = (e) => {
      if ((e.key === " " || e.key === "Enter") && !flipped) { flipped = true; draw(); return true; }
      if (flipped && ["1", "2", "3", "4"].includes(e.key)) { rate(+e.key); return true; }
      return false;
    };
    draw();
  }
  function renderStudyDone(sub) {
    keyHandler = null;
    const s = route.stats;
    const n = s[1] + s[2] + s[3] + s[4];
    const st = subjStats(sub);
    app.innerHTML = `
      <div class="study-wrap"><div class="panel done-panel">
        <div class="big-num">${n}</div><p class="muted">Bewertungen in dieser Runde</p>
        <div class="row" style="justify-content:center;gap:24px;margin:18px 0">
          <span>Nochmal <b>${s[1]}</b></span><span>Schwer <b>${s[2]}</b></span><span>Gut <b>${s[3]}</b></span><span>Einfach <b>${s[4]}</b></span>
        </div>
        <p>${st.mastered} von ${st.total} Karten im Fach gefestigt · ${st.due} noch fällig</p>
        <div class="row" style="justify-content:center;margin-top:18px">
          <button class="btn" id="b1">Neue Runde</button>
          <button class="btn primary" id="b2">Zur Prüfungsvorbereitung</button>
        </div>
      </div></div>`;
    $("#b1").onclick = () => go(route.back);
    $("#b2").onclick = () => go({ view: "prep", sid: sub.id });
  }

  // ---------- Zusammenfassung ----------
  function renderSummary(sub) {
    crumbs([{ label: "Fachauswahl", go: { view: "home" } }, { label: sub.short, go: { view: "subject", sid: sub.id } }, { label: "Zusammenfassung" }]);
    app.innerHTML = `
      <h1>Zusammenfassung · ${esc(sub.short)}</h1>
      <p class="lead">Kapitel aufklappen, lesen, dann direkt die Karten zu genau diesem Thema abfragen.</p>
      <div class="row" style="margin-bottom:14px"><button class="btn small" id="openAll">Alle aufklappen</button><button class="btn small" id="closeAll">Alle zuklappen</button></div>
      ${sub.topics.map((t, i) => `<details class="acc" ${i === 0 ? "open" : ""}><summary>${esc(t.name)}<span class="spacer"></span><span class="tag">${sub.cards.filter((c) => c.t === t.id).length} Karten</span></summary>
        <div class="acc-body rich">${t.summary}<div class="row" style="margin-top:12px"><button class="btn small primary" data-t="${t.id}">Karten zu diesem Thema lernen</button><button class="btn small" data-p="${t.id}">Aufgaben dazu</button></div></div></details>`).join("")}`;
    $("#openAll").onclick = () => app.querySelectorAll("details").forEach((d) => (d.open = true));
    $("#closeAll").onclick = () => app.querySelectorAll("details").forEach((d) => (d.open = false));
    app.querySelectorAll("[data-t]").forEach((b) => (b.onclick = () => go({ view: "setup", sid: sub.id, topics: [b.dataset.t], mode: "all", limit: 9999 })));
    app.querySelectorAll("[data-p]").forEach((b) => (b.onclick = () => go({ view: "pool", sid: sub.id, topic: b.dataset.p })));
  }

  // ---------- Prüfungsvorbereitung ----------
  function renderPrep(sub) {
    crumbs([{ label: "Fachauswahl", go: { view: "home" } }, { label: sub.short, go: { view: "subject", sid: sub.id } }, { label: "Prüfungsvorbereitung" }]);
    const schemaPts = sub.exam.schema.reduce((a, x) => a + x.pts, 0);
    const exams = S.exams.filter((e) => e.sid === sub.id).slice(-5).reverse();
    const ranked = sub.topics.map((t) => ({ t, s: topicScore(sub, t.id) })).sort((a, b) => a.s.value - b.s.value);
    const weakest = ranked.slice(0, 3);
    app.innerHTML = `
      <h1>Prüfungsvorbereitung · ${esc(sub.short)}</h1>
      <div class="info"><h3>Klausurschema</h3><div class="rich">${sub.exam.info}</div></div>
      <div class="grid grid-3" style="margin-top:18px">
        <button class="mode-card" id="poolBtn"><div class="big">📚</div><h3>Aufgabenpool</h3><p>${sub.tasks.length} Aufgaben im Klausurstil mit Punkten und Musterlösung. Selbst bewerten → fließt in die Themenanalyse.</p></button>
        <button class="mode-card" id="examBtn"><div class="big">⏱</div><h3>Probeklausur</h3><p>Zufällig nach Klausurschema zusammengestellt (~${schemaPts} P, ${sub.exam.duration} min) mit Timer und Auswertung.</p></button>
        <button class="mode-card" id="halfBtn"><div class="big">⚡</div><h3>Kurzklausur</h3><p>Halbe Länge (~${Math.round(schemaPts / 2)} P, ${Math.round(sub.exam.duration / 2)} min) – ideal für zwischendurch.</p></button>
      </div>
      <div class="grid grid-2" style="margin-top:18px">
        <div class="panel">
          <h3>Effizient weiterlernen</h3>
          <p class="muted small">Deine drei schwächsten Themen (Karten-Boxen + Aufgaben-Selbstbewertung):</p>
          ${weakest.map(({ t, s }) => `<div class="row" style="padding:8px 0;border-bottom:1px solid var(--line)"><span style="flex:1">${esc(t.name)}</span><span class="muted small">${Math.round(s.value * 100)}%</span><button class="btn small" data-wt="${t.id}">Karten</button><button class="btn small" data-wp="${t.id}">Aufgaben</button></div>`).join("")}
        </div>
        <div class="panel">
          <h3>Letzte Probeklausuren</h3>
          ${exams.length ? exams.map((e) => `<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line)"><span>${new Date(e.date).toLocaleDateString("de-DE")}</span><span class="spacer"></span><span>${e.score} / ${e.max} P</span><b style="width:52px;text-align:right">${Math.round((e.score / e.max) * 100)}%</b></div>`).join("") : `<p class="muted small">Noch keine – starte eine Probeklausur, sobald du die Karten einmal durch hast.</p>`}
        </div>
      </div>`;
    $("#poolBtn").onclick = () => go({ view: "pool", sid: sub.id });
    $("#examBtn").onclick = () => go({ view: "exam", sid: sub.id, exam: buildExam(sub, 1) });
    $("#halfBtn").onclick = () => go({ view: "exam", sid: sub.id, exam: buildExam(sub, 0.5) });
    app.querySelectorAll("[data-wt]").forEach((b) => (b.onclick = () => go({ view: "setup", sid: sub.id, topics: [b.dataset.wt], mode: "all", limit: 9999 })));
    app.querySelectorAll("[data-wp]").forEach((b) => (b.onclick = () => go({ view: "pool", sid: sub.id, topic: b.dataset.wp })));
  }

  function taskHTML(sub, t, opts = {}) {
    const saved = S.tasks[t.id];
    return `<div class="task" data-id="${t.id}">
      <div class="task-head"><h3>${opts.num ? opts.num + ". " : ""}${esc(t.title)}</h3><span class="tag">${esc(topicName(sub, t.t))}</span><span class="pts">${t.pts} P</span></div>
      <div class="rich">${t.q}</div>
      ${opts.notes ? `<textarea class="notes" placeholder="Deine Lösung / Stichpunkte (optional)"></textarea>` : ""}
      ${opts.noSol ? "" : `<div class="sol-slot">${opts.showSol ? solHTML(t, opts.score ?? saved?.score ?? 0) : `<div class="row" style="margin-top:12px"><button class="btn small show-sol">Lösung zeigen</button>${saved ? `<span class="muted small">zuletzt ${saved.score} / ${t.pts} P</span>` : ""}</div>`}</div>`}
    </div>`;
  }
  function solHTML(t, score) {
    return `<div class="solution"><div class="label">Musterlösung</div><div class="rich">${t.a}</div></div>
      <div class="score">Selbstbewertung: <input type="range" min="0" max="${t.pts}" step="0.5" value="${score}"><output>${score} / ${t.pts} P</output></div>`;
  }
  function wireTask(el, t, onScore) {
    const slot = el.querySelector(".sol-slot");
    const bindRange = () => {
      const r = slot.querySelector("input[type=range]"); if (!r) return;
      const o = slot.querySelector("output");
      r.oninput = () => { o.textContent = `${r.value} / ${t.pts} P`; onScore(+r.value); };
    };
    const btn = slot.querySelector(".show-sol");
    if (btn) btn.onclick = () => { slot.innerHTML = solHTML(t, S.tasks[t.id]?.score ?? 0); bindRange(); };
    bindRange();
  }

  function renderPool(sub) {
    crumbs([{ label: "Fachauswahl", go: { view: "home" } }, { label: sub.short, go: { view: "subject", sid: sub.id } }, { label: "Prüfungsvorbereitung", go: { view: "prep", sid: sub.id } }, { label: "Aufgabenpool" }]);
    const topic = route.topic || "";
    const list = sub.tasks.filter((t) => !topic || t.t === topic);
    const done = list.filter((t) => S.tasks[t.id]).length;
    app.innerHTML = `
      <h1>Aufgabenpool · ${esc(sub.short)}</h1>
      <p class="lead">Erst selbst lösen (Papier + Taschenrechner, wie in der Klausur), dann Lösung aufdecken und Punkte vergeben. ${done}/${list.length} bearbeitet.</p>
      <div class="row" style="margin-bottom:16px"><label class="field" style="flex-direction:row;align-items:center;gap:10px">Thema
        <select id="topicSel"><option value="">Alle Themen (${sub.tasks.length})</option>${sub.topics.map((t) => { const n = sub.tasks.filter((x) => x.t === t.id).length; return n ? `<option value="${t.id}" ${t.id === topic ? "selected" : ""}>${esc(t.name)} (${n})</option>` : ""; }).join("")}</select></label></div>
      <div id="tasks">${list.length ? list.map((t, i) => taskHTML(sub, t, { num: i + 1 })).join("") : `<div class="panel muted">Zu diesem Thema gibt es nur Karteikarten (Verständnisfragen), keine Rechenaufgaben. In der Probeklausur kommt es als Kurzfrage dran.</div>`}</div>`;
    $("#topicSel").onchange = (e) => go({ view: "pool", sid: sub.id, topic: e.target.value });
    list.forEach((t) => wireTask(app.querySelector(`[data-id="${CSS.escape(t.id)}"]`), t, (v) => { S.tasks[t.id] = { score: v, date: now() }; save(); }));
  }

  // ---------- Probeklausur ----------
  function buildExam(sub, factor) {
    const items = [];
    const usedCards = new Set();
    sub.exam.schema.forEach(({ t, pts }) => {
      const target = Math.max(2, Math.round(pts * factor));
      let sum = 0;
      const tasks = shuffle(sub.tasks.filter((x) => x.t === t));
      for (const task of tasks) {
        if (sum >= target) break;
        if (sum + task.pts <= target + 3 || sum === 0 && task.pts <= target * 1.8) { items.push({ kind: "task", id: task.id }); sum += task.pts; }
      }
      const cards = shuffle(sub.cards.filter((c) => c.t === t && !usedCards.has(c.id)));
      while (sum + 1 < target && cards.length) {
        const c = cards.pop(); usedCards.add(c.id);
        const p = Math.min(3, target - sum);
        items.push({ kind: "card", id: c.id, pts: p }); sum += p;
      }
    });
    return { factor, duration: Math.round(sub.exam.duration * factor), items, start: null, scores: {} };
  }
  function examItems(sub, exam) {
    const tmap = Object.fromEntries(sub.tasks.map((t) => [t.id, t]));
    const cmap = Object.fromEntries(sub.cards.map((c) => [c.id, c]));
    return exam.items.map((it, i) => it.kind === "task"
      ? Object.assign({}, tmap[it.id], { idx: i })
      : { id: "Q:" + it.id, idx: i, t: cmap[it.id].t, title: "Kurzfrage", pts: it.pts, q: cmap[it.id].q, a: cmap[it.id].a, cardId: it.id });
  }
  function renderExam(sub) {
    const exam = route.exam;
    const items = examItems(sub, exam);
    const max = items.reduce((a, x) => a + x.pts, 0);
    crumbs([{ label: "Fachauswahl", go: { view: "home" } }, { label: sub.short, go: { view: "subject", sid: sub.id } }, { label: "Prüfungsvorbereitung", go: { view: "prep", sid: sub.id } }, { label: "Probeklausur" }]);
    if (!exam.start) {
      app.innerHTML = `
        <h1>Probeklausur · ${esc(sub.short)}</h1>
        <div class="panel">
          <p><b>${items.length} Aufgaben · ${max} Punkte · ${exam.duration} Minuten</b></p>
          <p class="muted">Bedingungen wie in der echten Klausur: nur Taschenrechner${sub.id === "bauele" ? " (bei BauEle: Roloff/Matek-Tabellenbuch)" : ""}, Lösungen auf Papier. Die Lösungen werden erst nach Abgabe angezeigt.</p>
          <div class="topic-bars">${sub.exam.schema.map(({ t }) => { const p = items.filter((x) => x.t === t).reduce((a, x) => a + x.pts, 0); return p ? `<div class="tb"><span>${esc(topicName(sub, t))}</span><div class="bar"><span style="width:${(p / max) * 100}%"></span></div><span class="num">${p} P</span></div>` : ""; }).join("")}</div>
          <div class="row" style="margin-top:18px"><button class="btn" id="reroll">Neu zusammenstellen</button><span class="spacer"></span><button class="btn primary" id="startEx">Klausur starten</button></div>
        </div>`;
      $("#reroll").onclick = () => go({ view: "exam", sid: sub.id, exam: buildExam(sub, exam.factor) });
      $("#startEx").onclick = () => { exam.start = now(); route.running = true; render(); };
      return;
    }
    const end = exam.start + exam.duration * 60000;
    app.innerHTML = `
      <div class="timer"><span>⏱</span><span class="clock" id="clock"></span><span class="muted small">${items.length} Aufgaben · ${max} P</span><span class="spacer"></span><button class="btn primary" id="submitEx">Abgeben</button></div>
      ${items.map((t, i) => taskHTML(sub, t, { num: i + 1, notes: true, noSol: true })).join("")}
      <div class="row"><span class="spacer"></span><button class="btn primary" id="submitEx2">Abgeben & auswerten</button></div>`;
    const tick = () => {
      const left = Math.max(0, end - now());
      const m = Math.floor(left / 60000), s = Math.floor((left % 60000) / 1000);
      const c = $("#clock"); if (!c) return;
      c.textContent = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
      c.classList.toggle("low", left < 5 * 60000);
      if (left <= 0) { clearInterval(timerId); timerId = null; alert("Zeit abgelaufen – Klausur wird ausgewertet."); submit(); }
    };
    const submit = () => { route.running = false; exam.used = Math.round((now() - exam.start) / 60000); go({ view: "examResult", sid: sub.id, exam }); };
    $("#submitEx").onclick = $("#submitEx2").onclick = () => { if (confirm("Klausur abgeben und Lösungen anzeigen?")) submit(); };
    tick(); timerId = setInterval(tick, 1000);
  }
  function renderExamResult(sub) {
    const exam = route.exam;
    const items = examItems(sub, exam);
    const max = items.reduce((a, x) => a + x.pts, 0);
    crumbs([{ label: "Fachauswahl", go: { view: "home" } }, { label: sub.short, go: { view: "subject", sid: sub.id } }, { label: "Prüfungsvorbereitung", go: { view: "prep", sid: sub.id } }, { label: "Auswertung" }]);
    const total = () => items.reduce((a, x) => a + (exam.scores[x.idx] || 0), 0);
    app.innerHTML = `
      <h1>Auswertung</h1>
      <div class="panel row" style="gap:28px;margin-bottom:18px">
        <div><div class="big-num" id="sumPts">0</div><div class="muted small">von ${max} Punkten</div></div>
        <div><div class="big-num" id="sumPct">0%</div><div class="muted small">Richtwert: ab 50 % meist bestanden</div></div>
        <div><div class="big-num">${exam.used ?? "–"}</div><div class="muted small">Minuten benötigt (von ${exam.duration})</div></div>
        <span class="spacer"></span>
        <button class="btn primary" id="saveEx">Ergebnis speichern</button>
      </div>
      <p class="lead">Vergleiche deine Lösung mit der Musterlösung und setze die Punkte ehrlich. Kurzfragen, die du nicht voll hattest, werden als „Nochmal“-Karte markiert.</p>
      ${items.map((t, i) => taskHTML(sub, t, { num: i + 1, showSol: true, score: exam.scores[t.idx] || 0 })).join("")}
      <div class="panel" id="weakPanel"></div>`;
    const update = () => {
      const tot = total();
      $("#sumPts").textContent = tot;
      $("#sumPct").textContent = Math.round((tot / max) * 100) + "%";
      const byTopic = {};
      items.forEach((x) => { byTopic[x.t] = byTopic[x.t] || { got: 0, max: 0 }; byTopic[x.t].got += exam.scores[x.idx] || 0; byTopic[x.t].max += x.pts; });
      const rows = Object.entries(byTopic).sort((a, b) => a[1].got / a[1].max - b[1].got / b[1].max);
      $("#weakPanel").innerHTML = `<h3>Ergebnis nach Thema</h3><div class="topic-bars">${rows.map(([t, v]) => `<div class="tb"><span>${esc(topicName(sub, t))}</span><div class="bar"><span style="width:${(v.got / v.max) * 100}%"></span></div><span class="num">${v.got}/${v.max}</span></div>`).join("")}</div>
        <div class="row" style="margin-top:14px"><button class="btn primary" id="drillWeak">Schwächste Themen als Karteikarten üben</button></div>`;
      $("#drillWeak").onclick = () => go({ view: "setup", sid: sub.id, topics: rows.filter(([, v]) => v.got / v.max < 0.7).map(([t]) => t).concat(rows.length ? [rows[0][0]] : []), mode: "all", limit: 40 });
    };
    items.forEach((t) => {
      const el = app.querySelectorAll(".task")[t.idx];
      wireTask(el, t, (v) => { exam.scores[t.idx] = v; update(); });
    });
    $("#saveEx").onclick = () => {
      const tot = total();
      S.exams.push({ sid: sub.id, date: now(), score: tot, max });
      items.forEach((t) => {
        const v = exam.scores[t.idx] || 0;
        if (t.cardId) { const c = sub.cards.find((x) => x.id === t.cardId); rateCard(c, v >= t.pts ? 3 : 1); }
        else S.tasks[t.id] = { score: v, date: now() };
      });
      save();
      $("#saveEx").textContent = "Gespeichert ✓"; $("#saveEx").disabled = true;
    };
    update();
  }

  // ---------- Lernstand zwischen Geräten übertragen ----------
  // Kompaktes Binärformat (positionsbasiert je Fach, mit Fingerabdruck), deflate-komprimiert, Base64url.
  const BASE_DAY = Math.floor(Date.UTC(2026, 0, 1) / DAY);
  const dayOf = (ms) => Math.floor(ms / DAY) - BASE_DAY;
  const msOfDay = (d) => (d + BASE_DAY) * DAY;
  const h32 = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return h >>> 0; };
  const fingerprint = (sub) => h32(sub.cards.map((c) => c.id).join("|") + "#" + sub.tasks.map((t) => t.id).join("|"));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function packBytes() {
    const out = [];
    const u8 = (v) => out.push(v & 255);
    const u16 = (v) => { u8(v >> 8); u8(v); };
    const u32 = (v) => { u16(v >>> 16); u16(v & 65535); };
    const today = dayOf(now());
    u8(1); u16(today); u8(SUBJECTS.length);
    SUBJECTS.forEach((sub) => {
      u8(sub.id.length); for (const ch of sub.id) u8(ch.charCodeAt(0));
      u32(fingerprint(sub));
      u16(sub.cards.length);
      sub.cards.forEach((c) => {
        const st = S.cards[c.id];
        if (!st) { u8(0); u8(0); u8(0); return; }
        u8(0x80 | (clamp(st.box, 0, 7) << 4) | clamp(st.lapses || 0, 0, 15));
        u8(clamp(dayOf(st.due) - today + 128, 0, 255));
        u8(clamp(today - dayOf(st.last || st.due), 0, 254));
      });
      u16(sub.tasks.length);
      sub.tasks.forEach((t) => {
        const v = S.tasks[t.id];
        if (!v) { u8(255); u8(0); return; }
        u8(clamp(Math.round(v.score * 2), 0, 254)); u8(clamp(today - dayOf(v.date), 0, 255));
      });
      const ed = S.examDates[sub.id];
      u16(ed ? clamp(dayOf(Date.parse(ed + "T12:00:00Z")), 1, 65535) : 0);
    });
    const ex = S.exams.slice(-60);
    u8(ex.length);
    ex.forEach((e) => { u8(Math.max(0, SUBJECTS.findIndex((s) => s.id === e.sid))); u16(clamp(today - dayOf(e.date), 0, 65535)); u16(Math.round(e.score * 2)); u16(e.max); });
    return new Uint8Array(out);
  }

  function unpackBytes(b) {
    let p = 0;
    const u8 = () => b[p++];
    const u16 = () => (u8() << 8) | u8();
    const u32 = () => ((u16() << 16) >>> 0) + u16();
    if (u8() !== 1) throw new Error("Unbekanntes Format");
    const today = u16();
    const res = { cards: {}, tasks: {}, examDates: {}, exams: [], mismatch: [] };
    const nSub = u8();
    const subjOrder = [];
    for (let s = 0; s < nSub; s++) {
      let id = ""; const len = u8(); for (let i = 0; i < len; i++) id += String.fromCharCode(u8());
      subjOrder.push(id);
      const fp = u32();
      const sub = getSub(id);
      const ok = sub && fingerprint(sub) === fp;
      if (!ok) res.mismatch.push(sub ? sub.short : id);
      const nc = u16();
      for (let i = 0; i < nc; i++) {
        const a = u8(), d = u8(), l = u8();
        if (ok && a & 0x80) {
          const lastDay = today - l;
          res.cards[sub.cards[i].id] = { box: (a >> 4) & 7, lapses: a & 15, due: msOfDay(today + d - 128), last: msOfDay(lastDay) + DAY / 2, reps: 1 };
        }
      }
      const nt = u16();
      for (let i = 0; i < nt; i++) {
        const sc = u8(), ago = u8();
        if (ok && sc !== 255) res.tasks[sub.tasks[i].id] = { score: sc / 2, date: msOfDay(today - ago) + DAY / 2 };
      }
      const ed = u16();
      if (ed) res.examDates[id] = new Date(msOfDay(ed)).toISOString().slice(0, 10);
    }
    const ne = u8();
    for (let i = 0; i < ne; i++) {
      const si = u8(), ago = u16(), sc = u16(), mx = u16();
      res.exams.push({ sid: subjOrder[si], date: msOfDay(today - ago) + DAY / 2, score: sc / 2, max: mx });
    }
    return res;
  }

  const b64url = (bytes) => { let s = ""; bytes.forEach((x) => (s += String.fromCharCode(x))); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
  const fromB64url = (str) => { const s = atob(str.replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(s, (c) => c.charCodeAt(0)); };
  async function streamBytes(bytes, Ctor) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new Ctor("deflate-raw"))).arrayBuffer()); }

  async function makeSyncCode() {
    const raw = packBytes();
    if (window.CompressionStream) { try { return "z" + b64url(await streamBytes(raw, CompressionStream)); } catch {} }
    return "r" + b64url(raw);
  }
  async function readSyncCode(code) {
    code = String(code).trim();
    const m = code.match(/sync=([A-Za-z0-9_-]+)/); if (m) code = m[1];
    const kind = code[0], bytes = fromB64url(code.slice(1));
    if (kind === "z") return unpackBytes(await streamBytes(bytes, DecompressionStream));
    if (kind === "r") return unpackBytes(bytes);
    throw new Error("Kein gültiger Code");
  }
  const appUrl = () => location.origin + location.pathname;

  function mergeState(inc) {
    let cards = 0, tasks = 0, exams = 0;
    for (const [id, st] of Object.entries(inc.cards)) {
      const mine = S.cards[id];
      if (!mine || dayOf(st.last) >= dayOf(mine.last || 0)) {
        if (!mine || mine.box !== st.box || dayOf(mine.due) !== dayOf(st.due)) cards++;
        S.cards[id] = Object.assign({}, st, { reps: Math.max(st.reps, mine?.reps || 0) });
      }
    }
    for (const [id, v] of Object.entries(inc.tasks)) {
      const mine = S.tasks[id];
      if (!mine || dayOf(v.date) >= dayOf(mine.date)) { if (!mine || mine.score !== v.score) tasks++; S.tasks[id] = v; }
    }
    for (const e of inc.exams) {
      if (!S.exams.some((x) => x.sid === e.sid && dayOf(x.date) === dayOf(e.date) && x.score === e.score && x.max === e.max)) { S.exams.push(e); exams++; }
    }
    S.exams.sort((a, b) => a.date - b.date);
    Object.entries(inc.examDates).forEach(([k, v]) => { if (!S.examDates[k]) S.examDates[k] = v; });
    save();
    return { cards, tasks, exams };
  }

  // ---------- Dialog ----------
  function modal(html) {
    closeModal();
    const wrap = document.createElement("div");
    wrap.className = "modal-wrap"; wrap.id = "modal";
    wrap.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><button class="modal-x" aria-label="Schließen">×</button>${html}</div>`;
    wrap.onclick = (e) => { if (e.target === wrap) closeModal(); };
    wrap.querySelector(".modal-x").onclick = closeModal;
    document.body.appendChild(wrap);
    return wrap;
  }
  function closeModal() { const m = $("#modal"); if (m) m.remove(); }
  const isStandalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const isTouch = () => matchMedia("(hover: none)").matches;

  async function openSync() {
    const seen = Object.keys(S.cards).length;
    const code = await makeSyncCode();
    const link = appUrl() + "#sync=" + code;
    const qr = window.QR && link.length <= 2300 ? QR.svg(link) : null;
    const w = modal(`
      <h2 style="margin-top:0">Lernstand übertragen</h2>
      <div class="sync-grid">
        <section>
          <h3>Von diesem Gerät senden</h3>
          <p class="muted small">${seen} Karten bearbeitet · ${Object.keys(S.tasks).length} Aufgaben · ${S.exams.length} Probeklausuren</p>
          ${qr ? `<div class="qr">${qr}</div><p class="small">Mit der <b>Handy-Kamera</b> scannen → Link öffnen → „Zusammenführen“.</p>` : `<p class="small">Der Lernstand ist zu groß für einen QR-Code – nutze „Teilen“ oder „Link kopieren“ und öffne den Link auf dem anderen Gerät.</p>`}
          <div class="row">
            ${navigator.share ? `<button class="btn primary" id="shareSync">Teilen …</button>` : ""}
            <button class="btn" id="copySync">Link kopieren</button>
          </div>
        </section>
        <section>
          <h3>Auf diesem Gerät übernehmen</h3>
          <p class="small muted">Hast du den Link als Text (z. B. per Mail/WhatsApp an dich selbst oder auf dem iPhone aus Safari kopiert)? Hier einfügen:</p>
          <textarea class="notes" id="syncIn" placeholder="Link oder Code einfügen"></textarea>
          <div class="row">${navigator.clipboard && navigator.clipboard.readText ? `<button class="btn" id="pasteSync">Aus Zwischenablage</button>` : ""}<button class="btn primary" id="applySync">Übernehmen</button></div>
          <p class="small muted" id="syncMsg"></p>
        </section>
      </div>
      <p class="small muted" style="margin-bottom:0">Beim Übernehmen wird <b>zusammengeführt</b>: pro Karte gilt der zuletzt gelernte Stand – nichts geht verloren. Die Daten bleiben auf deinen Geräten, es wird nichts hochgeladen.</p>`);
    const copy = async () => {
      try { await navigator.clipboard.writeText(link); w.querySelector("#copySync").textContent = "Kopiert ✓"; }
      catch { prompt("Link kopieren:", link); }
    };
    w.querySelector("#copySync").onclick = copy;
    const sh = w.querySelector("#shareSync");
    if (sh) sh.onclick = () => navigator.share({ title: "Lernstand", text: "Lernstand der Lern-App – auf dem anderen Gerät öffnen:", url: link }).catch(() => {});
    const ps = w.querySelector("#pasteSync");
    if (ps) ps.onclick = async () => { try { w.querySelector("#syncIn").value = await navigator.clipboard.readText(); } catch { w.querySelector("#syncMsg").textContent = "Kein Zugriff auf die Zwischenablage – bitte manuell einfügen."; } };
    w.querySelector("#applySync").onclick = async () => {
      const msg = w.querySelector("#syncMsg");
      try { const inc = await readSyncCode(w.querySelector("#syncIn").value); confirmImport(inc); }
      catch { msg.textContent = "Das ist kein gültiger Lernstand-Link."; }
    };
  }

  function confirmImport(inc, code) {
    const n = Object.keys(inc.cards).length, t = Object.keys(inc.tasks).length;
    const iosBrowser = code && /iPhone|iPad|iPod/.test(navigator.userAgent) && !isStandalone();
    const w = modal(`
      <h2 style="margin-top:0">Lernstand vom anderen Gerät</h2>
      <p>Enthält <b>${n}</b> bearbeitete Karten, <b>${t}</b> Aufgaben-Bewertungen und <b>${inc.exams.length}</b> Probeklausuren.</p>
      ${inc.mismatch.length ? `<p class="small" style="color:var(--bad)">Für ${esc(inc.mismatch.join(", "))} passen die Kartenstände nicht zusammen (unterschiedliche App-Version). Lade die App auf beiden Geräten einmal neu und übertrage dann erneut.</p>` : ""}
      ${iosBrowser ? `<div class="info small" style="margin-bottom:14px"><b>iPhone-Hinweis:</b> Du bist gerade in Safari. Wenn du die App über den Home-Bildschirm nutzt, hat sie einen eigenen Speicher. Tippe dann auf „Code kopieren“, öffne die App über das Icon → ⇄ → „Aus Zwischenablage“ → „Übernehmen“.</div>` : ""}
      <div class="row">
        <button class="btn primary" id="doMerge">Zusammenführen</button>
        ${iosBrowser ? `<button class="btn" id="copyCode">Code kopieren</button>` : ""}
        <button class="btn" id="noMerge">Abbrechen</button>
      </div>`);
    w.querySelector("#noMerge").onclick = closeModal;
    const cc = w.querySelector("#copyCode");
    if (cc) cc.onclick = async () => { try { await navigator.clipboard.writeText(code); cc.textContent = "Kopiert ✓"; } catch { prompt("Code kopieren:", code); } };
    w.querySelector("#doMerge").onclick = () => {
      const r = mergeState(inc);
      modal(`<h2 style="margin-top:0">Übernommen ✓</h2><p>${r.cards} Karten, ${r.tasks} Aufgaben und ${r.exams} Probeklausuren aktualisiert. Beide Geräte sind jetzt auf dem gleichen Stand.</p><div class="row"><button class="btn primary" id="okMerge">Weiter lernen</button></div>`);
      $("#okMerge").onclick = () => { closeModal(); go({ view: "home" }); };
    };
  }

  $("#syncBtn").onclick = () => openSync();

  async function checkIncomingSync() {
    const m = location.hash.match(/^#sync=([A-Za-z0-9_-]+)/);
    if (!m) return;
    history.replaceState(null, "", appUrl());
    try { confirmImport(await readSyncCode(m[1]), m[1]); }
    catch { modal(`<h2 style="margin-top:0">Link ungültig</h2><p>Der Lernstand-Link konnte nicht gelesen werden. Erzeuge auf dem anderen Gerät einen neuen.</p>`); }
  }

  // Erster Start auf einem Touch-Gerät ohne Installation: kurzer Hinweis
  function installHint() {
    if (!isTouch() || isStandalone() || localStorage.getItem("lernapp3_hint")) return;
    localStorage.setItem("lernapp3_hint", "1");
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    modal(`<h2 style="margin-top:0">Als App installieren</h2>
      <p>Damit die Lern-App wie eine normale App startet und auch offline läuft:</p>
      ${ios ? `<ol><li>Unten auf das <b>Teilen-Symbol</b> (Quadrat mit Pfeil) tippen</li><li><b>„Zum Home-Bildschirm“</b> wählen</li><li>Ab jetzt über das neue Icon öffnen</li></ol>`
            : `<ol><li>Oben rechts auf <b>⋮</b> tippen</li><li><b>„App installieren“</b> bzw. „Zum Startbildschirm hinzufügen“</li><li>Ab jetzt über das neue Icon öffnen</li></ol>`}
      <p class="small muted">Lernstand vom Laptop holen: am Laptop oben auf <b>⇄</b> tippen und den QR-Code mit dem Handy scannen.</p>
      <div class="row"><button class="btn primary" id="hintOk">Verstanden</button></div>`);
    $("#hintOk").onclick = closeModal;
  }

  window.addEventListener("hashchange", () => checkIncomingSync());
  render();
  checkIncomingSync().then(() => { if (!$("#modal")) installHint(); });
})();
