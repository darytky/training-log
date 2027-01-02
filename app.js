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
        /* replace an untouched old 115/135/145/155 squat prefill when the planned weight updates */
        if ((e.id === "mon-squat" || e.id === "fri-squat") && ["115", "135", "145", "155"].indexOf(String(st.w).trim()) !== -1 && !st.reps.some(function (r) { return String(r).trim() !== ""; })) st.w = fresh.ex[e.id].w;
      });
    });
  }
  /* Any typed reps, ticked sets, typed weight or cardio minutes count as entered, even if touched was never set. */
  function draftHasInput(d) {
    if (!d) return false;
    if (d.touched) return true;
    if (d.cardio && String(d.cardio.min || "").trim() !== "") return true;
    var ex = d.ex || {};
    return Object.keys(ex).some(function (k) {
      var st = ex[k] || {};
      return (st.reps || []).some(function (r) { return String(r == null ? "" : r).trim() !== ""; }) || (st.done || []).some(Boolean);
    });
  }
  function refreshPristine() {
    TP.DAY_META.forEach(function (m) {
      var d = S.drafts[m.id];
      if (draftHasInput(d)) return;
      /* keep the existing object when the fresh plan is identical, so on-screen inputs stay bound to it */
      if (d) {
        var fresh = TP.freshDraft(m.id, planDate(m.id), allRows());
        if (JSON.stringify(fresh) === JSON.stringify(d)) return;
      }
      rebuild(m.id, planDate(m.id));
    });
  }
  /* 12/23 Upper A: a saved draft can keep reverse fly 100 and pullover 110 even when no reps were entered. */
  function migrateUpperADec23() {
    var d = S.drafts.upperA;
    if (!d || !d.ex) return;
    function emptyReps(st) {
      return !(st.reps || []).some(function (r) { return String(r == null ? "" : r).trim() !== ""; });
    }
    var rf = d.ex["wed-reverse-fly"];
    if (rf && String(rf.w || "").trim() === "100" && emptyReps(rf)) rf.w = "90";
    var po = d.ex["wed-pullover"];
    if (po && String(po.w || "").trim() === "110" && emptyReps(po)) po.w = "130";
  }
  /* 12/25: machine lateral stack has 55 and 66, not 50 or 60. Logged 50/60 on that machine were 55/66. */
  function migrateMachineLateralStack() {
    function fixW(w) {
      var s = String(w == null ? "" : w).trim();
      if (s === "50") return "55";
      if (s === "60") return "66";
      return null;
    }
    function isMachineLat(name) {
      return String(name || "").toLowerCase().indexOf("machine lateral") !== -1;
    }
    (S.history || []).forEach(function (s) {
      (s.rows || []).forEach(function (r) {
        if (!isMachineLat(r.exercise)) return;
        var n = fixW(r.weight);
        if (n) r.weight = n;
      });
    });
    ["wed-machine-lateral", "fri-machine-lateral", "mon-machine-lateral"].forEach(function (id) {
      Object.keys(S.drafts || {}).forEach(function (day) {
        var d = S.drafts[day];
        if (!d || !d.ex || !d.ex[id]) return;
        var n = fixW(d.ex[id].w);
        if (n) d.ex[id].w = n;
      });
    });
  }
  /* 12/25: Friday machine laterals go to 77 after all 15s on the lower day. Wednesday stays 66 because those sets come after two inclines. */
  function migrateMachineLateralSplit() {
    function emptyReps(st) {
      return !(st.reps || []).some(function (r) { return String(r == null ? "" : r).trim() !== ""; });
    }
    var fri = S.drafts && S.drafts.lowerB;
    if (fri && fri.ex && fri.ex["fri-machine-lateral"] && emptyReps(fri.ex["fri-machine-lateral"])) {
      var fw = String(fri.ex["fri-machine-lateral"].w || "").trim();
      if (fw === "66" || fw === "75" || fw === "60" || fw === "") fri.ex["fri-machine-lateral"].w = "77";
    }
    /* 12/30: Wednesday laterals are now 77 (upper days go heavy), so this no longer pulls a 77 draft back to 66. */
    var wed = S.drafts && S.drafts.upperA;
    if (wed && wed.ex && wed.ex["wed-machine-lateral"] && emptyReps(wed.ex["wed-machine-lateral"])) {
      var ww = String(wed.ex["wed-machine-lateral"].w || "").trim();
      if (ww === "75" || ww === "60") wed.ex["wed-machine-lateral"].w = "66";
    }
  }
  /* 12/26 Upper B, once: put the right weights on a saved draft for lifts with no reps entered. */
  function migrateUpperBDec26() {
    if (S.fixUpperBDec26) return;
    S.fixUpperBDec26 = true;
    var d = S.drafts && S.drafts.upperB;
    if (!d || !d.ex || String(d.date) > "2026-12-26") return;
    var want = { "sat-incline-machine": "75", "sat-incline-db2": "65", "sat-cable-lateral": "22", "sat-pullover": "150", "sat-db-curl": "35", "rehab-forearm": "25" };
    Object.keys(want).forEach(function (id) {
      var st = d.ex[id];
      if (!st) return;
      if ((st.reps || []).some(function (r) { return String(r == null ? "" : r).trim() !== ""; }) || (st.done || []).some(Boolean)) return;
      st.w = want[id];
    });
  }
  /* 12/26 Upper B log: cable lateral card was machine laterals at 88, DB curl card was preacher curls at 50.
     Clock was left running, so 2:10 is not the session length; Danny said about 1:30. */
  /* 12/28 Lower A: a saved Monday draft can keep last week's prefills even when no reps were entered. */
  function migrateLowerADec28() {
    var d = S.drafts && S.drafts.lowerA;
    if (!d || !d.ex || String(d.date || "") !== "2026-12-28") return;
    var want = {
      "mon-deadlift": "345",
      "mon-dl-backoff": "310",
      "mon-squat": "175",
      "mon-nordics": "15",
      "mon-cable-lateral": "22",
      "mon-preacher-curl": "90",
      "rehab-calf": "100",
      "rehab-forearm": "25"
    };
    Object.keys(want).forEach(function (id) {
      var st = d.ex[id];
      if (!st) return;
      if ((st.reps || []).some(function (r) { return String(r == null ? "" : r).trim() !== ""; }) || (st.done || []).some(Boolean)) return;
      st.w = want[id];
    });
  }
  function migrateUpperBDec26Log() {
    (S.history || []).forEach(function (s) {
      if (String(s.date) !== "2026-12-26") return;
      (s.rows || []).forEach(function (r) {
        var n = String(r.exercise || "").toLowerCase();
        var w = String(r.weight == null ? "" : r.weight).trim();
        if (n.indexOf("cable lateral") !== -1) r.exercise = "Machine lateral raise";
        if (n === "db curl" || n === "dumbbell curl") r.exercise = "Preacher curl";
        if (n.indexOf("pullover") !== -1 && (w === "160" || w === "150" || w === "140" || w.indexOf("/") !== -1)) r.weight = "120";
      });
      if (typeof s.durationMs === "number" && s.durationMs >= 2 * 60 * 60 * 1000) s.durationMs = 90 * 60 * 1000;
      if (typeof s.text === "string") {
        s.text = s.text
          .replace(/Cable lateral raise/g, "Machine lateral raise")
          .replace(/DB curl/g, "Preacher curl")
          .replace(/Session 2:10/g, "Session 1:30");
      }
    });
  }
  /* 12/28: Monday and Saturday lateral raises are now machine lateral raises. A saved draft whose lateral card has no reps
     picks up the machine prescription. Cards with reps entered, and every other card, stay as they are. */
  function migrateLateralsToMachineDec28() {
    [["lowerA", "mon-cable-lateral"], ["upperB", "sat-cable-lateral"]].forEach(function (pair) {
      var d = S.drafts && S.drafts[pair[0]];
      if (!d || !d.ex) return;
      var st = d.ex[pair[1]];
      if (!st) return;
      if ((st.reps || []).some(function (r) { return String(r == null ? "" : r).trim() !== ""; }) || (st.done || []).some(Boolean)) return;
      var fresh = TP.freshDraft(pair[0], d.date || planDate(pair[0]), allRows());
      if (fresh.ex[pair[1]] && String(fresh.ex[pair[1]].w || "").trim() !== "") st.w = fresh.ex[pair[1]].w;
    });
  }
  /* 12/30 Upper A: a saved Wednesday draft can keep last week's prefills even when no reps were entered.
     Incline DB is 75 today, and pullover is 120 after the 12/26 note that earlier pullover reps were not complete. */
  function migrateUpperADec30() {
    var d = S.drafts && S.drafts.upperA;
    if (!d || !d.ex) return;
    var date = String(d.date || "");
    if (date && (date < "2026-12-24" || date > "2026-12-30")) return;
    var want = {
      "wed-incline-press": "75",
      "wed-incline-machine": "65",
      "wed-reverse-fly": "90",
      "wed-pullover": "120",
      "rehab-forearm": "25"
    };
    Object.keys(want).forEach(function (id) {
      var st = d.ex[id];
      if (!st) return;
      if ((st.reps || []).some(function (r) { return String(r == null ? "" : r).trim() !== ""; }) || (st.done || []).some(Boolean)) return;
      st.w = want[id];
    });
  }
  /* 12/30: upper-day laterals (Wednesday and Saturday) become 3×8–10 at 77 with a last-set drop set.
     A saved Wednesday or Saturday draft whose lateral card has no reps entered picks up the new set count and weight 77.
     Cards with reps entered, and every other card, stay as they are. Runs once, so later progression is not reset. */
  function migrateUpperLateralsDec30() {
    if (S.fixUpperLateralsDec30) return;
    S.fixUpperLateralsDec30 = true;
    [["upperA", "wed-machine-lateral"], ["upperB", "sat-cable-lateral"]].forEach(function (pair) {
      var d = S.drafts && S.drafts[pair[0]];
      if (!d || !d.ex) return;
      var st = d.ex[pair[1]];
      if (!st) return;
      if ((st.reps || []).some(function (r) { return String(r == null ? "" : r).trim() !== ""; }) || (st.done || []).some(Boolean)) return;
      var fresh = TP.freshDraft(pair[0], d.date || planDate(pair[0]), allRows());
      var f = fresh.ex[pair[1]];
      if (!f) return;
      st.w = String(f.w || "").trim() !== "" ? f.w : "77";
      st.reps = f.reps.slice();
      st.done = f.done.slice();
    });
  }
  /* 1/2 Upper B: a saved Saturday draft can keep last week's prefills even when no reps were entered.
     Incline DB is 70 after 65 for 12s on 12/26, and pullover is 140 after 120 for 12s on 12/30. */
  function migrateUpperBJan2() {
    var d = S.drafts && S.drafts.upperB;
    if (!d || !d.ex) return;
    var date = String(d.date || "");
    if (date && (date < "2026-12-26" || date > "2027-01-02")) return;
    var want = {
      "sat-incline-db2": "70",
      "sat-incline-machine": "75",
      "sat-cable-lateral": "77",
      "sat-pullover": "140",
      "sat-db-curl": "35",
      "rehab-forearm": "25"
    };
    Object.keys(want).forEach(function (id) {
      var st = d.ex[id];
      if (!st) return;
      if ((st.reps || []).some(function (r) { return String(r == null ? "" : r).trim() !== ""; }) || (st.done || []).some(Boolean)) return;
      st.w = want[id];
      if (id === "sat-cable-lateral") {
        st.reps = ["", "", ""];
        st.done = [false, false, false];
      }
    });
  }
  /* 1/1 Lower B: a saved Friday draft can keep the prefill from before Monday's nordics (15 lb assist) even when no reps were entered. */
  function migrateLowerBJan1() {
    var d = S.drafts && S.drafts.lowerB;
    if (!d || !d.ex) return;
    var date = String(d.date || "");
    if (date && (date < "2026-12-26" || date > "2027-01-01")) return;
    var want = {
      "fri-deadlift": "240",
      "fri-squat": "175",
      "fri-nordics": "10",
      "fri-machine-lateral": "77",
      "rehab-calf": "100",
      "rehab-forearm": "25"
    };
    Object.keys(want).forEach(function (id) {
      var st = d.ex[id];
      if (!st) return;
      if ((st.reps || []).some(function (r) { return String(r == null ? "" : r).trim() !== ""; }) || (st.done || []).some(Boolean)) return;
      st.w = want[id];
    });
  }
  function init() {
    S = load();
    if (!S) S = { v: 1, dayId: defaultDay(), drafts: {}, history: [] };
    if (!dayMeta(S.dayId) || !S.dayId) S.dayId = defaultDay();
    migrateDrafts();
    migrateShiftedDeload();
    migrateUpperADec23();
    migrateMachineLateralStack();
    migrateMachineLateralSplit();
    migrateUpperBDec26();
    migrateUpperBDec26Log();
    migrateLowerADec28();
    migrateLateralsToMachineDec28();
    migrateUpperADec30();
    migrateUpperLateralsDec30();
    migrateLowerBJan1();
    migrateUpperBJan2();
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
  function clockRunning() { for (var k in CLK) if (CLK[k] && CLK[k].running) return true; return false; }
  function syncTick() {
    if ((anyRunning() || clockRunning()) && !tickHandle) tickHandle = setInterval(function () { paintTimers(); paintClock(); }, 250);
    else if (!(anyRunning() || clockRunning()) && tickHandle) { clearInterval(tickHandle); tickHandle = 0; }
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


  /* ----- workout clock, morning weight (stored separately from S) ----- */
  var CKEY = "training-log-pwa-clock-v1";
  var WKEY = "training-log-pwa-weights-v1";
  var CLK = {};
  var WTS = {};
  var SEED_WEIGHTS = [
    { date: "2026-11-22", w: 195 }, { date: "2026-11-28", w: 195 }, { date: "2026-11-29", w: 193.7 },
    { date: "2026-12-01", w: 193.1 }, { date: "2026-12-02", w: 193.1 }
  ];
  function loadExtra() {
    try { var o = JSON.parse(localStorage.getItem(CKEY) || "{}"); if (o && typeof o === "object") CLK = o; } catch (e) { CLK = {}; }
    try { var w = JSON.parse(localStorage.getItem(WKEY) || "{}"); if (w && typeof w === "object") WTS = w; } catch (e) { WTS = {}; }
  }
  function saveClock() { try { localStorage.setItem(CKEY, JSON.stringify(CLK)); } catch (e) {} }
  function saveWeights() { try { localStorage.setItem(WKEY, JSON.stringify(WTS)); } catch (e) {} }
  function clockKey() { var d = curDraft(); return S.dayId + "|" + (d && d.date ? d.date : ""); }
  function clockOf(k) { return CLK[k] || { running: false, elapsed: 0, startedAt: 0, used: false }; }
  function clockMs(k) { var t = CLK[k]; if (!t) return 0; return t.running ? t.elapsed + Math.max(0, Date.now() - t.startedAt) : t.elapsed; }
  function fmtClock(ms) {
    var total = Math.max(0, Math.floor(ms / 1000));
    var hh = Math.floor(total / 3600), mm = Math.floor((total % 3600) / 60), ss = total % 60;
    return hh > 0 ? hh + ":" + pad2(mm) + ":" + pad2(ss) : pad2(mm) + ":" + pad2(ss);
  }
  function fmtDur(ms) { /* H:MM */
    var mins = Math.floor(Math.max(0, ms) / 60000);
    return Math.floor(mins / 60) + ":" + pad2(mins % 60);
  }
  var AMBER_MS = 75 * 60000;
  function clockStart(k) { var t = clockOf(k); if (t.running) return; CLK[k] = { running: true, elapsed: t.elapsed, startedAt: Date.now(), used: true }; saveClock(); paintClock(); syncTick(); }
  function clockPause(k) { var t = clockOf(k); if (!t.running) return; CLK[k] = { running: false, elapsed: t.elapsed + Math.max(0, Date.now() - t.startedAt), startedAt: 0, used: true }; saveClock(); paintClock(); syncTick(); }
  function clockReset(k) { delete CLK[k]; saveClock(); paintClock(); syncTick(); }
  function autoStartClock() {
    var k = clockKey(), t = clockOf(k);
    if (!t.used) clockStart(k);
  }
  function paintClock() {
    var el = document.getElementById("wclock");
    if (!el) return;
    var k = clockKey(), t = clockOf(k), ms = clockMs(k);
    var time = el.querySelector(".ctime");
    time.textContent = fmtClock(ms);
    el.className = "wclock" + (t.running ? " run" : "") + (ms > AMBER_MS ? " amber" : "");
    var btn = el.querySelector(".cbtn");
    btn.textContent = t.running ? "||" : ">";
    btn.setAttribute("aria-label", t.running ? "Pause workout clock" : "Start workout clock");
  }
  function clockRow() {
    var k = clockKey();
    var row = h("div", { class: "wclock", id: "wclock" }, [
      h("span", { class: "clabel", text: "Session" }),
      h("button", { type: "button", class: "tbtn cbtn", "aria-label": "Start workout clock", text: ">", onclick: function () {
        var t = clockOf(k); if (t.running) clockPause(k); else clockStart(k);
      } }),
      h("span", { class: "ctime", "aria-label": "Workout clock", text: "00:00" }),
      h("button", { type: "button", class: "treset", text: "Reset", onclick: function () { clockReset(k); } })
    ]);
    return row;
  }
  function weightFor(date) { var v = WTS[date]; return v == null ? "" : String(v); }
  /* All weigh-ins: seeded + saved (saved wins); a saved null marks a deleted seed. Ascending by date. */
  function allWeights() {
    var byDate = {};
    SEED_WEIGHTS.forEach(function (s) { byDate[s.date] = s.w; });
    Object.keys(WTS).forEach(function (d) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
      if (WTS[d] === null) { delete byDate[d]; return; }
      var n = TP.parseNum(WTS[d]);
      if (n != null) byDate[d] = n;
    });
    return Object.keys(byDate).sort().map(function (d) { return { date: d, value: byDate[d] }; });
  }
  function addDaysISO(iso, n) { var d = utcOf(iso); d.setUTCDate(d.getUTCDate() + n); return isoUtc(d); }
  /* Mean of weigh-ins dated in [end-6, end]; null if none. */
  function avgWindow(list, end) {
    var start = addDaysISO(end, -6), xs = list.filter(function (p) { return p.date >= start && p.date <= end; });
    if (!xs.length) return null;
    return xs.reduce(function (a, p) { return a + p.value; }, 0) / xs.length;
  }
  function r1(n) { return (Math.round(n * 10) / 10).toFixed(1); }
  function fmtSigned(n) { var v = Math.round(n * 10) / 10; return (v < 0 ? "\u2212" : v > 0 ? "+" : "") + Math.abs(v).toFixed(1); }
  var wEntryDate = null; /* Weight tab entry date; defaults to today each time the tab opens */
  /* Export = existing summary plus optional extra lines; nothing else changes. */
  function exportText(date, dayId, d) {
    var text = TP.buildSummary(date, dayId, d);
    var k = dayId + "|" + d.date;
    var t = clockOf(k);
    if (t.used || t.elapsed > 0) text += "\nSession " + fmtDur(clockMs(k));
    var w = weightFor(d.date).trim();
    if (w !== "" && TP.parseNum(w) != null) text += "\nWeight " + w + " lb";
    return text;
  }
  function clearRestTimers() { T = {}; saveTimers(); paintTimers(); syncTick(); }

  /* ----- charts (inline SVG, no library) ----- */
  var SVGNS = "http://www.w3.org/2000/svg";
  function svgEl(tag, attrs, text) {
    var el = document.createElementNS(SVGNS, tag);
    if (attrs) for (var k in attrs) el.setAttribute(k, attrs[k]);
    if (text != null) el.textContent = text;
    return el;
  }
  function mdOf(iso) { var d = utcOf(iso); return (d.getUTCMonth() + 1) + "/" + d.getUTCDate(); }
  /* points: [{date, value, tip}] sorted by date */
  function lineChart(points, opts) {
    var W = 340, H = 150, L = 36, R = 12, Tp = 12, B = 24;
    opts = opts || {};
    var svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, class: "chart", role: "img" });
    if (!points.length) { svg.appendChild(svgEl("text", { x: W / 2, y: H / 2, "text-anchor": "middle", class: "cax" }, "No data yet")); return svg; }
    var xs = points.map(function (p) { return utcOf(p.date).getTime(); });
    var ys = points.map(function (p) { return p.value; });
    var xmin = Math.min.apply(null, xs), xmax = Math.max.apply(null, xs);
    var ymin = Math.min.apply(null, ys), ymax = Math.max.apply(null, ys);
    if (ymin === ymax) { ymin -= 5; ymax += 5; }
    var padY = (ymax - ymin) * 0.15; ymin -= padY; ymax += padY;
    function X(t) { return xmax === xmin ? (L + W - R) / 2 : L + (t - xmin) / (xmax - xmin) * (W - L - R); }
    function Y(v) { return Tp + (ymax - v) / (ymax - ymin) * (H - Tp - B); }
    [ymin + padY, (ymin + ymax) / 2, ymax - padY].forEach(function (v) {
      var y = Y(v);
      svg.appendChild(svgEl("line", { x1: L, x2: W - R, y1: y, y2: y, class: "cgrid" }));
      svg.appendChild(svgEl("text", { x: L - 5, y: y + 4, "text-anchor": "end", class: "cax" }, opts.yfmt ? opts.yfmt(v) : String(Math.round(v))));
    });
    var pts = points.map(function (p, i) { return X(xs[i]).toFixed(1) + "," + Y(p.value).toFixed(1); });
    if (pts.length > 1) svg.appendChild(svgEl("polyline", { points: pts.join(" "), class: "cline" }));
    svg.appendChild(svgEl("text", { x: X(xmin), y: H - 6, "text-anchor": points.length > 1 ? "start" : "middle", class: "cax" }, mdOf(points[0].date)));
    if (points.length > 1) svg.appendChild(svgEl("text", { x: X(xmax), y: H - 6, "text-anchor": "end", class: "cax" }, mdOf(points[points.length - 1].date)));
    var tip = null;
    points.forEach(function (p, i) {
      var cx = X(xs[i]), cy = Y(p.value);
      svg.appendChild(svgEl("circle", { cx: cx, cy: cy, r: 3.5, class: "cdot" }));
      var hit = svgEl("circle", { cx: cx, cy: cy, r: 14, class: "chit" });
      hit.addEventListener("click", function () { if (tip) tip.textContent = p.tip; });
      svg.appendChild(hit);
    });
    var wrap = h("div", null, [svg]);
    tip = h("div", { class: "ctip", text: "Tap a point for details" });
    wrap.appendChild(tip);
    return wrap;
  }
  function topWeightOf(r) {
    var w = String(r.weight == null ? "" : r.weight).trim();
    if (w === "") return null;
    if (w.indexOf("/") !== -1) {
      var best = null;
      w.split("/").forEach(function (x) { var n = TP.parseNum(x); if (n != null && (best == null || n > best)) best = n; });
      return best;
    }
    return TP.parseNum(w);
  }
  var LIFTS = [
    { label: "Deadlift (top set)", match: "deadlift" },
    { label: "Back squat", match: "barbell back squat" },
    /* 12/28: incline DB presses are split by the setup actually done (reps), not by day, because the heavy and 10–12 setups moved between days. */
    { label: "Incline DB press · heavy 6–8", match: "incline db press", setup: "heavy" },
    { label: "Incline DB press · 10–12", match: "incline db press", setup: "volume" },
    /* 12/28: all laterals are machine laterals. One machine chart; Monday 12/21 and 12/28 saved on the cable card count here.
       Older true cable lateral entries (20–22 lb) stay in history but are not charted. */
    { label: "Machine lateral raise", match: "machine lateral raise", lateral: true }
  ];
  /* Deadlift top-set chart only: skip speed/volume form work (225 lb 5x5 days, speed pulls). Data itself is untouched. */
  function isDlSpeedWork(r, w) {
    if (w === 225) return true;
    if (r.ex === "fri-deadlift") return true;
    return /speed/.test(String(r.exercise || "").toLowerCase()) || /\bspeed\b/.test(String(r.notes || "").toLowerCase());
  }
  /* Incline DB setup from the reps done: average reps per set <= 9 is heavy (6–8); >= 10, or no reps recorded, is 10–12.
     A single rep number repeated across sets has the same average, so the stored text is enough. */
  function inclineDbSetup(r) {
    var t = Array.isArray(r.reps) ? r.reps.join("/") : String(r.reps == null ? "" : r.reps);
    var nums = [];
    t.split("/").forEach(function (x) {
      var m = /\d+(?:\.\d+)?/.exec(x);
      if (m) nums.push(Number(m[0]));
    });
    if (!nums.length) return "volume";
    var avg = nums.reduce(function (a, b) { return a + b; }, 0) / nums.length;
    return avg <= 9 ? "heavy" : "volume";
  }
  function liftPoints(match, variant, lateral, setup) {
    var byDate = {};
    allSessions().forEach(function (se) {
      se.rows.forEach(function (r) {
        var name = lateral && TP.lateralName ? TP.lateralName(r) : TP.normExName(r.exercise);
        if (name !== match) return;
        if (variant && TP.rowVariant(r) !== variant) return;
        if (setup && inclineDbSetup(r) !== setup) return;
        var w = topWeightOf(r);
        if (w == null) return;
        if (match === "deadlift" && isDlSpeedWork(r, w)) return;
        if (!byDate[se.date] || w > byDate[se.date].value) byDate[se.date] = { value: w, reps: repsText(r) };
      });
    });
    if (match === "deadlift") {
      var curDates = Object.keys(byDate).sort();
      var firstCur = curDates.length ? curDates[0] : "9999";
      (TP.OLD_HISTORY || []).forEach(function (r) {
        if (TP.normExName(r.exercise) !== "deadlift" || r.date >= firstCur || byDate[r.date]) return;
        var w = TP.parseNum(r.weight);
        if (w == null || isDlSpeedWork(r, w)) return;
        byDate[r.date] = { value: w, reps: repsText(r), old: true, approx: r.approx };
      });
    }
    return Object.keys(byDate).sort().map(function (d) {
      var p = byDate[d];
      return { date: d, value: p.value, tip: (p.approx ? "~" : "") + mdOf(d) + " · " + p.value + " lb" + (p.reps ? " · " + p.reps : "") };
    });
  }
  function weightPoints() {
    var byDate = {};
    SEED_WEIGHTS.forEach(function (s) { byDate[s.date] = s.w; });
    Object.keys(WTS).forEach(function (d) { var n = TP.parseNum(WTS[d]); if (n != null && /^\d{4}-\d{2}-\d{2}$/.test(d)) byDate[d] = n; });
    return Object.keys(byDate).sort().map(function (d) { return { date: d, value: byDate[d], tip: mdOf(d) + " · " + byDate[d] + " lb" }; });
  }
  function progressSection() {
    var body = h("div", { class: "body pbody" });
    LIFTS.forEach(function (l) {
      var pts = liftPoints(l.match, l.variant, l.lateral, l.setup);
      var lp = pts.length ? pts[pts.length - 1] : null;
      body.appendChild(h("div", { class: "ptitle" }, [h("span", { text: l.label }), lp ? h("span", { class: "plast", text: lp.value + " lb · " + mdOf(lp.date) }) : null]));
      body.appendChild(lineChart(pts));
    });
    return h("details", { id: "progress", class: "progress" }, [h("summary", { text: "Progress" }), body]);
  }

  /* ----- food photo -> preview -> share sheet (nothing is stored) ----- */
  var foodPhoto = null;      /* prepared File, ready before "Send to bot" is tapped */
  var foodPreviewUrl = null;
  var foodLastInput = null;  /* input used for the last pick, so Retake reopens the same one */
  function resizePhoto(file) {
    return new Promise(function (resolve) {
      var url = null;
      function fail() { if (url) URL.revokeObjectURL(url); resolve(file); }
      try {
        url = URL.createObjectURL(file);
        var img = new Image();
        img.onload = function () {
          try {
            var w = img.naturalWidth, hgt = img.naturalHeight, long = Math.max(w, hgt);
            if (!w || !hgt) return fail();
            var scale = long > 1600 ? 1600 / long : 1;
            var cw = Math.round(w * scale), ch = Math.round(hgt * scale);
            var cv = document.createElement("canvas");
            cv.width = cw; cv.height = ch;
            var cx = cv.getContext("2d");
            cx.drawImage(img, 0, 0, cw, ch);
            cv.toBlob(function (blob) {
              URL.revokeObjectURL(url);
              if (!blob) return resolve(file);
              var name = "food-" + new Date().toISOString().slice(0, 10) + ".jpg";
              resolve(new File([blob], name, { type: "image/jpeg" }));
            }, "image/jpeg", 0.85);
          } catch (e) { fail(); }
        };
        img.onerror = fail;
        img.src = url;
      } catch (e) { fail(); }
    });
  }
  function canShareFile(file) {
    if (!navigator.share || !navigator.canShare) return false;
    try { return !!navigator.canShare({ files: [file] }); } catch (e) { return false; }
  }
  function closeFoodPreview() {
    var ov = document.getElementById("foodprev");
    if (ov) ov.parentNode.removeChild(ov);
    if (foodPreviewUrl) { try { URL.revokeObjectURL(foodPreviewUrl); } catch (e) {} foodPreviewUrl = null; }
    foodPhoto = null;
  }
  function showFoodFallback(ov) {
    var send = ov.querySelector(".fp-send");
    if (send) send.hidden = true;
    if (ov.querySelector(".fp-save")) return;
    var save = h("a", { class: "btn fp-save", download: foodPhoto ? foodPhoto.name : "food.jpg", text: "Save photo" });
    try { save.href = URL.createObjectURL(foodPhoto); } catch (e) {}
    var note = h("p", { class: "fp-note", text: "Then share it to Training & Physique from Photos." });
    var retake = ov.querySelector(".fp-retake");
    ov.querySelector(".fp-actions").insertBefore(note, retake);
    ov.querySelector(".fp-actions").insertBefore(save, note);
  }
  /* Called synchronously from the "Send to bot" click: no awaits before navigator.share. */
  function sendFoodPhoto(ov) {
    var file = foodPhoto;
    if (!file) return;
    if (!canShareFile(file)) { showFoodFallback(ov); return; }
    var p;
    try { p = navigator.share({ files: [file] }); } catch (e) { showFoodFallback(ov); return; }
    Promise.resolve(p).then(function () { closeFoodPreview(); }, function (err) {
      if (err && err.name === "AbortError") return; /* user closed the share sheet: keep the preview */
      if (document.getElementById("foodprev") === ov) showFoodFallback(ov);
    });
  }
  function showFoodPreview(file) {
    closeFoodPreview();
    foodPhoto = file;
    var img = h("img", { class: "fp-img", alt: "Food photo preview" });
    try { foodPreviewUrl = URL.createObjectURL(file); img.src = foodPreviewUrl; } catch (e) {}
    var ov = h("div", { id: "foodprev", class: "foodprev", role: "dialog", "aria-label": "Food photo" });
    var send = h("button", { type: "button", class: "btn pri fp-send", text: "Send to bot" });
    send.addEventListener("click", function () { sendFoodPhoto(ov); });
    var retake = h("button", { type: "button", class: "btn fp-retake", text: "Retake", onclick: function () {
      var inp = foodLastInput;
      closeFoodPreview();
      if (inp && document.body.contains(inp)) inp.click();
      else { var lib = document.getElementById("foodinput"); if (lib) lib.click(); }
    } });
    var cancel = h("button", { type: "button", class: "btn fp-cancel", text: "Cancel", onclick: function () { closeFoodPreview(); } });
    ov.appendChild(h("div", { class: "fp-stage" }, [img]));
    ov.appendChild(h("div", { class: "fp-actions" }, [send, retake, cancel]));
    document.body.appendChild(ov);
  }
  function foodControls() {
    function mkInput(id, camera) {
      var attrs = { type: "file", accept: "image/*", id: id, "aria-label": camera ? "Take food photo" : "Choose food photo" };
      if (camera) attrs.capture = "environment";
      var input = h("input", attrs);
      input.hidden = true;
      input.addEventListener("change", function () {
        var f = input.files && input.files[0];
        input.value = "";
        if (!f) return;
        foodLastInput = input;
        resizePhoto(f).then(function (out) { showFoodPreview(out); });
      });
      return input;
    }
    var lib = mkInput("foodinput", false);   /* iOS offers Take Photo or Photo Library */
    var cam = mkInput("foodcam", true);      /* quick camera */
    var btn = h("button", { type: "button", class: "foodbtn", text: "\ud83d\udcf7 Food", onclick: function () { lib.click(); } });
    var camBtn = h("button", { type: "button", class: "foodbtn foodcam", "aria-label": "Take food photo with camera", text: "\ud83d\udcf8", onclick: function () { cam.click(); } });
    return [btn, camBtn, lib, cam];
  }

  /* ----- deep links: #today, #history, #weight, #food (on load and on hashchange) ----- */
  function handleDeepLink() {
    var hsh = String(location.hash || "").replace(/^#/, "").toLowerCase();
    if (!hsh) return;
    if (["today", "history", "weight", "food"].indexOf(hsh) === -1) return;
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
    view = hsh === "history" ? "history" : hsh === "weight" ? "weight" : "today";
    if (hsh === "weight") wEntryDate = null;
    render();
    if (hsh === "weight") {
      var inp = document.querySelector(".went");
      if (inp) {
        inp.scrollIntoView({ block: "center" });
        try { inp.focus({ preventScroll: true }); } catch (e) { try { inp.focus(); } catch (e2) {} }
      }
    } else if (hsh === "food") {
      var fb = document.querySelector(".foodbtn:not(.send)");
      if (fb) {
        fb.scrollIntoView({ block: "center" });
        fb.classList.remove("pulse");
        void fb.offsetWidth;
        fb.classList.add("pulse");
        setTimeout(function () { fb.classList.remove("pulse"); }, 4000);
      }
    } else {
      window.scrollTo(0, 0);
    }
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
    var text = exportText(d.date, S.dayId, d);
    var ck = S.dayId + "|" + d.date;
    var ct = clockOf(ck);
    var durMs = (ct.used || ct.elapsed > 0) ? clockMs(ck) : null;
    S.history = S.history.filter(function (s) { return !(s.dayId === S.dayId && s.date === d.date); });
    S.history.push({
      id: Date.now().toString(36), date: d.date, dayId: S.dayId, label: meta.copy, text: text, rows: rows,
      cardio: (meta.cardio && cardioMin != null) ? { type: d.cardio.type, min: String(d.cardio.min).trim() } : null,
      savedAt: Date.now(),
      durationMs: durMs
    });
    delete CLK[ck]; saveClock();
    clearRestTimers();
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
    if (draftHasInput(d)) { d.date = v; ensureDraftEntries(S.dayId); save(); render(); }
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

    var food = foodControls();
    app.appendChild(h("header", null, [
      h("h1", { text: "Training Log" }),
      h("div", { class: "hright-top" }, view !== "today" ? [h("div", { class: "saved", id: "saved" })] : [food[0], food[1], h("div", { class: "saved", id: "saved" })])
    ]));
    if (view === "today") { app.appendChild(food[2]); app.appendChild(food[3]); }

    var tabs = h("div", { class: "tabs" });
    TP.DAY_META.forEach(function (m) {
      tabs.appendChild(h("button", {
        class: "tab" + (m.id === S.dayId ? " on" : ""), type: "button",
        onclick: function () {
          S.dayId = m.id;
          var dd = S.drafts[m.id];
          if (!draftHasInput(dd)) rebuild(m.id, planDate(m.id));
          save(); render(); window.scrollTo(0, 0);
        }
      }, [document.createTextNode(m.short), h("small", { text: m.title.split(" · ")[0] })]));
    });
    app.appendChild(viewTabs());
    if (view === "weight") {
      renderWeight(app);
      paintSaved();
      window.scrollTo(0, scroll);
      return;
    }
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
    app.appendChild(h("div", { class: "statrow" }, [clockRow()]));

    exs.forEach(function (e) { app.appendChild(exCard(e, d)); });
    if (meta.cardio) app.appendChild(cardioCard(d));

    var fb = h("textarea", { readonly: "readonly", "aria-label": "Export text" });
    var fbWrap = h("div", { class: "card" }, [h("p", { class: "muted", text: "Select and copy this text:" }), fb]);
    fbWrap.hidden = true;

    app.appendChild(h("div", { class: "actions" }, [
      h("button", { class: "btn pri", type: "button", text: "Copy for bot", onclick: function () { var cd = curDraft(); copyText(exportText(cd.date, S.dayId, cd), fb); } }),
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

  /* Live entry for a lift in the current draft (never a captured object that may have been replaced). */
  function liveSt(exId, fallback) {
    var d = curDraft();
    if (d && d.ex && d.ex[exId]) return d.ex[exId];
    return fallback;
  }
  function exCard(e, d) {
    var st = d.ex[e.id];
    var w = h("input", { type: "text", inputmode: "decimal", value: st.w, placeholder: "lb", "aria-label": e.name + " weight", autocomplete: "off" });
    w.addEventListener("input", function () { liveSt(e.id, st).w = w.value; touch(); save(); });
    var card = h("div", { class: "card", "data-ex": e.id }, [
      h("div", { class: "chead" }, [
        h("div", null, [h("div", { class: "cname", text: e.name }), h("div", { class: "cscheme", text: e.scheme })].concat(e.warmup ? [h("div", { class: "cscheme", text: "Warm-up: " + e.warmup })] : [])),
        h("div", { class: "wbox" }, [w, h("span", { text: "lb" })])
      ])
    ]);
    var ll = lastLine(TP.lastSessionLine(allRows(), e.name, d.date, e.id, st.w));
    if (ll) card.appendChild(ll);
    card.appendChild(timerRow(e.id, e.name));
    e.setTargets.forEach(function (target, i) {
      var reps = h("input", { type: "text", inputmode: "numeric", value: st.reps[i] || "", placeholder: target, "aria-label": e.name + " set " + (i + 1) + " reps", autocomplete: "off", id: "rep-" + e.id + "-" + i });
      var stRendered = st;
      var chk = h("button", { type: "button", class: "chk" + (st.done[i] ? " on" : ""), "aria-label": "Set " + (i + 1) + " done", "aria-pressed": st.done[i] ? "true" : "false", text: "✓" });
      reps.addEventListener("input", function () { liveSt(e.id, st).reps[i] = reps.value; touch(); save(); if (String(reps.value).trim() !== "") autoStartClock(); });
      chk.addEventListener("click", function () {
        var st = liveSt(e.id, stRendered);
        st.done[i] = !st.done[i];
        if (st.done[i] && String(st.reps[i] || "").trim() === "") {
          var m = String(target).replace(/[–—]/g, "-").split("-");
          var top = (m[m.length - 1] || "").replace(/[^0-9]/g, "");
          if (top) { st.reps[i] = top; reps.value = top; }
        }
        chk.className = "chk" + (st.done[i] ? " on" : "");
        chk.setAttribute("aria-pressed", st.done[i] ? "true" : "false");
        touch(); save();
        if (st.done[i]) autoStartClock();
      });
      card.appendChild(h("div", { class: "set" }, [h("div", { class: "slabel", text: (e.rowLabel ? e.rowLabel + " " : "Set ") + (e.setTargets.length > 1 || !e.rowLabel ? (i + 1) : "") }), reps, chk]));
    });
    return card;
  }

  function cardioCard(d) {
    var sel = h("select", { "aria-label": "Cardio type" }, ["StairMaster", "Rower", "Other"].map(function (t) { var o = h("option", { value: t, text: t }); if (d.cardio.type === t) o.selected = true; return o; }));
    var min = h("input", { type: "text", inputmode: "numeric", value: d.cardio.min, placeholder: "minutes", "aria-label": "Cardio minutes", autocomplete: "off" });
    sel.addEventListener("change", function () { curDraft().cardio.type = sel.value; touch(); save(); });
    min.addEventListener("input", function () { curDraft().cardio.min = min.value; touch(); save(); });
    return h("div", { class: "card cardio", "data-ex": "cardio" }, [h("div", { class: "chead" }, [h("div", { class: "cname", text: "Cardio" })]), lastLine(TP.lastCardioLine(allCardio(), d.date)), h("div", { class: "row" }, [sel, min])]);
  }

  function viewTabs() {
    var wrap = h("div", { class: "vtabs", role: "tablist" });
    [["today", "Today"], ["history", "History"], ["weight", "Weight"]].forEach(function (v) {
      wrap.appendChild(h("button", {
        class: "vtab" + (view === v[0] ? " on" : ""), type: "button", role: "tab", "aria-selected": view === v[0] ? "true" : "false", text: v[1],
        onclick: function () { if (view !== v[0]) { view = v[0]; if (view === "weight") wEntryDate = null; render(); window.scrollTo(0, 0); } }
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
  /* Older Mar-Nov 2026 sessions: read-only, grouped by date + day letter (8/29 has Day C and Day D). */
  function oldSessions() {
    var groups = {}, order = [];
    (TP.OLD_HISTORY || []).forEach(function (r) {
      var k = r.date + "|" + r.day;
      if (!groups[k]) { groups[k] = { key: "o|" + k, date: r.date, dayId: null, letter: r.day, approx: r.approx, rows: [], cardio: null, archived: null, old: true }; order.push(k); }
      groups[k].rows.push(r);
    });
    return order.map(function (k) { return groups[k]; });
  }
  function historySessions() {
    var out = allSessions().concat(oldSessions());
    out.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
    return out;
  }
  function oldWeightText(r) {
    if (r.bw) return "BW";
    var w = String(r.weight == null ? "" : r.weight).trim();
    if (w === "") return "";
    var b = r.basis || "";
    if (b === "per side") return w + "/side";
    if (b === "per hand") return w + "/hand";
    if (b === "per arm" || b === "plate per arm") return w + "/arm";
    if (b === "assistance") return w + " assist";
    var m = /^total \((.+)\)$/.exec(b);
    if (m) return w + " (" + m[1] + ")";
    return w;
  }
  function sessionCopyText(se) {
    if (se.archived) return se.archived.text;
    var parts = se.rows.map(function (r) {
      var chunk = se.old ? r.exercise : displayName(r.exercise);
      var w = se.old ? oldWeightText(r) : String(r.weight == null ? "" : r.weight).trim();
      if (w !== "") chunk += " " + w + (w === "BW" ? "" : " lb");
      var rp = repsText(r);
      if (rp) chunk += " " + rp;
      return chunk;
    });
    if (se.cardio && TP.parseNum(se.cardio.min) != null) parts.push("Cardio " + (se.cardio.type || "Cardio") + " " + se.cardio.min + " min");
    return se.date + " " + (se.old ? (se.letter ? "Day " + se.letter : "Workout") : dayMeta(se.dayId).copy) + ": " + (parts.length ? parts.join("; ") : "no sets entered");
  }
  /* Weight-loss goal path for the Weight tab chart: [date, lb], joined by straight lines. Edit here to change the goal. */
  var WEIGHT_GOAL = [
    ["2026-12-16", 196], ["2027-01-01", 193], ["2027-02-01", 187], ["2027-03-01", 182], ["2027-04-01", 179.5],
    ["2027-05-01", 177], ["2027-05-15", 176], ["2027-06-01", 175.5], ["2027-07-04", 175]
  ];
  var GOAL_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function gFromSafe(xmin) { return Math.max(xmin, utcOf(WEIGHT_GOAL[0][0]).getTime()); }
  function isoOfUTC(t) { return new Date(t).toISOString().slice(0, 10); }
  function weightGoalAt(iso) {
    var t = utcOf(iso).getTime(), G = WEIGHT_GOAL;
    if (!G.length || t < utcOf(G[0][0]).getTime() || t > utcOf(G[G.length - 1][0]).getTime()) return null;
    for (var i = 1; i < G.length; i++) {
      var t0 = utcOf(G[i - 1][0]).getTime(), t1 = utcOf(G[i][0]).getTime();
      if (t <= t1) return t1 === t0 ? G[i][1] : G[i - 1][1] + (G[i][1] - G[i - 1][1]) * (t - t0) / (t1 - t0);
    }
    return G[G.length - 1][1];
  }
  /* ----- Weight tab ----- */
  function weightChart(list) {
    var W = 340, H = 170, L = 36, R = 12, Tp = 12, B = 24;
    var svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, class: "chart", role: "img" });
    var tip = h("div", { class: "ctip", text: "Tap a point for details" });
    if (!list.length) { svg.appendChild(svgEl("text", { x: W / 2, y: H / 2, "text-anchor": "middle", class: "cax" }, "No data yet")); return h("div", null, [svg]); }
    var xs = list.map(function (p) { return utcOf(p.date).getTime(); });
    var avgs = list.map(function (p) { return avgWindow(list, p.date); });
    var ys = list.map(function (p) { return p.value; });
    var xmin = Math.min.apply(null, xs), xmax = Math.max.apply(null, xs);
    var lastLogged = xmax;
    /* Goal: extend the x-axis to the next goal milestone after the latest weigh-in, and keep the goal line inside the y-range. */
    var goalNext = null, goalPts = [];
    /* next milestone after the latest weigh-in; if that is the goal's start point, use the one after it so the path is visible */
    WEIGHT_GOAL.forEach(function (g, i) { if (!goalNext && utcOf(g[0]).getTime() > xmax) goalNext = (i === 0 && WEIGHT_GOAL.length > 1) ? WEIGHT_GOAL[1] : g; });
    var goalEnd = goalNext ? utcOf(goalNext[0]).getTime() : xmax;
    if (WEIGHT_GOAL.length) {
      var gFrom = Math.max(xmin, utcOf(WEIGHT_GOAL[0][0]).getTime());
      var gTo = Math.min(goalEnd, utcOf(WEIGHT_GOAL[WEIGHT_GOAL.length - 1][0]).getTime());
      if (gFrom <= gTo) {
        goalPts.push([gFrom, weightGoalAt(isoOfUTC(gFrom))]);
        WEIGHT_GOAL.forEach(function (g) { var t = utcOf(g[0]).getTime(); if (t > gFrom && t < gTo) goalPts.push([t, g[1]]); });
        if (gTo > gFrom) goalPts.push([gTo, weightGoalAt(isoOfUTC(gTo))]);
      }
    }
    if (goalEnd > xmax) xmax = goalEnd;
    var ymin = Math.min.apply(null, ys), ymax = Math.max.apply(null, ys);
    goalPts.forEach(function (g) { if (g[1] < ymin) ymin = g[1]; if (g[1] > ymax) ymax = g[1]; });
    if (ymin === ymax) { ymin -= 5; ymax += 5; }
    var padY = (ymax - ymin) * 0.15; ymin -= padY; ymax += padY;
    function X(t) { return xmax === xmin ? (L + W - R) / 2 : L + (t - xmin) / (xmax - xmin) * (W - L - R); }
    function Y(v) { return Tp + (ymax - v) / (ymax - ymin) * (H - Tp - B); }
    [ymin + padY, (ymin + ymax) / 2, ymax - padY].forEach(function (v) {
      var y = Y(v);
      svg.appendChild(svgEl("line", { x1: L, x2: W - R, y1: y, y2: y, class: "cgrid" }));
      svg.appendChild(svgEl("text", { x: L - 5, y: y + 4, "text-anchor": "end", class: "cax" }, r1(v)));
    });
    if (list.length > 1) svg.appendChild(svgEl("polyline", { points: list.map(function (p, i) { return X(xs[i]).toFixed(1) + "," + Y(avgs[i]).toFixed(1); }).join(" "), class: "cavg" }));
    svg.appendChild(svgEl("text", { x: X(xmin), y: H - 6, "text-anchor": list.length > 1 ? "start" : "middle", class: "cax" }, mdOf(list[0].date)));
    if (list.length > 1 || goalEnd > lastLogged) svg.appendChild(svgEl("text", { x: X(xmax), y: H - 6, "text-anchor": "end", class: "cax" }, mdOf(goalEnd > lastLogged ? isoOfUTC(goalEnd) : list[list.length - 1].date)));
    if (goalPts.length > 1) {
      svg.appendChild(svgEl("polyline", { points: goalPts.map(function (g) { return X(g[0]).toFixed(1) + "," + Y(g[1]).toFixed(1); }).join(" "), class: "cgoal" }));
      goalPts.forEach(function (g, i) {
        var isKnot = WEIGHT_GOAL.some(function (k) { return utcOf(k[0]).getTime() === g[0]; });
        if (isKnot && g[0] > gFromSafe(xmin)) svg.appendChild(svgEl("circle", { cx: X(g[0]), cy: Y(g[1]), r: 2.5, class: "cgoaldot" }));
      });
    }
    if (goalNext && goalPts.length > 1) {
      var ge = goalPts[goalPts.length - 1];
      var nd = utcOf(goalNext[0]);
      svg.appendChild(svgEl("text", { x: X(ge[0]) - 2, y: Y(ge[1]) - 7, "text-anchor": "end", class: "cax cgoallbl" }, goalNext[1] + " by " + GOAL_MONTHS[nd.getUTCMonth()] + " " + nd.getUTCDate()));
    }
    list.forEach(function (p, i) {
      var cx = X(xs[i]), cy = Y(p.value);
      svg.appendChild(svgEl("circle", { cx: cx, cy: cy, r: 4, class: "cdot" }));
      var hit = svgEl("circle", { cx: cx, cy: cy, r: 14, class: "chit" });
      hit.addEventListener("click", function () { tip.textContent = mdOf(p.date) + " · " + p.value + " lb · 7-day avg " + r1(avgs[i]) + " lb"; });
      svg.appendChild(hit);
    });
    var legend = h("div", { class: "wlegend" }, [h("span", { class: "lg-dot", text: "Daily" }), h("span", { class: "lg-avg", text: "7-day avg" }), goalPts.length ? h("span", { class: "lg-goal", text: "Goal" }) : null]);
    return h("div", null, [svg, legend, tip]);
  }
  function renderWeight(app) {
    if (!wEntryDate) wEntryDate = todayISO();
    var list = allWeights();

    /* entry */
    var dateIn = h("input", { type: "date", id: "wdate", value: wEntryDate, max: todayISO(), "aria-label": "Weigh-in date" });
    var wIn = h("input", { type: "text", inputmode: "decimal", class: "went", id: "went", autocomplete: "off", "aria-label": "Weight in lb", placeholder: "lb" });
    function fillExisting() { var m = list.filter(function (p) { return p.date === wEntryDate; })[0]; wIn.value = m ? String(m.value) : ""; }
    fillExisting();
    dateIn.addEventListener("change", function () { if (dateIn.value) { wEntryDate = dateIn.value; list = allWeights(); fillExisting(); } });
    function doSave() {
      var n = TP.parseNum(wIn.value);
      if (n == null || n <= 0 || n > 1000) { toast("Enter a weight in lb."); return; }
      if (!wEntryDate) wEntryDate = todayISO();
      var had = list.some(function (p) { return p.date === wEntryDate; });
      WTS[wEntryDate] = String(Math.round(n * 10) / 10);
      saveWeights();
      render();
      toast((had ? "Updated " : "Saved ") + mdOf(wEntryDate) + ": " + WTS[wEntryDate] + " lb");
    }
    wIn.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); doSave(); } });
    app.appendChild(h("div", { class: "card wentry" }, [
      h("div", { class: "wentry-head" }, [h("span", { class: "ptitle", text: wEntryDate === todayISO() ? "Today's weight" : "Weight for " + mdOf(wEntryDate) }), dateIn]),
      h("div", { class: "wentry-row" }, [wIn, h("span", { class: "went-lb", text: "lb" }), h("button", { type: "button", class: "btn pri wsave", text: "Save", onclick: doSave })])
    ]));

    /* stats: windows anchored on the latest weigh-in */
    var latest = list.length ? list[list.length - 1] : null;
    var cur = latest ? avgWindow(list, latest.date) : null;
    var prev = latest ? avgWindow(list, addDaysISO(latest.date, -7)) : null;
    function stat(label, val, sub) {
      return h("div", { class: "wstat" }, [h("div", { class: "wstat-l", text: label }), h("div", { class: "wstat-v", text: val }), h("div", { class: "wstat-s", text: sub || "" })]);
    }
    app.appendChild(h("div", { class: "wstats" }, [
      stat("Latest", latest ? r1(latest.value) + " lb" : "\u2014", latest ? mdOf(latest.date) : ""),
      stat("7-day avg", cur != null ? r1(cur) + " lb" : "\u2014", ""),
      stat("Change", prev != null && cur != null ? fmtSigned(cur - prev) + " lb/wk" : "\u2014", prev != null ? "vs prior 7 days" : "")
    ]));

    /* chart */
    app.appendChild(h("div", { class: "card wchart" }, [h("div", { class: "ptitle", text: "Trend" }), weightChart(list)]));

    /* list */
    app.appendChild(h("div", { class: "hweek", text: "Weigh-ins" }));
    if (!list.length) { app.appendChild(h("p", { class: "muted hempty", text: "No weigh-ins yet." })); return; }
    var box = h("div", { class: "card wlist" });
    list.slice().reverse().forEach(function (p) {
      var d = utcOf(p.date);
      var label = DOW[d.getUTCDay()] + " " + (d.getUTCMonth() + 1) + "/" + d.getUTCDate() + "/" + d.getUTCFullYear();
      box.appendChild(h("div", { class: "wrow", "data-date": p.date }, [
        h("span", { class: "wrow-d", text: label }),
        h("span", { class: "wrow-w", text: p.value + " lb" }),
        h("button", { type: "button", class: "btn sm wdel", text: "Delete", "aria-label": "Delete weigh-in " + label, onclick: function () {
          if (!window.confirm("Delete the " + mdOf(p.date) + " weigh-in (" + p.value + " lb)?")) return;
          var seeded = SEED_WEIGHTS.some(function (s) { return s.date === p.date; });
          if (seeded) WTS[p.date] = null; else delete WTS[p.date];
          saveWeights(); render();
        } })
      ]));
    });
    app.appendChild(box);
  }

  function renderHistory(app) {
    var chips = h("div", { class: "chips" });
    [["all", "All"], ["lowerA", "Mon"], ["upperA", "Wed"], ["lowerB", "Fri"], ["upperB", "Sat"]].forEach(function (c) {
      chips.appendChild(h("button", { type: "button", class: "chip" + (histFilter === c[0] ? " on" : ""), text: c[1],
        onclick: function () { histFilter = c[0]; render(); } }));
    });
    app.appendChild(chips);
    app.appendChild(progressSection());
    var list = historySessions().filter(function (se) { return histFilter === "all" || (!se.old && se.dayId === histFilter); });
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
    var title = DOW[d.getUTCDay()] + " " + (d.getUTCMonth() + 1) + "/" + d.getUTCDate() + (se.old ? "/" + d.getUTCFullYear() : "") + (se.old ? (se.letter ? " · Day " + se.letter : "") : " · " + dayLabel(se.dayId)) + " · " + n + (n === 1 ? " lift" : " lifts");
    if (se.old && se.approx) title = "~" + title;
    if (se.archived && typeof se.archived.durationMs === "number") title += " · " + fmtDur(se.archived.durationMs);
    var body = h("div", { class: "hbody" });
    se.rows.forEach(function (r) {
      var w = se.old ? oldWeightText(r) : String(r.weight == null ? "" : r.weight).trim();
      var rp = repsText(r);
      var right = h("div", { class: "hright" });
      if (w !== "") right.appendChild(h("span", { class: "hw", text: w }));
      if (w !== "" && rp) right.appendChild(h("span", { class: "hsep", text: " · " }));
      if (rp) right.appendChild(h("span", { class: "hr", text: rp }));
      if (w === "" && !rp) right.appendChild(h("span", { class: "hr", text: "–" }));
      body.appendChild(h("div", { class: "hrow" }, [h("div", { class: "hname", text: se.old ? r.exercise : displayName(r.exercise) }), right]));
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
    var det = h("details", { class: "hcard", "data-session": se.old ? "o|" + se.date + "|" + se.letter : se.date + "|" + se.dayId }, [h("summary", { text: title }), body]);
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
  loadExtra();
  render();
  paintClock();
  handleDeepLink();
  window.addEventListener("hashchange", handleDeepLink);
  syncTick();
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") { paintTimers(); paintClock(); } });
  window.addEventListener("pageshow", function () { paintTimers(); paintClock(); });
  window.addEventListener("focus", paintTimers);
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") {
      var before = JSON.stringify(S.drafts);
      var refs = TP.DAY_META.map(function (m) { return S.drafts[m.id]; });
      refreshPristine();
      var replaced = TP.DAY_META.some(function (m, i) { return S.drafts[m.id] !== refs[i]; });
      if (replaced || JSON.stringify(S.drafts) !== before) { save(); render(); }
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
