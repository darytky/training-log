/* Training Log - UI. Every input is written to localStorage immediately. */
(function () {
  "use strict";
  var TP = window.TP;
  var KEY = "training-log-pwa-v1";
  var S = null;
  var view = "today"; /* not saved: the app always opens on Today */
  var histFilter = "all";
  var histOpen = {};
  var persistOk = true;
  var savedAt = 0;
  var toastTimer = 0;

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function isoOf(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function todayISO() { return isoOf(new Date()); }
  function dayMeta(id) { for (var i = 0; i < TP.DAY_META.length; i++) if (TP.DAY_META[i].id === id) return TP.DAY_META[i]; return TP.DAY_META[0]; }
  function defaultDay() {
    var dow = new Date().getDay();
    if (dow === 1) return "lowerA";
    if (dow === 3 || dow === 2) return "upperA";
    if (dow === 5 || dow === 4) return "lowerB";
    if (dow === 6) return "upperB";
    return "lowerA";
  }
  function nextOccurrence(dayId, fromISO) {
    var p = fromISO.split("-");
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    for (var i = 0; i < 7; i++) {
      d.setDate(d.getDate() + 1);
      if (d.getDay() === dayMeta(dayId).dow) return isoOf(d);
    }
    return fromISO;
  }

  /* ----- storage ----- */
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && o.v === 1 && o.drafts && o.history) return o;
      }
    } catch (e) { persistOk = false; }
    return null;
  }
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(S));
      persistOk = true;
      savedAt = Date.now();
    } catch (e) { persistOk = false; }
    paintSaved();
  }
  function paintSaved() {
    var el = document.getElementById("saved");
    if (!el) return;
    if (!persistOk) { el.textContent = "Not saving! Storage blocked"; el.className = "saved bad"; return; }
    var d = new Date(savedAt || Date.now());
    el.textContent = "Saved " + (d.getHours() % 12 || 12) + ":" + pad(d.getMinutes());
    el.className = "saved";
  }

  /* ----- data helpers ----- */
  function allRows() {
    var rows = [];
    S.history.forEach(function (s) { s.rows.forEach(function (r) { rows.push(r); }); });
    var seen = {};
    rows.forEach(function (r) { seen[r.date + "|" + TP.normExName(r.exercise)] = true; });
    TP.SEED.forEach(function (r) { if (!seen[r.date + "|" + TP.normExName(r.exercise)]) rows.push(r); });
    return rows;
  }
  function allCardio() {
    var out = [], seen = {};
    S.history.forEach(function (s) { seen[s.date] = true; if (s.cardio) out.push({ date: s.date, type: s.cardio.type, min: s.cardio.min }); });
    TP.SEED_CARDIO.forEach(function (c) { if (!seen[c.date]) out.push(c); });
    return out;
  }
  function lastLine(text) { return text ? h("div", { class: "lastline", text: text }) : null; }
  function doneToday(dayId, iso) {
    return S.history.some(function (s) { return s.dayId === dayId && s.date === iso; });
  }
  function planDate(dayId) {
    var t = todayISO();
    if (doneToday(dayId, t)) return nextOccurrence(dayId, t);
    /* this week's slot for that day already passed (weeks run Mon-Sun): plan the next one */
    var wd = new Date().getDay(), dd = dayMeta(dayId).dow;
    if ((dd + 6) % 7 < (wd + 6) % 7) return nextOccurrence(dayId, t);
    return t;
  }
  function rebuild(dayId, iso) { S.drafts[dayId] = TP.freshDraft(dayId, iso, allRows()); }
  /* Program update 12/12: keep every touched draft; adapt set counts, add new lifts, switch default cardio. */
  function migrateDrafts() {
    TP.DAY_META.forEach(function (m) {
      var d = S.drafts[m.id];
      if (!d || !d.touched || !d.ex) return;
      if (d.cardio && (!d.cardio.type || d.cardio.type === "Rower") && String(d.cardio.min || "").trim() === "") d.cardio.type = "StairMaster";
      var fresh = TP.freshDraft(m.id, d.date || planDate(m.id), allRows());
      TP.dayExercises(m.id, d.date || planDate(m.id)).forEach(function (e) {
        var st = d.ex[e.id];
        if (!st) { d.ex[e.id] = fresh.ex[e.id]; return; }
        st.reps = st.reps || []; st.done = st.done || [];
        var n = e.setTargets.length;
        var hasInput = st.reps.some(function (r, i) { return i >= n && String(r).trim() !== ""; });
        if (!hasInput) { st.reps = st.reps.slice(0, n); st.done = st.done.slice(0, n); }
        while (st.reps.length < n) st.reps.push("");
        while (st.done.length < st.reps.length) st.done.push(false);
        /* 12/12 correction: squat weight is 135 on both days; replace an untouched old 115 prefill */
        if ((e.id === "mon-squat" || e.id === "fri-squat") && String(st.w).trim() === "115" && !st.reps.some(function (r) { return String(r).trim() !== ""; })) st.w = fresh.ex[e.id].w;
      });
    });
  }
  function refreshPristine() {
    TP.DAY_META.forEach(function (m) {
      var d = S.drafts[m.id];
      if (!d || !d.touched) rebuild(m.id, planDate(m.id));
    });
  }
  function init() {
    S = load();
    if (!S) S = { v: 1, dayId: defaultDay(), drafts: {}, history: [] };
    if (!dayMeta(S.dayId) || !S.dayId) S.dayId = defaultDay();
    migrateDrafts();
    migrateShiftedDeload();
    refreshPristine();
    TP.DAY_META.forEach(function (m) { ensureDraftEntries(m.id); });
    save();
  }
  function curDraft() { return S.drafts[S.dayId]; }

  /* ----- rest timers: one count-up stopwatch per exercise card (ported from the canvas version) -----
     Stored separately from S under its own key, so saved data, export and history are untouched. */
  var TKEY = "training-log-pwa-timers-v1";
  var T = {};
  var tickHandle = 0;
  function loadTimers() {
    try {
      var o = JSON.parse(localStorage.getItem(TKEY) || "{}");
      if (o && typeof o === "object") T = o;
    } catch (e) { T = {}; }
  }
  function saveTimers() { try { localStorage.setItem(TKEY, JSON.stringify(T)); } catch (e) {} }
  function timerOf(id) { return T[id] || { running: false, elapsed: 0, startedAt: 0 }; }
  function restMs(id) {
    var t = T[id];
    if (!t) return 0;
    return t.running ? t.elapsed + Math.max(0, Date.now() - t.startedAt) : t.elapsed;
  }
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function formatMmSs(ms) {
    var total = Math.max(0, Math.floor(ms / 1000));
    return pad2(Math.floor(total / 60)) + ":" + pad2(total % 60);
  }
  function anyRunning() { for (var k in T) if (T[k] && T[k].running) return true; return false; }
  function paintTimers() {
    var els = document.querySelectorAll(".timer");
    for (var i = 0; i < els.length; i++) {
      var el = els[i], id = el.getAttribute("data-timer"), t = timerOf(id);
      var txt = formatMmSs(restMs(id));
      var time = el.querySelector(".ttime");
      if (time.textContent !== txt) time.textContent = txt;
      var btn = el.querySelector(".tbtn");
      var glyph = t.running ? "||" : ">";
      if (btn.textContent !== glyph) {
        btn.textContent = glyph;
        btn.setAttribute("aria-label", (t.running ? "Pause rest timer" : "Start rest timer"));
      }
      el.className = "timer" + (t.running ? " run" : "");
    }
  }
  function syncTick() {
    if (anyRunning() && !tickHandle) tickHandle = setInterval(paintTimers, 250);
    else if (!anyRunning() && tickHandle) { clearInterval(tickHandle); tickHandle = 0; }
  }
  function toggleRest(id) {
    var t = timerOf(id);
    if (t.running) T[id] = { running: false, elapsed: t.elapsed + Math.max(0, Date.now() - t.startedAt), startedAt: 0 };
    else T[id] = { running: true, elapsed: t.elapsed, startedAt: Date.now() };
    saveTimers(); paintTimers(); syncTick();
  }
  function resetRest(id) {
    T[id] = { running: false, elapsed: 0, startedAt: 0 };
    saveTimers(); paintTimers(); syncTick();
  }
  function timerRow(id, name) {
    var t = timerOf(id);
    return h("div", { class: "timer" + (t.running ? " run" : ""), "data-timer": id }, [
      h("span", { class: "tlabel", text: "Rest" }),
      h("button", { type: "button", class: "tbtn", "aria-label": (t.running ? "Pause rest timer" : "Start rest timer"), text: t.running ? "||" : ">",
        onclick: function () { toggleRest(id); } }),
      h("span", { class: "ttime", "aria-label": name + " rest time", text: formatMmSs(restMs(id)) }),
      h("button", { type: "button", class: "treset", text: "Reset", onclick: function () { resetRest(id); } })
    ]);
  }

  /* ----- tiny DOM helper ----- */
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (k === "class") el.className = attrs[k];
      else if (k === "text") el.textContent = attrs[k];
      else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), attrs[k]);
      else el.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c) el.appendChild(c); });
    return el;
  }
  function toast(msg) {
    var old = document.getElementById("toast");
    if (old) old.remove();
    var t = h("div", { class: "toast", id: "toast", text: msg });
    document.body.appendChild(t);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.remove(); }, 3500);
  }

  /* ----- actions ----- */
  function touch() { curDraft().touched = true; }

  function copyText(text, fallbackBox) {
    function fallback() {
      fallbackBox.value = text;
      fallbackBox.parentNode.hidden = false;
      fallbackBox.focus();
      fallbackBox.select();
      try { fallbackBox.setSelectionRange(0, text.length); } catch (e) {}
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e2) {}
      toast(ok ? "Copied for bot" : "Clipboard blocked: text is selected below, tap Copy");
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { fallbackBox.parentNode.hidden = true; toast("Copied for bot"); }, fallback);
    } else fallback();
  }

  function finishSession() {
    var d = curDraft(), meta = dayMeta(S.dayId);
    var rows = TP.sessionRows(S.dayId, d);
    var cardioMin = TP.parseNum(d.cardio.min);
    if (rows.length === 0 && (cardioMin == null || !meta.cardio)) { toast("Nothing entered yet, so nothing to archive."); return; }
    var dup = S.history.some(function (s) { return s.dayId === S.dayId && s.date === d.date; });
    var msg = "Archive this " + meta.copy + " session (" + d.date + ") and start a new one?" + (dup ? "\n\nThis replaces the session already archived for that day." : "");
    if (!window.confirm(msg)) return;
    var text = TP.buildSummary(d.date, S.dayId, d);
    S.history = S.history.filter(function (s) { return !(s.dayId === S.dayId && s.date === d.date); });
    S.history.push({
      id: Date.now().toString(36), date: d.date, dayId: S.dayId, label: meta.copy, text: text, rows: rows,
      cardio: (meta.cardio && cardioMin != null) ? { type: d.cardio.type, min: String(d.cardio.min).trim() } : null,
      savedAt: Date.now()
    });
    S.history.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : b.savedAt - a.savedAt; });
    rebuild(S.dayId, planDate(S.dayId));
    save();
    render();
    toast("Archived. New session loaded with next weights.");
  }

  /* Create draft entries for lifts that the current date's program has but the draft lacks
     (e.g. back-offs/paused pulls when a Monday draft moves from a deload week to a normal week),
     and pad set rows so every card can render. */
  function ensureDraftEntries(dayId) {
    var d = S.drafts[dayId];
    if (!d) { rebuild(dayId, planDate(dayId)); return; }
    if (!d.ex) d.ex = {};
    var iso = d.date || planDate(dayId), fresh = null;
    TP.dayExercises(dayId, iso).forEach(function (e) {
      var st = d.ex[e.id];
      if (!st) {
        if (!fresh) fresh = TP.freshDraft(dayId, iso, allRows());
        d.ex[e.id] = fresh.ex[e.id];
        return;
      }
      st.reps = st.reps || []; st.done = st.done || [];
      if (st.w == null) st.w = "";
      while (st.reps.length < e.setTargets.length) st.reps.push("");
      while (st.done.length < st.reps.length) st.done.push(false);
    });
  }
  /* 12/13 plan shift: 12/14 is no longer a deload. A touched Monday draft still showing the old
     untouched deload prefill (255, no reps) gets the new prescription; anything he typed stays. */
  function migrateShiftedDeload() {
    var d = S.drafts.lowerA;
    if (!d || !d.touched || !d.ex || !d.ex["mon-deadlift"] || d.date !== "2026-12-14") return;
    var st = d.ex["mon-deadlift"];
    if (String(st.w || "").trim() !== "255") return;
    if ((st.reps || []).some(function (r) { return String(r).trim() !== ""; })) return;
    var fresh = TP.freshDraft("lowerA", d.date, allRows());
    d.ex["mon-deadlift"] = fresh.ex["mon-deadlift"];
  }
  function setDate(v) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return;
    var d = curDraft();
    if (d.touched) { d.date = v; ensureDraftEntries(S.dayId); save(); render(); }
    else { rebuild(S.dayId, v); save(); render(); }
  }

  /* ----- render ----- */
  function render() {
    var app = document.getElementById("app");
    var scroll = window.scrollY;
    app.textContent = "";
    ensureDraftEntries(S.dayId);
    var meta = dayMeta(S.dayId), d = curDraft();
    var exs = TP.dayExercises(S.dayId, d.date);

    app.appendChild(h("header", null, [
      h("h1", { text: "Training Log" }),
      h("div", { class: "saved", id: "saved" })
    ]));

    var tabs = h("div", { class: "tabs" });
    TP.DAY_META.forEach(function (m) {
      tabs.appendChild(h("button", {
        class: "tab" + (m.id === S.dayId ? " on" : ""), type: "button",
        onclick: function () {
          S.dayId = m.id;
          var dd = S.drafts[m.id];
          if (!dd.touched) rebuild(m.id, planDate(m.id));
          save(); render(); window.scrollTo(0, 0);
        }
      }, [document.createTextNode(m.short), h("small", { text: m.title.split(" · ")[0] })]));
    });
    app.appendChild(viewTabs());
    if (view === "history") {
      renderHistory(app);
      app.appendChild(backupBlock());
      paintSaved();
      window.scrollTo(0, scroll);
      return;
    }

    app.appendChild(tabs);

    var dateIn = h("input", { type: "date", value: d.date, "aria-label": "Session date" });
    dateIn.addEventListener("change", function () { setDate(dateIn.value); });
    app.appendChild(h("div", { class: "dayhead" }, [h("h2", { text: meta.title }), dateIn]));

    exs.forEach(function (e) { app.appendChild(exCard(e, d)); });
    if (meta.cardio) app.appendChild(cardioCard(d));

    var fb = h("textarea", { readonly: "readonly", "aria-label": "Export text" });
    var fbWrap = h("div", { class: "card" }, [h("p", { class: "muted", text: "Select and copy this text:" }), fb]);
    fbWrap.hidden = true;

    app.appendChild(h("div", { class: "actions" }, [
      h("button", { class: "btn pri", type: "button", text: "Copy for bot", onclick: function () { copyText(TP.buildSummary(d.date, S.dayId, d), fb); } }),
      fbWrap,
      h("button", { class: "btn", type: "button", text: "Finish / new session", onclick: finishSession })
    ]));

    var g = h("div", { class: "body" });
    TP.dayGuidance(S.dayId, d.date).forEach(function (l) { g.appendChild(h("p", { text: l })); });
    app.appendChild(h("details", null, [h("summary", { text: "Guidance" }), g]));

    app.appendChild(backupBlock());
    paintSaved();
    window.scrollTo(0, scroll);
  }

  function exCard(e, d) {
    var st = d.ex[e.id];
    var w = h("input", { type: "text", inputmode: "decimal", value: st.w, placeholder: "lb", "aria-label": e.name + " weight", autocomplete: "off" });
    w.addEventListener("input", function () { st.w = w.value; touch(); save(); });
    var card = h("div", { class: "card", "data-ex": e.id }, [
      h("div", { class: "chead" }, [
        h("div", null, [h("div", { class: "cname", text: e.name }), h("div", { class: "cscheme", text: e.scheme })]),
        h("div", { class: "wbox" }, [w, h("span", { text: "lb" })])
      ])
    ]);
    var ll = lastLine(TP.lastSessionLine(allRows(), e.name, d.date));
    if (ll) card.appendChild(ll);
    card.appendChild(timerRow(e.id, e.name));
    e.setTargets.forEach(function (target, i) {
      var reps = h("input", { type: "text", inputmode: "numeric", value: st.reps[i] || "", placeholder: target, "aria-label": e.name + " set " + (i + 1) + " reps", autocomplete: "off", id: "rep-" + e.id + "-" + i });
      var chk = h("button", { type: "button", class: "chk" + (st.done[i] ? " on" : ""), "aria-label": "Set " + (i + 1) + " done", "aria-pressed": st.done[i] ? "true" : "false", text: "✓" });
      reps.addEventListener("input", function () { st.reps[i] = reps.value; touch(); save(); });
      chk.addEventListener("click", function () {
        st.done[i] = !st.done[i];
        if (st.done[i] && String(st.reps[i] || "").trim() === "") {
          var m = String(target).replace(/[–—]/g, "-").split("-");
          var top = (m[m.length - 1] || "").replace(/[^0-9]/g, "");
          if (top) { st.reps[i] = top; reps.value = top; }
        }
        chk.className = "chk" + (st.done[i] ? " on" : "");
        chk.setAttribute("aria-pressed", st.done[i] ? "true" : "false");
        touch(); save();
      });
      card.appendChild(h("div", { class: "set" }, [h("div", { class: "slabel", text: (e.rowLabel ? e.rowLabel + " " : "Set ") + (e.setTargets.length > 1 || !e.rowLabel ? (i + 1) : "") }), reps, chk]));
    });
    return card;
  }

  function cardioCard(d) {
    var sel = h("select", { "aria-label": "Cardio type" }, ["StairMaster", "Rower", "Other"].map(function (t) { var o = h("option", { value: t, text: t }); if (d.cardio.type === t) o.selected = true; return o; }));
    var min = h("input", { type: "text", inputmode: "numeric", value: d.cardio.min, placeholder: "minutes", "aria-label": "Cardio minutes", autocomplete: "off" });
    sel.addEventListener("change", function () { d.cardio.type = sel.value; touch(); save(); });
    min.addEventListener("input", function () { d.cardio.min = min.value; touch(); save(); });
    return h("div", { class: "card cardio", "data-ex": "cardio" }, [h("div", { class: "chead" }, [h("div", { class: "cname", text: "Cardio" })]), lastLine(TP.lastCardioLine(allCardio(), d.date)), h("div", { class: "row" }, [sel, min])]);
  }

  function viewTabs() {
    var wrap = h("div", { class: "vtabs", role: "tablist" });
    [["today", "Today"], ["history", "History"]].forEach(function (v) {
      wrap.appendChild(h("button", {
        class: "vtab" + (view === v[0] ? " on" : ""), type: "button", role: "tab", "aria-selected": view === v[0] ? "true" : "false", text: v[1],
        onclick: function () { if (view !== v[0]) { view = v[0]; render(); window.scrollTo(0, 0); } }
      }));
    });
    return wrap;
  }

  /* ----- history tab ----- */
  var DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function utcOf(iso) { var p = iso.split("-"); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); }
  function isoUtc(d) { return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()); }
  function mondayOf(iso) { var d = utcOf(iso); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return isoUtc(d); }
  function dayFromDate(iso, rows) {
    var dow = utcOf(iso).getUTCDay();
    if (dow === 1) return "lowerA";
    if (dow === 5) return "lowerB";
    if (dow === 6) return "upperB";
    if (dow === 3) return "upperA";
    /* moved session (e.g. Upper A done Tue 12/8): decide by what was lifted */
    var names = rows.map(function (r) { return TP.normExName(r.exercise); }).join("|");
    if (/deadlift|squat|nordic/.test(names)) return /speed/.test(names) ? "lowerB" : "lowerA";
    if (/preacher|reverse fly|lateral/.test(names)) return "upperB";
    return "upperA";
  }
  function dayLabel(dayId) { var m = dayMeta(dayId); return m.title.split(" · ")[0]; }
  function displayName(name) {
    var n = TP.normExName(name);
    if (n === "ghd sit-ups") return "GHD / abs";
    var out = String(name).replace(/^DB /, "").replace(/^Barbell /, "");
    return out.charAt(0).toUpperCase() + out.slice(1);
  }
  function repsText(r) {
    var t = String(r.reps == null ? "" : r.reps).trim();
    if (t === "") return "";
    if (t.indexOf("/") !== -1) return t.split("/").map(function (x) { return x.trim(); }).filter(Boolean).join("/");
    var n = r.sets > 1 ? r.sets : 1, o = [];
    for (var i = 0; i < n; i++) o.push(t);
    return o.join("/");
  }
  /* All sessions, newest first: archived (S.history) + seeded, merged by date and day; archived wins. */
  function allSessions() {
    var out = [], taken = {};
    S.history.forEach(function (s) {
      taken[s.date + "|" + s.dayId] = true;
      out.push({ key: "a|" + s.id, date: s.date, dayId: s.dayId, rows: s.rows || [], cardio: s.cardio ? { type: s.cardio.type, min: s.cardio.min } : null, archived: s });
    });
    var byDate = {};
    TP.SEED.forEach(function (r) { (byDate[r.date] = byDate[r.date] || []).push(r); });
    TP.SEED_CARDIO.forEach(function (c) { byDate[c.date] = byDate[c.date] || []; });
    Object.keys(byDate).forEach(function (date) {
      var rows = byDate[date], dayId = dayFromDate(date, rows);
      if (taken[date + "|" + dayId]) return;
      var c = null;
      TP.SEED_CARDIO.forEach(function (x) { if (x.date === date) c = { type: x.type, min: x.minutes }; });
      out.push({ key: "s|" + date, date: date, dayId: dayId, rows: rows, cardio: c, archived: null });
    });
    out.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
    return out;
  }
  function sessionCopyText(se) {
    if (se.archived) return se.archived.text;
    var parts = se.rows.map(function (r) {
      var chunk = displayName(r.exercise);
      var w = String(r.weight == null ? "" : r.weight).trim();
      if (w !== "") chunk += " " + w + " lb";
      var rp = repsText(r);
      if (rp) chunk += " " + rp;
      return chunk;
    });
    if (se.cardio && TP.parseNum(se.cardio.min) != null) parts.push("Cardio " + (se.cardio.type || "Cardio") + " " + se.cardio.min + " min");
    return se.date + " " + dayMeta(se.dayId).copy + ": " + (parts.length ? parts.join("; ") : "no sets entered");
  }
  function renderHistory(app) {
    var chips = h("div", { class: "chips" });
    [["all", "All"], ["lowerA", "Mon"], ["upperA", "Wed"], ["lowerB", "Fri"], ["upperB", "Sat"]].forEach(function (c) {
      chips.appendChild(h("button", { type: "button", class: "chip" + (histFilter === c[0] ? " on" : ""), text: c[1],
        onclick: function () { histFilter = c[0]; render(); } }));
    });
    app.appendChild(chips);
    var list = allSessions().filter(function (se) { return histFilter === "all" || se.dayId === histFilter; });
    if (!list.length) { app.appendChild(h("p", { class: "muted hempty", text: "No sessions yet." })); return; }
    var week = null;
    list.forEach(function (se) {
      var wk = mondayOf(se.date);
      if (wk !== week) {
        week = wk;
        var md = utcOf(wk);
        app.appendChild(h("div", { class: "hweek", text: "Week of " + MON[md.getUTCMonth()] + " " + md.getUTCDate() }));
      }
      app.appendChild(sessionCard(se));
    });
  }
  function sessionCard(se) {
    var d = utcOf(se.date);
    var n = se.rows.length;
    var title = DOW[d.getUTCDay()] + " " + (d.getUTCMonth() + 1) + "/" + d.getUTCDate() + " · " + dayLabel(se.dayId) + " · " + n + (n === 1 ? " lift" : " lifts");
    var body = h("div", { class: "hbody" });
    se.rows.forEach(function (r) {
      var w = String(r.weight == null ? "" : r.weight).trim();
      var rp = repsText(r);
      var right = h("div", { class: "hright" });
      if (w !== "") right.appendChild(h("span", { class: "hw", text: w }));
      if (w !== "" && rp) right.appendChild(h("span", { class: "hsep", text: " · " }));
      if (rp) right.appendChild(h("span", { class: "hr", text: rp }));
      if (w === "" && !rp) right.appendChild(h("span", { class: "hr", text: "–" }));
      body.appendChild(h("div", { class: "hrow" }, [h("div", { class: "hname", text: displayName(r.exercise) }), right]));
    });
    if (se.cardio && TP.parseNum(se.cardio.min) != null && TP.parseNum(se.cardio.min) > 0) {
      body.appendChild(h("div", { class: "hrow" }, [h("div", { class: "hname", text: "Cardio · " + (se.cardio.type || "") }), h("div", { class: "hright" }, [h("span", { class: "hw", text: String(se.cardio.min) }), h("span", { class: "hr", text: " min" })])]));
    }
    var fb = h("textarea", { readonly: "readonly" });
    var wrap = h("div", null, [fb]); wrap.hidden = true;
    var btns = [h("button", { class: "btn sm", type: "button", text: "Copy", onclick: function () { copyText(sessionCopyText(se), fb); } })];
    if (se.archived) btns.push(h("button", { class: "btn sm danger", type: "button", text: "Delete", onclick: function () {
      if (!window.confirm("Delete this archived session (" + se.archived.date + " " + se.archived.label + ")? This cannot be undone.")) return;
      S.history = S.history.filter(function (x) { return x.id !== se.archived.id; });
      refreshPristine(); save(); render();
    } }));
    body.appendChild(h("div", { class: "hbtns" }, btns));
    body.appendChild(wrap);
    var det = h("details", { class: "hcard", "data-session": se.date + "|" + se.dayId }, [h("summary", { text: title }), body]);
    if (histOpen[se.key]) det.open = true;
    det.addEventListener("toggle", function () { histOpen[se.key] = det.open; });
    return det;
  }

  function backupBlock() {
    var ta = h("textarea", { placeholder: "Paste backup JSON here to restore", "aria-label": "Backup JSON" });
    var body = h("div", { class: "body" }, [
      h("p", { text: "All data stays on this phone. A backup is optional." }),
      h("div", { class: "actions" }, [
        h("button", { class: "btn sm", type: "button", text: "Show backup JSON", onclick: function () { ta.value = JSON.stringify(S); ta.focus(); ta.select(); } }),
        h("button", { class: "btn sm", type: "button", text: "Copy backup JSON", onclick: function () {
          var t = JSON.stringify(S);
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { toast("Backup copied"); }, function () { ta.value = t; ta.select(); toast("Select and copy the text"); });
          else { ta.value = t; ta.select(); toast("Select and copy the text"); }
        } }),
        ta,
        h("button", { class: "btn sm danger", type: "button", text: "Restore from pasted JSON", onclick: function () {
          var o;
          try { o = JSON.parse(ta.value); } catch (e) { toast("That is not valid JSON."); return; }
          if (!o || o.v !== 1 || !o.drafts || !o.history || !o.dayId) { toast("That is not a Training Log backup."); return; }
          if (!window.confirm("Replace everything saved on this phone with this backup?")) return;
          S = o; refreshPristine(); save(); render(); toast("Backup restored");
        } })
      ])
    ]);
    return h("details", { id: "backup" }, [h("summary", { text: "Backup" }), body]);
  }

  /* ----- boot ----- */
  init();
  loadTimers();
  render();
  syncTick();
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") paintTimers(); });
  window.addEventListener("pageshow", paintTimers);
  window.addEventListener("focus", paintTimers);
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") {
      var before = JSON.stringify(S.drafts);
      refreshPristine();
      if (JSON.stringify(S.drafts) !== before) { save(); render(); }
    } else save();
  });
  window.addEventListener("pagehide", save);
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
  if ("serviceWorker" in navigator) {
    var hadController = !!navigator.serviceWorker.controller, reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", function () {
      if (!hadController || reloaded) return;
      reloaded = true; window.location.reload();
    });
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(function (r) {
        document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") r.update().catch(function () {}); });
      }).catch(function () {});
    });
  }
  window.__TP_STATE = function () { return S; };
})();
