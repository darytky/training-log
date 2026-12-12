/* Training Log - program, prefill and export logic (no DOM). */
(function (root) {
  "use strict";

  var DL_START_UTC = Date.UTC(2026, 10, 23);
  var DL_IDS = ["mon-deadlift", "mon-dl-backoff", "mon-dl-paused", "fri-deadlift"];

  function ds(sets, reps, w) { return { sets: sets, reps: reps, w: w }; }
  var B1 = "Block 1 · Accumulate", B2 = "Block 2 · Build", B3 = "Block 3 · Intensify", B4 = "Block 4 · Peak";
  var DL_WEEKS = [
    { wk: 1, block: B1, rpe: "8", deload: false, top: ds(1, 5, 300), back: ds(1, 5, 270), paused: ds(1, 5, 250), speed: ds(6, 3, 215), friNote: "" },
    { wk: 2, block: B1, rpe: "8", deload: false, top: ds(1, 5, 305), back: ds(1, 5, 275), paused: ds(1, 5, 255), speed: ds(6, 3, 220), friNote: "" },
    { wk: 3, block: B1, rpe: "8", deload: false, top: ds(1, 5, 310), back: ds(1, 5, 280), paused: ds(1, 5, 260), speed: ds(6, 3, 225), friNote: "" },
    { wk: 4, block: "Block 1 · Deload", rpe: "6", deload: true, top: ds(3, 3, 255), back: null, paused: null, speed: null, friNote: "Deload: no speed pulls; keep squats light." },
    { wk: 5, block: B2, rpe: "8.5", deload: false, top: ds(1, 4, 315), back: ds(1, 4, 285), paused: ds(1, 4, 265), speed: ds(5, 3, 230), friNote: "Christmas: move Friday to Thu Dec 24 or Sat Dec 26." },
    { wk: 6, block: B2, rpe: "8.5", deload: false, top: ds(1, 4, 320), back: ds(1, 4, 290), paused: ds(1, 4, 270), speed: ds(5, 3, 235), friNote: "New Year's Day: move Friday to Thu Dec 31 or Sat Jan 2." },
    { wk: 7, block: B2, rpe: "8.5", deload: false, top: ds(1, 4, 325), back: ds(1, 4, 295), paused: ds(1, 4, 275), speed: ds(5, 3, 240), friNote: "" },
    { wk: 8, block: "Block 2 · Deload", rpe: "6", deload: true, top: ds(3, 3, 265), back: null, paused: null, speed: null, friNote: "Deload: no speed pulls; keep squats light." },
    { wk: 9, block: B3, rpe: "9", deload: false, top: ds(1, 3, 330), back: ds(2, 3, 295), paused: null, speed: ds(4, 3, 240), friNote: "" },
    { wk: 10, block: B3, rpe: "9", deload: false, top: ds(1, 3, 335), back: ds(2, 3, 300), paused: null, speed: ds(4, 3, 245), friNote: "" },
    { wk: 11, block: B3, rpe: "9", deload: false, top: ds(1, 3, 340), back: ds(2, 3, 305), paused: null, speed: ds(4, 3, 245), friNote: "" },
    { wk: 12, block: "Block 3 · Deload", rpe: "6", deload: true, top: ds(3, 2, 275), back: null, paused: null, speed: null, friNote: "Deload: no speed pulls; keep squats light." },
    { wk: 13, block: B4, rpe: "9", deload: false, top: ds(1, 3, 335), back: ds(1, 3, 300), paused: null, speed: ds(3, 3, 240), friNote: "" },
    { wk: 14, block: B4, rpe: "9", deload: false, top: ds(1, 2, 345), back: ds(1, 3, 300), paused: null, speed: null, friNote: "No speed pulls this week." },
    { wk: 15, block: "Block 4 · Taper", rpe: "7", deload: false, top: ds(1, 2, 315), back: ds(1, 2, 285), paused: null, speed: null, friNote: "Taper: no pulls this Friday." },
    { wk: 16, block: "Block 4 · TEST", rpe: "9.5", deload: false, top: ds(1, 3, 345), back: null, paused: null, speed: null, friNote: "Test week: no pulls Friday." }
  ];

  var DL_PHASES = [
    { name: "Phase 2 · Hold through the cut", until: Date.UTC(2027, 6, 5),
      mon: "Top set ×3 at 330–345 (RPE ≤8.5) + 1 back-off ×3 at 90%. Add 5 lb only if the top set is RPE ≤8. No max attempts in June; the last 2 weeks before Jul 4, 2 sets total.",
      fri: "Speed pulls 3×3 @ ~240, straps.", target: "Keep 345×3 · stretch 355×3 ~late May",
      top: ["3"], back: ["3"], speedW: "240", speed: ["3", "3", "3"] },
    { name: "Phase 3 · Push at maintenance/surplus", until: Date.UTC(2027, 9, 4),
      mon: "3 weeks up + 1 deload. 5s → 4s → 3s, +5–10 lb/wk while RPE ≤8.5, then 2 back-offs at 90%. Test a triple every 2nd block.",
      fri: "Speed pulls 6×3 at 70–75% of Monday, straps.", target: "365×3 ~mid Aug · 385×3 ~early Oct",
      top: ["5"], back: ["5", "5"], speedW: "", speed: ["3", "3", "3", "3", "3", "3"] },
    { name: "Phase 4 · Peak to 405×3", until: Infinity,
      mon: "3 weeks of doubles/triples at 90–95% → 1-week taper → test. Stalled 2 blocks → 4 weeks of 5×5 at ~80%, then peak again.",
      fri: "Speed pulls 4×2 at ~70%, straps.", target: "405×3 ~Nov–Dec 2027",
      top: ["3"], back: ["3", "3"], speedW: "", speed: ["2", "2", "2", "2"] }
  ];

  var DL_RULES = [
    "Progress: all reps at or under the RPE cap → next week's weight. Top set 1.5+ RPE under the cap → add an extra 5 lb (max +10).",
    "Missed rep or over the cap: repeat the weight next week. Missed twice at the same weight: drop 10% and rebuild, or take the deload early.",
    "Bad week (sleep under 6 h, sick, foot or elbow pain over 3/10): skip the top set, do back-offs only. Not a miss.",
    "Back-offs RPE ≤8. Speed pulls: stop the set if a rep slows. Friday is never a heavy pull; if Monday went over the cap, skip squats and do speed pulls light or skip them.",
    "Deload every 4th week, or early after 2 misses or 2 Mondays of heavy-feeling warm-ups."
  ];

  function r5(n) { return Math.round(n / 5) * 5; }

  function dlWeekNum(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (!m) return 1;
    var t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    var wk = Math.floor((t - DL_START_UTC) / (7 * 86400000)) + 1;
    return wk < 1 ? 1 : wk;
  }

  function dlLadder(top, deload) {
    var steps = ["135×5", "185×3", "225×2"];
    if (!deload) {
      var a = r5(top * 0.8), b = r5(top * 0.9);
      if (a > 225) steps.push(a + "×1");
      if (b > 225 && b > a) steps.push(b + "×1");
    }
    return steps.join(" · ");
  }
  function dlSetText(s) { return s.sets === 1 ? s.w + "×" + s.reps : s.sets + "×" + s.reps + " @ " + s.w; }
  function dlTargets(s) { var o = []; for (var i = 0; i < s.sets; i++) o.push(String(s.reps)); return o; }

  function dlTemplates(iso) {
    var wk = dlWeekNum(iso);
    var w = wk <= DL_WEEKS.length ? DL_WEEKS[wk - 1] : null;
    if (w) {
      var mon = [{
        id: "mon-deadlift", name: "Deadlift", scheme: (w.deload ? "Deload " : "Top ") + dlSetText(w.top) + " · RPE ≤" + w.rpe,
        rowLabel: w.deload ? "Deload" : "Top", warmup: dlLadder(w.top.w, w.deload),
        weight: String(w.top.w), weightLabel: "TOTAL", setTargets: dlTargets(w.top),
        info: "Week " + w.wk + " · " + w.block + ". All reps at or under RPE " + w.rpe + " → next week's weight. Top set 1.5+ RPE under the cap → add an extra 5 lb. Missed rep or over the cap → repeat this weight. Pain over 3/10 or a bad week → skip the top set, back-offs only." +
          (w.wk === 14 ? " If 345×2 is RPE ≤8, test 350×3 on Mar 8." : "") +
          (w.wk === 16 ? " Test day. Short of 345×3? 345×2 or an AMRAP at 325 for 5+ still counts as on track." : "")
      }];
      if (w.back) mon.push({ id: "mon-dl-backoff", name: "Deadlift back-offs", scheme: dlSetText(w.back) + " · straps", rowLabel: "Back-off",
        weight: String(w.back.w), weightLabel: "TOTAL", setTargets: dlTargets(w.back),
        info: "RPE ≤8, straps for the elbow." + (w.paused ? " Blocks 1–2: the 2nd back-off is swapped for the paused deadlift." : "") });
      if (w.paused) mon.push({ id: "mon-dl-paused", name: "Paused deadlift", scheme: dlSetText(w.paused) + " · 2 s pause", rowLabel: "Paused",
        weight: String(w.paused.w), weightLabel: "TOTAL", setTargets: dlTargets(w.paused),
        info: "Straps. Back-off weight minus 20 lb. Pause 2 s just below the knee." });
      var fri = [];
      if (w.speed) fri.push({ id: "fri-deadlift", name: "Deadlift speed pulls", scheme: dlSetText(w.speed) + " · fast", rowLabel: "Speed",
        weight: String(w.speed.w), weightLabel: "TOTAL", setTargets: dlTargets(w.speed),
        info: "Straps. About 70% of Monday's top set. Fast reps, 60–90 s rest; stop the set if a rep slows. If Monday's top set went over the cap, do these light or skip them, and skip squats." + (w.friNote ? " " + w.friNote : "") });
      return { mon: mon, fri: fri, friNote: w.friNote, label: "Week " + w.wk + " · " + w.block };
    }
    var p = DL_PHASES[DL_PHASES.length - 1];
    var t = DL_START_UTC + (wk - 1) * 7 * 86400000;
    for (var i = 0; i < DL_PHASES.length; i++) { if (t < DL_PHASES[i].until) { p = DL_PHASES[i]; break; } }
    return {
      label: p.name,
      friNote: "",
      mon: [
        { id: "mon-deadlift", name: "Deadlift", scheme: p.name, rowLabel: "Top", warmup: "135×5 · 185×3 · 225×2 · ~80%×1 · ~90%×1",
          weight: "", weightLabel: "TOTAL", setTargets: p.top, info: p.mon + " Target: " + p.target + "." },
        { id: "mon-dl-backoff", name: "Deadlift back-offs", scheme: "90% · straps", rowLabel: "Back-off",
          weight: "", weightLabel: "TOTAL", setTargets: p.back, info: "RPE ≤8, straps for the elbow." }
      ],
      fri: [
        { id: "fri-deadlift", name: "Deadlift speed pulls", scheme: p.fri, rowLabel: "Speed",
          weight: p.speedW, weightLabel: "TOTAL", setTargets: p.speed, info: "Straps. Fast reps, stop the set if a rep slows. Never a heavy pull on Friday." }
      ]
    };
  }

  function rehab() {
    function r(id, name) { return { id: id, name: name, scheme: "3×10", rehab: true, weight: "", weightLabel: "lb", setTargets: ["10", "10", "10"], info: "" }; }
    return [r("rehab-calf", "DB calf raise"), r("rehab-forearm", "DB forearm curl"), r("rehab-cable", "Cable reach-across")];
  }
  function ex(id, name, scheme, targets, info, extra) {
    var o = { id: id, name: name, scheme: scheme, weight: "", weightLabel: "lb", setTargets: targets, info: info || "" };
    if (extra) for (var k in extra) o[k] = extra[k];
    return o;
  }
  function rep(n, v) { var o = []; for (var i = 0; i < n; i++) o.push(v); return o; }

  var DAY_META = [
    { id: "lowerA", short: "MON", dow: 1, title: "Lower A · Heavy Pull", copy: "Mon Lower A", cardio: false, notes: "Straps on back-offs and paused pulls. Warm-up ladder is on the deadlift card." },
    { id: "upperA", short: "WED", dow: 3, title: "Upper A · Upper Chest Heavy", copy: "Wed Upper A", cardio: true, notes: "Then 30–45 min on the StairMaster, conversational pace." },
    { id: "lowerB", short: "FRI", dow: 5, title: "Lower B · Volume", copy: "Fri Lower B", cardio: true, notes: "Keep this at about 70–75%. Do not turn it into a second heavy day. Optional 20 min easy cardio after, if you feel good." },
    { id: "upperB", short: "SAT", dow: 6, title: "Upper B · Delts, Arms & Upper Chest", copy: "Sat Upper B", cardio: true, notes: "Then 30–45 min on the StairMaster, conversational pace." }
  ];

  function isDeloadWeek(iso) {
    var wk = dlWeekNum(iso);
    if (wk <= DL_WEEKS.length) return !!DL_WEEKS[wk - 1].deload;
    /* later phases: 3 weeks up + 1 deload, counted from week 17 (Mar 9, 2027) */
    return (wk - 16) % 4 === 0;
  }

  function dayExercises(dayId, iso) {
    var dl = dlTemplates(iso);
    var deload = isDeloadWeek(iso);
    if (dayId === "lowerA") return dl.mon.concat([
      ex("mon-squat", "Barbell back squat", deload ? "2×8 @ 115 · deload" : "3×8 @ 115 · RPE 6–7", rep(deload ? 2 : 3, "8"),
        "Monday squat after the deadlift work: " + (deload ? "2×8" : "3×8") + " at about 115 lb, RPE 6–7. Add 5 lb when all reps are hit, round plates only, and keep it at or below Friday's squat weight minus 20 lb. Deload Mondays: 2×8. Firm flat shoes.", { weightLabel: "TOTAL" }),
      ex("mon-nordics", "Assisted Nordic curls", "3×5–8", rep(3, "5–8"), "3×5–8. Hamstrings to support the deadlift. Weight is assistance."),
      ex("mon-ghd", "GHD sit-ups", "3×10–15", rep(3, "10–15"), "3×10–15. Lower-ab emphasis if you can bias it.")
    ], rehab());
    if (dayId === "upperA") return [
      ex("wed-incline-press", "Incline DB press", "4×6–10", rep(4, "6–10"), "Or incline machine press. DB or machine only, never barbell."),
      ex("wed-cable-fly", "Low-to-high cable fly", "4×12", rep(4, "12")),
      ex("wed-incline-machine", "Incline machine bench", "4×8", rep(4, "8")),
      ex("wed-incline-curl", "Incline DB curl", "3×10", rep(3, "10")),
      ex("wed-ng-pulldown", "Neutral-grip lat pulldown", "3×10", rep(3, "10"))
    ].concat(rehab());
    if (dayId === "lowerB") return dl.fri.concat([
      ex("fri-squat", "Barbell back squat", deload ? "2×6–8 · light · RPE ~6" : "4×6–8 · RPE ~7", rep(deload ? 2 : 4, "6–8"),
        (deload ? "Deload: 2×6–8 light, about RPE 6. " : "4×6–8 at about RPE 7. ") + "Add 5–10 lb a week only while it stays around RPE 7. Add 5–10 lb a week only while it stays around RPE 7. If Monday's deadlift went over the cap, skip squats. Firm flat shoes. Stop if foot pain goes above 3/10 and swap to leg extension.", { weightLabel: "TOTAL" }),
      ex("fri-nordics", "Assisted Nordic curls", "3×5–8", rep(3, "5–8"), "3×5–8. Weight is assistance."),
      ex("fri-abs", "GHD sit-ups or hanging leg raises", "3×12", rep(3, "12"), "3×12.")
    ], rehab());
    return [
      ex("sat-incline-db2", "Incline DB press", "4×10–12", rep(4, "10–12")),
      ex("sat-cable-lateral", "Cable lateral raise", "4×12–15", rep(4, "12–15"), "Stay at the same weight and add reps toward 15 before going up."),
      ex("sat-incline-machine", "Incline machine bench", "4×6–8", rep(4, "6–8")),
      ex("sat-preacher-curl", "Preacher curl", "3×10", rep(3, "10")),
      ex("sat-reverse-fly", "Machine reverse fly", "3×15", rep(3, "15"))
    ].concat(rehab());
  }

  function dayGuidance(dayId, iso) {
    var meta = null, i;
    for (i = 0; i < DAY_META.length; i++) if (DAY_META[i].id === dayId) meta = DAY_META[i];
    var lines = [meta.notes];
    var exs = dayExercises(dayId, iso);
    var dl = dlTemplates(iso);
    if (dayId === "lowerA" || dayId === "lowerB") lines.push("Deadlift plan: " + dl.label);
    for (i = 0; i < exs.length; i++) {
      var e = exs[i];
      if (e.warmup) lines.push(e.name + " warm-up: " + e.warmup);
      if (e.info) lines.push(e.name + ": " + e.info);
    }
    if (dayId === "lowerA" || dayId === "lowerB") for (i = 0; i < DL_RULES.length; i++) lines.push(DL_RULES[i]);
    return lines;
  }

  /* ---------- names, history, prefill ---------- */
  function parseNum(s) {
    var t = String(s == null ? "" : s).trim();
    if (t === "") return null;
    var n = Number(t);
    return isFinite(n) ? n : null;
  }
  function fmtNum(n, digits) {
    var s = n.toFixed(digits);
    return s.replace(/\.0+$/, "").replace(/(\.[0-9]*?)0+$/, "$1");
  }
  function normExName(name) {
    var n = String(name).trim().toLowerCase().replace(/\s+/g, " ").replace(/^db /, "");
    if (n === "deadlift (top)" || n === "deadlift (baseline)") n = "deadlift";
    if (n === "deadlift back-off") n = "deadlift back-offs";
    if (n === "assisted nordic curl") n = "assisted nordic curls";
    if (n === "ghd sit-up" || n === "ghd sit-ups or hanging leg raises" || n === "abs") n = "ghd sit-ups";
    if (n === "forearm/wrist curl") n = "forearm curl";
    if (n === "machine preacher curl") n = "preacher curl";
    if (n === "back squat") n = "barbell back squat";
    if (n === "incline machine press") n = "incline machine bench";
    return n;
  }
  function lastHistForName(rows, name, needWeight, exId) {
    var key = normExName(name), best = null, bestEx = null;
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      if (normExName(row.exercise) !== key) continue;
      if (needWeight && parseNum(row.weight) == null) continue;
      if (!best || row.date > best.date) best = row;
      if (exId && row.ex === exId && (!bestEx || row.date > bestEx.date)) bestEx = row;
    }
    return bestEx || best;
  }
  function parseRepList(reps, sets) {
    var t = String(reps == null ? "" : reps).trim();
    if (t === "") return [];
    var out = [], i;
    if (t.indexOf("/") !== -1) {
      var parts = t.split("/");
      for (i = 0; i < parts.length; i++) { var n = parseNum(parts[i]); if (n != null) out.push(n); }
      return out;
    }
    var m = parseNum(t);
    if (m == null) return [];
    var count = sets > 0 ? sets : 1;
    for (i = 0; i < count; i++) out.push(m);
    return out;
  }
  function topOfTargets(targets) {
    var top = null;
    for (var i = 0; i < targets.length; i++) {
      var parts = String(targets[i]).replace(/[–—]/g, "-").split("-");
      var n = parseNum((parts[parts.length - 1] || "").replace(/[^0-9.]/g, ""));
      if (n != null) top = top == null ? n : Math.max(top, n);
    }
    return top;
  }
  function hitTopOfRange(row, top) {
    var reps = parseRepList(row.reps, row.sets);
    if (row.sets < 1 || reps.length < row.sets) return false;
    for (var i = 0; i < reps.length; i++) if (reps[i] < top) return false;
    return true;
  }
  /* Squat history is per day: rows tagged with ex id; older untagged squat rows count as Friday. */
  function lastSquat(rows, exId) {
    var best = null;
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (normExName(r.exercise) !== "barbell back squat") continue;
      var tag = r.ex || "fri-squat";
      if (tag !== exId) continue;
      if (parseNum(r.weight) == null) continue;
      if (!best || r.date > best.date) best = r;
    }
    return best;
  }
  function fridayWorking(rows) {
    var f = lastSquat(rows, "fri-squat");
    var w = f ? parseNum(f.weight) : null;
    return w == null || w <= 105 ? 135 : w;
  }

  function weightStep(e) {
    var n = normExName(e.name);
    if (n.indexOf("cable") !== -1 || n.indexOf("machine") !== -1 || n.indexOf("pulldown") !== -1 || n.indexOf("leg extension") !== -1 || n.indexOf("preacher") !== -1) return 10;
    return 5;
  }

  /* Current prescriptions given in chat; used only until the exercise is logged on/after asOf. */
  var PRESCRIBED = {
    "rehab-calf": { weight: "60", asOf: "2026-12-12" },
    "rehab-forearm": { weight: "20", asOf: "2026-12-12" },
    "rehab-cable": { weight: "30", asOf: "2026-12-12" }
  };

  function suggestedWeight(e, rows) {
    if (DL_IDS.indexOf(e.id) !== -1) return null;
    var last = lastHistForName(rows, e.name, true, e.id);
    var pres = PRESCRIBED[e.id];
    if (pres && (!last || last.date < pres.asOf)) return pres.weight;
    if (e.id === "fri-squat" || e.id === "mon-squat") {
      var sl = lastSquat(rows, e.id);
      var base = sl ? parseNum(sl.weight) : null;
      var next;
      if (e.id === "fri-squat") {
        if (base == null || base <= 105) return "135";
        /* the 4th set (added 12/12) is not required for "all reps hit" while the last log had 3 sets */
        var tg = e.setTargets;
        if (sl.sets === 3 && tg.length === 4) tg = tg.slice(0, 3);
        var top = topOfTargets(tg);
        next = top != null && hitTopOfRange(sl, top) ? base + 5 : base;
      } else {
        if (base == null) next = 115;
        else next = hitTopOfRange(sl, 8) ? base + 5 : base;
        var fw = fridayWorking(rows);
        var cap = fw - 20;
        if (next > cap) next = cap;
      }
      if (next % 5 !== 0) next = Math.floor(next / 5) * 5;
      return fmtNum(Math.max(0, next), 1);
    }
    if (!last) return null;
    var lastW = parseNum(last.weight);
    if (lastW == null) return null;
    if (e.rehab) return fmtNum(lastW, 1);
    var top = topOfTargets(e.setTargets.length ? e.setTargets : [e.scheme]);
    var bump = top != null && hitTopOfRange(last, top);
    if (!bump) return fmtNum(lastW, 1);
    var isAssist = normExName(e.name).indexOf("nordic") !== -1;
    var next = isAssist ? Math.max(0, lastW - 5) : lastW + weightStep(e);
    if (next % 5 !== 0) next = r5(next);
    return fmtNum(next, 1);
  }

  /* Build a fresh draft for a day. rows = history rows strictly before iso are used for prefill. */
  function freshDraft(dayId, iso, allRows) {
    var rows = allRows.filter(function (r) { return r.date < iso; });
    var exs = dayExercises(dayId, iso);
    var d = { date: iso, touched: false, ex: {}, cardio: { type: "StairMaster", min: "" } };
    exs.forEach(function (e) {
      var w = DL_IDS.indexOf(e.id) !== -1 ? e.weight : (suggestedWeight(e, rows) || "");
      d.ex[e.id] = { w: w, reps: e.setTargets.map(function () { return ""; }), done: e.setTargets.map(function () { return false; }) };
    });
    return d;
  }

  /* ---------- export text (same format as the canvas "Copy for bot") ---------- */
  var SHORT = {
    "Incline machine bench": "Incline machine", "DB calf raise": "Calf raise", "DB forearm curl": "Forearm curl",
    "Assisted Nordic curls": "Nordics", "GHD sit-ups": "GHD", "GHD sit-ups or hanging leg raises": "Abs",
    "Deadlift speed pulls": "DL speed", "Deadlift back-offs": "DL back-off", "Paused deadlift": "Paused DL",
    "Leg extension": "Leg ext", "Barbell back squat": "Squat"
  };
  function shortExName(name) { return SHORT[name] || name; }
  function filledReps(reps) { return reps.filter(function (r) { return String(r).trim() !== ""; }).map(function (r) { return String(r).trim(); }); }

  function buildSummary(date, dayId, draft) {
    var meta = null, i;
    for (i = 0; i < DAY_META.length; i++) if (DAY_META[i].id === dayId) meta = DAY_META[i];
    var exs = dayExercises(dayId, draft.date || date);
    var parts = [];
    exs.forEach(function (e) {
      var st = draft.ex[e.id];
      if (!st) return;
      var filled = filledReps(st.reps);
      var w = String(st.w || "").trim();
      if (filled.length === 0) return;
      var chunk = shortExName(e.name);
      if (w !== "") chunk += " " + w + " lb";
      if (filled.length > 0) chunk += " " + filled.join("/");
      parts.push(chunk);
    });
    var c = draft.cardio;
    if (meta.cardio && c && parseNum(c.min) != null) parts.push("Cardio " + ((c.type || "").trim() || "Cardio") + " " + String(c.min).trim() + " min");
    var head = date + " " + meta.copy + ": ";
    return parts.length > 0 ? head + parts.join("; ") : head + "no sets entered";
  }

  function sessionRows(dayId, draft) {
    var rows = [];
    dayExercises(dayId, draft.date).forEach(function (e) {
      var st = draft.ex[e.id];
      if (!st) return;
      var filled = filledReps(st.reps);
      if (filled.length === 0) return;
      rows.push({ date: draft.date, ex: e.id, exercise: e.name, sets: filled.length, reps: filled.join("/"), weight: String(st.w || "").trim() });
    });
    return rows;
  }

  /* ---------- seed history (exercise names and weights only) ---------- */
  function R(date, exercise, sets, reps, weight, ex) { var o = { date: date, exercise: exercise, sets: sets, reps: reps, weight: weight }; if (ex) o.ex = ex; return o; }
  var SEED = [
    R("2026-11-23", "Deadlift", 1, "5", "300"), R("2026-11-23", "Deadlift back-offs", 1, "5", "270"), R("2026-11-23", "Paused deadlift", 1, "5", "250"),
    R("2026-11-23", "Leg extension", 3, "10", "20"), R("2026-11-23", "Assisted Nordic curls", 3, "5", "42.5"), R("2026-11-23", "GHD sit-ups", 3, "5", ""),
    R("2026-11-23", "DB calf raise", 3, "10", "20"), R("2026-11-23", "DB forearm curl", 3, "10", "10"), R("2026-11-23", "Cable reach-across", 3, "10", "10"),
    R("2026-11-25", "Incline DB press", 3, "12", "50", "wed-incline-press"), R("2026-11-25", "Low-to-high cable fly", 3, "12", "30"), R("2026-11-25", "Incline DB curl", 3, "10", "25"),
    R("2026-11-25", "Neutral-grip lat pulldown", 3, "10", "100"), R("2026-11-25", "DB calf raise", 3, "10", "40"), R("2026-11-25", "DB forearm curl", 3, "10", "10"), R("2026-11-25", "Cable reach-across", 3, "10", "20"),
    R("2026-11-27", "Deadlift speed pulls", 6, "3", "215"), R("2026-11-27", "Barbell back squat", 3, "6", "105"), R("2026-11-27", "Assisted Nordic curls", 3, "6", "42.5"),
    R("2026-11-27", "GHD sit-ups or hanging leg raises", 3, "8", ""), R("2026-11-27", "DB calf raise", 3, "10", "40"), R("2026-11-27", "DB forearm curl", 3, "10", "15"), R("2026-11-27", "Cable reach-across", 3, "10", "20"),
    R("2026-11-28", "Incline DB press", 3, "12/12/12", "55", "sat-incline-db2"), R("2026-11-28", "Cable lateral raise", 4, "12/12/12/12", "20"), R("2026-11-28", "Incline machine bench", 3, "5/5/5", "70"),
    R("2026-11-28", "Preacher curl", 3, "10/10/10", "60"), R("2026-11-28", "Machine reverse fly", 3, "15/15/15", "70"),
    R("2026-11-30", "Deadlift", 1, "5", "315"), R("2026-11-30", "Deadlift back-offs", 1, "5", "285"), R("2026-11-30", "Paused deadlift", 1, "5", "275"),
    R("2026-11-30", "Leg extension", 3, "10/10/10", "40"), R("2026-11-30", "Assisted Nordic curls", 3, "8/8/8", "40"), R("2026-11-30", "GHD sit-ups", 3, "10/10/10", ""),
    R("2026-11-30", "DB calf raise", 3, "10/10/10", "40"), R("2026-11-30", "DB forearm curl", 3, "10/10/10", "15"), R("2026-11-30", "Cable reach-across", 3, "10/10/10", "20"),
    R("2026-12-05", "Incline DB press", 3, "12/12/12", "60", "sat-incline-db2"), R("2026-12-05", "Cable lateral raise", 4, "12/12/12/12", "20"), R("2026-12-05", "Incline machine bench", 3, "8/8/8", "70"),
    R("2026-12-05", "Preacher curl", 3, "10/10/10", "70"), R("2026-12-05", "Machine reverse fly", 3, "15/15/15", "80"),
    R("2026-12-05", "DB calf raise", 3, "10/10/10", "60"), R("2026-12-05", "DB forearm curl", 3, "10/10/10", "20"), R("2026-12-05", "Cable reach-across", 3, "10/10/10", "20"),
    R("2026-12-07", "Deadlift", 1, "5", "325"), R("2026-12-07", "Deadlift back-offs", 1, "5", "295"), R("2026-12-07", "Paused deadlift", 1, "5", "275"),
    R("2026-12-07", "Leg extension", 3, "12/12/12", "40"), R("2026-12-07", "Assisted Nordic curls", 3, "8/8/8", "35"), R("2026-12-07", "GHD sit-ups", 2, "10/10", ""),
    R("2026-12-07", "DB calf raise", 3, "10/10/10", "60"), R("2026-12-07", "DB forearm curl", 3, "10/10/10", "20"), R("2026-12-07", "Cable reach-across", 3, "10/10/10", "20"),
    R("2026-12-08", "Incline DB press", 4, "10/10/10/10", "60", "wed-incline-press"), R("2026-12-08", "Low-to-high cable fly", 4, "12/12/12/12", "30"), R("2026-12-08", "Incline machine bench", 4, "8/8/8/8", "70"),
    R("2026-12-08", "Incline DB curl", 3, "10/10/10", "25"), R("2026-12-08", "Neutral-grip lat pulldown", 3, "10/10/10", "100"),
    R("2026-12-11", "Deadlift speed pulls", 6, "3/3/3/3/3/3", "225"), R("2026-12-11", "Barbell back squat", 3, "6/6/6", "135"), R("2026-12-11", "Assisted Nordic curls", 3, "8/8/8", "35"),
    R("2026-12-11", "GHD sit-ups or hanging leg raises", 3, "8/8/8", ""), R("2026-12-11", "DB calf raise", 3, "10/10/10", "45"), R("2026-12-11", "DB forearm curl", 3, "10/10/10", "20"), R("2026-12-11", "Cable reach-across", 3, "10/10/10", "30")
  ];
  var SEED_CARDIO = [
    { date: "2026-11-25", type: "Rower", minutes: 5 }, { date: "2026-11-27", type: "Rower", minutes: 10 }, { date: "2026-11-28", type: "Rower", minutes: 15 }
  ];

  root.TP = {
    DAY_META: DAY_META, DL_IDS: DL_IDS, SEED: SEED, SEED_CARDIO: SEED_CARDIO,
    dayExercises: dayExercises, isDeloadWeek: isDeloadWeek, dayGuidance: dayGuidance, freshDraft: freshDraft, buildSummary: buildSummary, sessionRows: sessionRows,
    parseNum: parseNum, normExName: normExName, filledReps: filledReps, suggestedWeight: suggestedWeight, dlWeekNum: dlWeekNum
  };
  if (typeof module !== "undefined" && module.exports) module.exports = root.TP;
})(typeof window !== "undefined" ? window : globalThis);
