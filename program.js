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
    /* 12/13: deload dropped from Mon 12/14; whole plan from here on moved one week earlier. Holiday notes stay on the 12/25 and 1/1 Fridays. */
    { wk: 4, block: B2, rpe: "8.5", deload: false, top: ds(1, 4, 335), back: ds(1, 4, 300), paused: ds(1, 4, 280), speed: ds(4, 3, 235), friNote: "" },
    { wk: 5, block: B2, rpe: "8.5", deload: false, top: ds(1, 4, 340), back: ds(1, 4, 305), paused: ds(1, 4, 285), speed: ds(4, 3, 240), friNote: "Christmas: move Friday to Thu Dec 24 or Sat Dec 26." },
    { wk: 6, block: B2, rpe: "8.5", deload: false, top: ds(1, 4, 345), back: ds(1, 4, 310), paused: ds(1, 4, 290), speed: ds(4, 3, 240), friNote: "New Year's Day: move Friday to Thu Dec 31 or Sat Jan 2." },
    { wk: 7, block: "Block 2 · Deload", rpe: "6", deload: true, top: ds(3, 3, 275), back: null, paused: null, speed: null, friNote: "Deload: no speed pulls; squats unchanged." },
    /* 1/1/2027 (approved by Danny after 350x4 on Dec 28): Block 3 tops +5 lb (360/365/370), back-offs 325/330/335; Mar 1 test 375x3, floor 365x3. Speed pulls unchanged. */
    { wk: 8, block: B3, rpe: "9", deload: false, top: ds(1, 3, 360), back: ds(2, 3, 325), paused: null, speed: ds(4, 3, 250), friNote: "" },
    { wk: 9, block: B3, rpe: "9", deload: false, top: ds(1, 3, 365), back: ds(2, 3, 330), paused: null, speed: ds(4, 3, 250), friNote: "" },
    { wk: 10, block: B3, rpe: "9", deload: false, top: ds(1, 3, 370), back: ds(2, 3, 335), paused: null, speed: ds(4, 3, 255), friNote: "" },
    { wk: 11, block: "Block 3 · Deload", rpe: "6", deload: true, top: ds(3, 2, 285), back: null, paused: null, speed: null, friNote: "Deload: no speed pulls; squats unchanged." },
    { wk: 12, block: B4, rpe: "9", deload: false, top: ds(1, 3, 365), back: ds(1, 3, 330), paused: null, speed: ds(3, 3, 255), friNote: "" },
    { wk: 13, block: B4, rpe: "9", deload: false, top: ds(1, 2, 375), back: ds(1, 3, 330), paused: null, speed: null, friNote: "No speed pulls this week." },
    { wk: 14, block: "Block 4 · Taper", rpe: "7", deload: false, top: ds(1, 2, 335), back: ds(1, 2, 300), paused: null, speed: null, friNote: "Taper: no pulls this Friday." },
    { wk: 15, block: "Block 4 · TEST", rpe: "9.5", deload: false, top: ds(1, 3, 375), back: null, paused: null, speed: null, friNote: "Test week: no pulls Friday." }
  ];


  var DL_PHASES = [
    { name: "Phase 2 · Hold through the cut", until: Date.UTC(2027, 5, 28),
      mon: "Top set ×3 at 350–365 (RPE ≤8.5) + 1 back-off ×3 at 90%. Add 5 lb only if the top set is RPE ≤8. No max attempts in June; the last 2 weeks before Jul 4, 2 sets total.",
      fri: "Speed pulls 3×3 @ ~255, straps.", target: "Keep 365×3 · stretch 375×3 ~late May",
      top: ["3"], back: ["3"], speedW: "240", speed: ["3", "3", "3"] },
    { name: "Phase 3 · Push at maintenance/surplus", until: Date.UTC(2027, 8, 27),
      mon: "3 weeks up + 1 deload. 5s → 4s → 3s, +5–10 lb/wk while RPE ≤8.5, then 2 back-offs at 90%. Test a triple every 2nd block.",
      fri: "Speed pulls 6×3 at 70–75% of Monday, straps.", target: "380×3 ~early Aug · 390×3 ~late Sep",
      top: ["5"], back: ["5", "5"], speedW: "", speed: ["3", "3", "3", "3", "3", "3"] },
    { name: "Phase 4 · Peak to 405×3", until: Infinity,
      mon: "3 weeks of doubles/triples at 90–95% → 1-week taper → test. Stalled 2 blocks → 4 weeks of 5×5 at ~80%, then peak again.",
      fri: "Speed pulls 4×2 at ~70%, straps.", target: "405×3 ~Nov–Dec 2027",
      top: ["3"], back: ["3", "3"], speedW: "", speed: ["2", "2", "2", "2"] }
  ];

  var DL_RULES = [
    "Progress: all reps at or under the RPE cap → next week's weight. Top set 1.5+ RPE under the cap → add an extra 5 lb (max +10).",
    "Missed rep or over the cap: repeat the weight next week. Missed twice at the same weight: drop 10% and rebuild, or take the deload early.",
    "Bad week (sleep under 6 h, sick, elbow pain over 3/10): skip the top set, do back-offs only. Not a miss.",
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
    var steps = ["135×5", "225×3"];
    if (!deload && top > 300) steps.push("275×1");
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
          (w.wk === 13 ? " Feb 15 375×2 decides the Mar 1 test: RPE ≤8 → test 375×3; otherwise test the 365×3 floor." : "") +
          (w.wk === 15 ? " Test day. Target 375×3; 365×3 is the floor and still counts as on track. Below 365×3: 365×2 or an AMRAP at 345 for 5+." : "")
      }];
      if (w.back) mon.push({ id: "mon-dl-backoff", name: "Deadlift back-offs", scheme: dlSetText(w.back) + " · straps", rowLabel: "Back-off",
        weight: String(w.back.w), weightLabel: "TOTAL", setTargets: dlTargets(w.back),
        info: "RPE ≤8, straps for the elbow." });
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
        { id: "mon-deadlift", name: "Deadlift", scheme: p.name, rowLabel: "Top", warmup: "135×5 · 225×3 · 275×1",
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
  /* New program from Wed 12/16/2026: calves and forearms 2 sets; reach-across removed. */
  var NEW_PROGRAM_FROM = "2026-12-15";
  function calvesForearms(calves) {
    var out = [];
    if (calves) out.push({ id: "rehab-calf", name: "DB calf raise", scheme: "2×10", rehab: true, weight: "", weightLabel: "lb", setTargets: ["10", "10"], info: "" });
    out.push({ id: "rehab-forearm", name: "DB forearm curl", scheme: "2×10", rehab: true, weight: "", weightLabel: "lb", setTargets: ["10", "10"], info: "" });
    return out;
  }
  function ex(id, name, scheme, targets, info, extra) {
    var o = { id: id, name: name, scheme: scheme, weight: "", weightLabel: "lb", setTargets: targets, info: info || "" };
    if (extra) for (var k in extra) o[k] = extra[k];
    return o;
  }
  function rep(n, v) { var o = []; for (var i = 0; i < n; i++) o.push(v); return o; }

  var DAY_META = [
    { id: "lowerA", short: "MON", dow: 1, title: "Lower A · Heavy Pull", copy: "Mon Lower A", cardio: false, notes: "Straps on back-offs. Warm-up ladder is on the deadlift card." },
    { id: "upperA", short: "WED", dow: 3, title: "Upper A · Upper Chest Heavy", copy: "Wed Upper A", cardio: true, notes: "Then 15–20 min on the StairMaster, conversational pace." },
    { id: "lowerB", short: "FRI", dow: 5, title: "Lower B · Volume", copy: "Fri Lower B", cardio: true, notes: "Keep this at about 70–75%. Do not turn it into a second heavy day. Optional 15–20 min easy cardio after, if you feel good." },
    { id: "upperB", short: "SAT", dow: 6, title: "Upper B · Delts, Arms & Upper Chest", copy: "Sat Upper B", cardio: true, notes: "Then 15–20 min on the StairMaster, conversational pace." }
  ];

  function isDeloadWeek(iso) {
    var wk = dlWeekNum(iso);
    if (wk <= DL_WEEKS.length) return !!DL_WEEKS[wk - 1].deload;
    /* later phases: 3 weeks up + 1 deload, counted from week 16 (Mar 8, 2027) */
    return (wk - 15) % 4 === 0;
  }

  function oldDayExercises(dayId, iso) {
    var dl = dlTemplates(iso);
    if (dayId === "lowerA") return dl.mon.concat([
      ex("mon-squat", "Barbell back squat", "3×5 @ 135 · RPE 6–7", rep(3, "5"),
        "Monday squat after the deadlift work: 3×5 at 135 lb, RPE 6–7, every week including deadlift deload weeks. Monday and Friday share the same squat weight. Hold 135 for 3 full weeks (Mon 12/14 through Fri 1/1). From Mon 1/4, add 5 lb when all reps are hit, round plates only.", { weightLabel: "TOTAL" }),
      ex("mon-nordics", "Assisted Nordic curls", "3×5–8", rep(3, "5–8"), "3×5–8. Hamstrings to support the deadlift. Weight is assistance."),
      ex("mon-ghd", "GHD sit-ups", "3×10–15", rep(3, "10–15"), "3×10–15. Lower-ab emphasis if you can bias it."),
      ex("mon-machine-lateral", "Machine lateral raise", "4×12–15", rep(4, "12–15"), "Machines go up 10 lb; if the jump is too big, add reps first."),
    ], rehab());
    if (dayId === "upperA") return [
      ex("wed-incline-press", "Incline DB press", "4×6–10", rep(4, "6–10"), "Or incline machine press. DB or machine only, never barbell."),
      ex("wed-cable-fly", "Low-to-high cable fly", "4×12", rep(4, "12")),
      ex("wed-incline-machine", "Incline machine bench", "4×8", rep(4, "8")),
      ex("wed-cable-lateral", "Cable lateral raise", "4×12–15", rep(4, "12–15"), "Reach 15 reps on all sets before adding weight."),
      ex("wed-incline-curl", "Incline DB curl", "3×10", rep(3, "10")),
      ex("wed-ng-pulldown", "Neutral-grip lat pulldown", "3×10", rep(3, "10"))
    ].concat(rehab());
    if (dayId === "lowerB") return dl.fri.concat([
      ex("fri-squat", "Barbell back squat", "4×5 @ 135 · RPE ~7", rep(4, "5"),
        "4×5 @ 135, about RPE 7, every week including deadlift deload weeks. " + "Monday and Friday share the same squat weight. " + "Hold 135 for 3 full weeks (Mon 12/14 through Fri 1/1). From Mon 1/4, add 5 lb when all reps are hit, while it stays around RPE 7. If Monday's deadlift went over the cap, skip squats.", { weightLabel: "TOTAL" }),
      ex("fri-nordics", "Assisted Nordic curls", "3×5–8", rep(3, "5–8"), "3×5–8. Weight is assistance."),
      ex("fri-abs", "GHD sit-ups or hanging leg raises", "3×12", rep(3, "12"), "3×12."),
      ex("fri-machine-lateral", "Machine lateral raise", "4×12–15", rep(4, "12–15"), "Machines go up 10 lb; if the jump is too big, add reps first."),
    ], rehab());
    return [
      ex("sat-incline-db2", "Incline DB press", "4×10–12", rep(4, "10–12")),
      ex("sat-cable-lateral", "Cable lateral raise", "4×12–15", rep(4, "12–15"), "Reach 15 reps on all sets before adding weight."),
      ex("sat-incline-machine", "Incline machine bench", "4×6–8", rep(4, "6–8")),
      ex("sat-preacher-curl", "Preacher curl", "3×10", rep(3, "10")),
      ex("sat-reverse-fly", "Machine reverse fly", "3×15", rep(3, "15"))
    ].concat(rehab());
  }

  function newDayExercises(dayId, iso) {
    var dl = dlTemplates(iso);
    if (dayId === "lowerA") return dl.mon.concat([
      ex("mon-squat", "Barbell back squat", "3×5 · RPE 6–7", rep(3, "5"), "", { weightLabel: "TOTAL" }),
      ex("mon-nordics", "Assisted Nordic curls", "3×5–8", rep(3, "5–8"), ""),
      ex("mon-cable-lateral", "Machine lateral raise", "4×12–15", rep(4, "12–15"), ""),
      ex("mon-preacher-curl", "Preacher curl", "3×10–12", rep(3, "10–12"), "")
    ], calvesForearms(true));
    if (dayId === "upperA") return [
      ex("wed-incline-press", "Incline DB press", "4×6–8", rep(4, "6–8"), ""),
      ex("wed-incline-machine", "Incline machine bench", "4×10–12", rep(4, "10–12"), ""),
      ex("wed-machine-lateral", "Machine lateral raise", "3×8–10 · last set drop set", rep(3, "8–10"), "Last set: drop 20 lb to failure, then drop again."),
      ex("wed-reverse-fly", "Machine reverse fly", "3×15", rep(3, "15"), ""),
      ex("wed-pullover", "Pullover machine", "3×10–12", rep(3, "10–12"), "")
    ].concat(calvesForearms(false));
    if (dayId === "lowerB") return dl.fri.concat([
      ex("fri-squat", "Barbell back squat", "4×5 · RPE ~7", rep(4, "5"), "", { weightLabel: "TOTAL" }),
      ex("fri-nordics", "Assisted Nordic curls", "3×5–8", rep(3, "5–8"), ""),
      ex("fri-machine-lateral", "Machine lateral raise", "4×12–15", rep(4, "12–15"), "")
    ], calvesForearms(true));
    return [
      ex("sat-incline-db2", "Incline DB press", "4×10–12", rep(4, "10–12"), ""),
      ex("sat-incline-machine", "Incline machine bench", "4×6–8", rep(4, "6–8"), ""),
      ex("sat-cable-lateral", "Machine lateral raise", "3×8–10 · last set drop set", rep(3, "8–10"), "Last set: drop 20 lb to failure, then drop again."),
      ex("sat-pullover", "Pullover machine", "4×10–12", rep(4, "10–12"), ""),
      ex("sat-db-curl", "DB curl", "4×10", rep(4, "10"), "")
    ].concat(calvesForearms(false));
  }

  /* Dates before Wed 12/16/2026 keep the previous program, so past drafts and sessions stay as they were. */
  function dayExercises(dayId, iso) {
    if (iso && String(iso) < NEW_PROGRAM_FROM) return oldDayExercises(dayId, iso);
    return newDayExercises(dayId, iso);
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
  /* 12/28: all lateral raises are machine laterals. Monday 12/21 and 12/28 machine laterals were saved on the cable lateral card.
     From the new program on, a cable lateral row at a machine stack weight (not the 20/22 cable weights) counts as a machine lateral raise. */
  function lateralName(row) {
    var n = normExName(row && row.exercise);
    if (n !== "cable lateral raise" || !row || String(row.date) < NEW_PROGRAM_FROM) return n;
    var w = parseNum(row.weight);
    if (row.ex === "mon-cable-lateral" || row.ex === "sat-cable-lateral") {
      if (w == null || w >= 33) return "machine lateral raise";
    } else if (w != null && w >= 33) return "machine lateral raise";
    return n;
  }
  /* 12/15: Wed and Sat incline presses are heavy/light variants tracked separately.
     A history row belongs to a variant by its card id; rows without an id go by the weekday of their date (Wed / Sat). */
  var VARIANTS = { "wed-incline-press": 1, "sat-incline-db2": 1, "wed-incline-machine": 1, "sat-incline-machine": 1 };
  var VARIANT_IDS = {
    "incline db press": { 3: "wed-incline-press", 6: "sat-incline-db2" },
    "incline machine bench": { 3: "wed-incline-machine", 6: "sat-incline-machine" }
  };
  function rowVariant(row) {
    if (row.ex && VARIANTS[row.ex]) return row.ex;
    var byDow = VARIANT_IDS[normExName(row.exercise)];
    if (!byDow) return null;
    if (row.ex && /^(wed|sat)-/.test(row.ex)) return row.ex;
    /* Upper A done on Tue 12/8 (not Wed): its incline machine row has no card id. */
    if (row.date === "2026-12-08" && normExName(row.exercise) === "incline machine bench") return "wed-incline-machine";
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(row.date));
    if (!m) return null;
    return byDow[new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay()] || null;
  }
  function lastHistForName(rows, name, needWeight, exId) {
    if (exId && VARIANTS[exId]) return lastHistForVariant(rows, exId, needWeight);
    var key = normExName(name), best = null, bestEx = null;
    var nameOf = key === "machine lateral raise" ? lateralName : function (r) { return normExName(r.exercise); };
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      if (nameOf(row) !== key) continue;
      if (needWeight && parseNum(row.weight) == null) continue;
      if (!best || row.date > best.date) best = row;
      if (exId && row.ex === exId && (!bestEx || row.date > bestEx.date)) bestEx = row;
    }
    return bestEx || best;
  }
  function lastHistForVariant(rows, exId, needWeight) {
    var best = null;
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      if (rowVariant(row) !== exId) continue;
      if (needWeight && parseNum(row.weight) == null) continue;
      if (!best || row.date > best.date) best = row;
    }
    return best;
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
  /* Monday and Friday share one squat weight: latest squat session on either day (before the draft date). */
  function squatSessions(rows) {
    return rows.filter(function (r) { return normExName(r.exercise) === "barbell back squat" && parseNum(r.weight) != null; })
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  }
  /* Dec 22 plan (55 lb bar): Mon 12/21 155, Fri 12/25 165, then 175/185/195 (+10 lb/wk), then +5 lb/wk when all 5s hit; Mon & Fri share weight from 12/28 on. */
  var SQUAT_RAMP = { "2026-12-21": 155, "2026-12-28": 175, "2027-01-04": 185, "2027-01-11": 195 };
  function weekMonday(iso) {
    var d = new Date(iso + "T12:00:00");
    var dow = d.getDay();
    d.setDate(d.getDate() - (dow === 0 ? 6 : dow - 1));
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  function weightStep(e) {
    var n = normExName(e.name);
    /* 12/26: pullover stack goes up by 20, not 10. */
    if (n.indexOf("pullover") !== -1) return 20;
    if (n.indexOf("cable") !== -1 || n.indexOf("machine") !== -1 || n.indexOf("pulldown") !== -1 || n.indexOf("leg extension") !== -1 || n.indexOf("preacher") !== -1) return 10;
    return 5;
  }

  /* Current prescriptions given in chat; used only until the exercise is logged on/after asOf. */
  var PRESCRIBED = {
    /* 12/28: Friday 12/25 calves were 100. */
    "rehab-calf": { weight: "100", asOf: "2026-12-27" },
    "rehab-forearm": { weight: "25", asOf: "2026-12-26" },
    "rehab-cable": { weight: "30", asOf: "2026-12-12" },
    "wed-cable-lateral": { weight: "20", asOf: "2026-12-12" },
    /* 12/15: heavy/light incline variants, each seeded until that variant is logged on/after 12/16. */
    "wed-incline-press": { weight: "70", asOf: "2026-12-15" },
    "sat-incline-db2": { weight: "65", asOf: "2026-12-26" },
    "wed-incline-machine": { weight: "65", asOf: "2026-12-15" },
    "sat-incline-machine": { weight: "75", asOf: "2026-12-26" },
    /* 12/15: 12/14 laterals were cable 20/side 4x15 (saved on the phone as machine lateral); machine lateral is 60. */
    /* 12/25: lower-day machine laterals are one group, next 77. Upper-day machine laterals are one group, one plate lighter, next 66. */
    /* 12/30: upper days go heavy, 3×8–10 with a last-set drop set. Wednesday 12/30 was 77 for 8s, so upper days start at 77. */
    "wed-machine-lateral": { weight: "77", asOf: "2026-12-30" },
    "fri-machine-lateral": { weight: "77", asOf: "2026-12-26" },
    /* 12/28: all laterals are machine laterals. Monday hit 66 for 15s on 12/21 and 12/28, so the next lower-day stack plate is 77. */
    "mon-cable-lateral": { weight: "77", asOf: "2026-12-29" },
    /* 12/28: Monday preacher follows 12/21 at 80 for 12s, so 90. Saturday 12/26 preacher at 50 was the DB-curl substitute. */
    "mon-preacher-curl": { weight: "90", asOf: "2026-12-27" },
    /* 12/28: Friday 12/25 nordics were 20 lb assist for 8s, so Monday assist is 15. */
    "mon-nordics": { weight: "15", asOf: "2026-12-27" },
    /* 1/1: Monday 12/28 nordics were 15 lb assist for 8s, so Friday assist is 10. A phone missing that Monday log would otherwise keep 15. */
    "fri-nordics": { weight: "10", asOf: "2026-12-29" },
    /* 12/26 Upper B: 12/19 inclines were done in the wrong order, so go back to machine-first weights (75, then DB 65). Pullover follows 140 x 12 on 12/23. */
    /* 12/28: Saturday laterals are machine laterals, same weight as Monday. The 12/26 88 was a one-off heavy day. */
    "sat-cable-lateral": { weight: "77", asOf: "2026-12-30" },
    /* 1/2: Wednesday 12/30 pullover was 120 for 12s, so the next pullover is 140. A phone missing that Wednesday log would otherwise keep 120. */
    "sat-pullover": { weight: "140", asOf: "2026-12-31" },
    "sat-db-curl": { weight: "35", asOf: "2026-12-26" },
    /* 12/23: hold reverse fly at 90 after the barely completed 12/15 sets; pullover goes to 130 after 120 x 12 on 12/19. */
    "wed-reverse-fly": { weight: "90", asOf: "2026-12-16" },
    "wed-pullover": { weight: "120", asOf: "2026-12-27" }
  };

  function suggestedWeight(e, rows) {
    if (DL_IDS.indexOf(e.id) !== -1) return null;
    var last = lastHistForName(rows, e.name, true, e.id);
    var pres = PRESCRIBED[e.id];
    if (pres && (!last || last.date < pres.asOf)) {
      /* 12/30: upper-day laterals (Wed/Sat) progress as one group, so a Saturday whose own last session is before 12/30
         still follows a newer Wednesday upper-day result instead of the 77 prescription. */
      var upperLogged = (e.id === "wed-machine-lateral" || e.id === "sat-cable-lateral") && rows.some(function (r) {
        if (String(r.date) < pres.asOf || lateralName(r) !== "machine lateral raise" || parseNum(r.weight) == null) return false;
        if (r.ex === "wed-machine-lateral" || r.ex === "sat-cable-lateral") return true;
        if (r.ex) return false;
        var dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(r.date));
        if (!dm) return false;
        var dow = new Date(Date.UTC(+dm[1], +dm[2] - 1, +dm[3])).getUTCDay();
        return dow === 3 || dow === 6;
      });
      if (!upperLogged) return pres.weight;
    }
    if (e.id === "fri-squat" || e.id === "mon-squat") {
      var ss = squatSessions(rows).filter(function (r) { return r.date >= "2026-12-12"; });
      var lastS = ss.length ? ss[ss.length - 1] : null;
      var lw = lastS ? parseNum(lastS.weight) : 135;
      var wkMon = e.forDate ? weekMonday(e.forDate) : null;
      var w;
      /* Fri 12/25 jumps to 165 after easy Mon 12/21 155; otherwise Mon and Fri share the same weight within a week */
      if (e.id === "fri-squat" && wkMon === "2026-12-21") {
        w = (!lastS || hitTopOfRange(lastS, 5)) ? Math.max(165, lw) : lw;
      } else if (lastS && wkMon && weekMonday(lastS.date) === wkMon) {
        w = lw;
      } else if (wkMon && SQUAT_RAMP[wkMon] != null) {
        w = (!lastS || hitTopOfRange(lastS, 5)) ? Math.max(SQUAT_RAMP[wkMon], lw) : lw;
      } else if (e.forDate && e.forDate < "2026-12-21") {
        w = 145;
      } else {
        w = lastS ? (hitTopOfRange(lastS, 5) ? lw + 5 : lw) : 165;
      }
      if (w % 5 !== 0) w = Math.floor(w / 5) * 5;
      return fmtNum(w, 1);
    }
    if (e.id === "wed-machine-lateral" || e.id === "fri-machine-lateral" || e.id === "mon-cable-lateral" || e.id === "sat-cable-lateral") {
      /* 12/25: lower days (Mon/Fri) are one group and progress together. Upper days (Wed) are one group and stay one stack plate below the lower-day weight. */
      /* 12/30: upper days (Wed/Sat) are 3×8–10 heavy with a last-set drop set. They are their own group, start at 77, and add one stack plate
         when every set reaches 10. They no longer follow one plate under the lower days. Lower days keep 4×12–15 and add a plate at 15s. */
      var plates = [22, 33, 44, 55, 66, 77, 88, 99, 110, 121, 132];
      function latGroup(row) {
        if (row.ex === "fri-machine-lateral" || row.ex === "mon-machine-lateral" || row.ex === "mon-cable-lateral") return "lower";
        if (row.ex === "wed-machine-lateral" || row.ex === "sat-cable-lateral") return "upper";
        var dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(row.date));
        if (!dm) return null;
        var dow = new Date(Date.UTC(+dm[1], +dm[2] - 1, +dm[3])).getUTCDay();
        if (dow === 1 || dow === 5) return "lower";
        if (dow === 3 || dow === 6) return "upper";
        return null;
      }
      function nextPlate(w) {
        for (var p = 0; p < plates.length; p++) if (plates[p] > w) return plates[p];
        return w;
      }
      function stackW(row) {
        var w = parseNum(row.weight);
        if (w === 50) w = 55;
        if (w === 60) w = 66;
        return w;
      }
      if (e.id === "wed-machine-lateral" || e.id === "sat-cable-lateral") {
        var upper = null;
        for (var j = 0; j < rows.length; j++) {
          var ur = rows[j];
          if (String(ur.date) < "2026-12-30") continue;
          if (lateralName(ur) !== "machine lateral raise") continue;
          if (parseNum(ur.weight) == null) continue;
          if (latGroup(ur) !== "upper") continue;
          if (!upper || ur.date > upper.date) upper = ur;
        }
        if (!upper) return "77";
        var uw = stackW(upper);
        return fmtNum(hitTopOfRange(upper, 10) ? nextPlate(uw) : uw, 1);
      }
      var lower = null;
      for (var i = 0; i < rows.length; i++) {
        var row = rows[i];
        if (lateralName(row) !== "machine lateral raise") continue;
        if (parseNum(row.weight) == null) continue;
        if (latGroup(row) !== "lower") continue;
        if (!lower || row.date > lower.date) lower = row;
      }
      var lowerNext = 77;
      if (lower) {
        var cw = stackW(lower);
        lowerNext = cw;
        if (hitTopOfRange(lower, 15)) lowerNext = nextPlate(cw);
      }
      /* 12/28: Monday and Saturday laterals are machine laterals too. Monday is a lower day; Saturday uses the Monday machine weight. */
      /* 12/30: Saturday is an upper day now and is handled above. */
      return fmtNum(lowerNext, 1);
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
      var ee = (e.id === "fri-squat" || e.id === "mon-squat") ? Object.assign({}, e, { forDate: iso }) : e;
      var w = DL_IDS.indexOf(e.id) !== -1 ? e.weight : (suggestedWeight(ee, rows) || "");
      d.ex[e.id] = { w: w, reps: e.setTargets.map(function () { return ""; }), done: e.setTargets.map(function () { return false; }) };
    });
    return d;
  }

  /* ---------- last session line (display only) ---------- */
  function mdShort(iso) {
    var m = /^\d{4}-(\d{2})-(\d{2})$/.exec(String(iso));
    return m ? (+m[1]) + "/" + (+m[2]) : String(iso);
  }
  /* Most recent session of the same lift (matched by name across days) strictly before iso. */
  function lastSessionLine(rows, name, iso, exId, currentWeight) {
    var prior = rows.filter(function (r) { return r.date < iso; });
    var variant = exId && VARIANTS[exId] ? exId : null;
    var latNameOf = normExName(name) === "machine lateral raise" ? lateralName : function (r) { return normExName(r.exercise); };
    var last = variant ? lastHistForVariant(prior, variant, false) : lastHistForName(prior, name, false, null);
    if (!last) return "";
    /* If the latest session used a different weight than today's card, show the latest earlier session at today's weight when there is one. A swapped heavy/light incline session should not be the comparison. */
    var todayW = parseNum(currentWeight);
    var lastW = parseNum(last.weight);
    if (todayW != null && lastW != null && lastW !== todayW) {
      var match = null;
      for (var i = 0; i < prior.length; i++) {
        var row = prior[i];
        var sameLift = variant ? rowVariant(row) === variant : latNameOf(row) === normExName(name);
        if (!sameLift) continue;
        if (parseNum(row.weight) !== todayW) continue;
        if (!match || row.date > match.date) match = row;
      }
      if (match) last = match;
    }
    var same = prior.filter(function (r) { return r.date === last.date && (variant ? rowVariant(r) === variant : latNameOf(r) === normExName(name)); });
    var reps = [], weights = [];
    same.forEach(function (r) {
      var rl = parseRepList(r.reps, r.sets);
      var wl = String(r.weight == null ? "" : r.weight).trim();
      var wp = wl.indexOf("/") !== -1 ? wl.split("/").map(function (x) { return x.trim(); }) : null;
      rl.forEach(function (v, i) { reps.push(fmtNum(v, 1)); weights.push(wp ? (wp[i] != null ? wp[i] : wp[wp.length - 1]) : wl); });
    });
    if (reps.length === 0) return "";
    var anyW = weights.some(function (w) { return w !== ""; });
    var varied = anyW && weights.some(function (w) { return w !== weights[0]; });
    var body;
    if (varied) body = reps.map(function (v, i) { return (weights[i] || "?") + "×" + v; }).join(", ");
    else body = (anyW ? weights[0] + " × " : "") + reps.join(", ");
    return "Last " + mdShort(last.date) + ": " + body;
  }
  /* cardio = [{date, type, min|minutes}] merged saved + seeded. */
  function lastCardioLine(cardio, iso) {
    var best = null;
    (cardio || []).forEach(function (c) {
      if (!c || !(c.date < iso)) return;
      var m = parseNum(c.min != null ? c.min : c.minutes);
      if (m == null || m <= 0) return;
      if (!best || c.date > best.date) best = c;
    });
    if (!best) return "";
    var m = parseNum(best.min != null ? best.min : best.minutes);
    return "Last " + mdShort(best.date) + ": " + (String(best.type || "").trim() || "Cardio") + " " + fmtNum(m, 1) + " min";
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
    R("2026-12-11", "GHD sit-ups or hanging leg raises", 3, "8/8/8", ""), R("2026-12-11", "DB calf raise", 3, "10/10/10", "45"), R("2026-12-11", "DB forearm curl", 3, "10/10/10", "20"), R("2026-12-11", "Cable reach-across", 3, "10/10/10", "30"),
    /* backfilled 12/13 from workouts.csv: Sat 12/12 Upper B */
    R("2026-12-12", "Incline DB press", 4, "12/10/10/8", "65", "sat-incline-db2"), R("2026-12-12", "Cable lateral raise", 4, "10/10/10/10", "20"), R("2026-12-12", "Incline machine bench", 4, "6/6/6/6", "75"),
    R("2026-12-12", "Preacher curl", 3, "10/10/8", "80"), R("2026-12-12", "Machine reverse fly", 3, "10/15/15", "90"),
    R("2026-12-12", "DB calf raise", 3, "10/10/10", "80"), R("2026-12-12", "DB forearm curl", 3, "10/10/10", "20"),
    /* backfilled 12/26 from Danny's Upper B log, with the substitutions he reported */
    R("2026-12-26", "Incline DB press", 4, "12/12/12/12", "65", "sat-incline-db2"), R("2026-12-26", "Incline machine bench", 4, "8/7/7/6", "75", "sat-incline-machine"),
    R("2026-12-26", "Machine lateral raise", 4, "8/8/8/8", "88"), R("2026-12-26", "Pullover machine", 4, "10/8/10/12", "120"),
    R("2026-12-26", "Preacher curl", 4, "10/10/8/6", "50"), R("2026-12-26", "DB forearm curl", 2, "10/10", "25")
  ];
  var SEED_CARDIO = [
    { date: "2026-11-25", type: "Rower", minutes: 5 }, { date: "2026-11-27", type: "Rower", minutes: 10 }, { date: "2026-11-28", type: "Rower", minutes: 15 }
  ];


  /* ---------- older history Mar-Nov 2026 (read-only, History tab only; not used for prefills or Last lines) ----------
     [date, day A-D or "", approx 0/1, exercise, weight, basis, bodyweight 0/1, sets, reps, notes] */
  var OLD_RAW = [
    ["2026-03-26", "", 0, "Machine Bench Press", "100", "per side", 0, "3", "8/8/5", "Failed set 3; AMRAP drop @45/side"],
    ["2026-03-26", "", 0, "Pendulum Squat", "35", "total", 0, "3", "5/5/5", "Test day - found working weight"],
    ["2026-03-26", "", 0, "Lat Pulldown", "110", "total", 0, "3", "8/8/8", ""],
    ["2026-03-26", "", 0, "Delt Fly Machine", "30", "total", 0, "3", "8/8/8", ""],
    ["2026-03-26", "", 0, "Cable Hammer Curl", "60", "total", 0, "3", "8/8/8", ""],
    ["2026-03-29", "A", 1, "Deadlift", "245", "total", 0, "3", "5/5/5", "RPE 7"],
    ["2026-03-29", "A", 1, "Machine Bench Press", "90", "total", 0, "3", "8/8/8", "RPE 8.5"],
    ["2026-03-29", "A", 1, "Overhead Press", "25", "per side", 0, "3", "8/8/8", "Couldn't reach 10"],
    ["2026-03-29", "A", 1, "DB Fly", "", "", 0, "3", "12/12/12", "Machine taken"],
    ["2026-04-03", "C", 0, "Deadlift", "225", "total", 0, "5", "5/5/5/5/5", ""],
    ["2026-04-03", "C", 0, "Pec Deck", "70", "per side", 0, "3", "15/15/15", ""],
    ["2026-04-03", "C", 0, "Pendulum Squat", "35", "total", 0, "5", "5/5/5/5/5", ""],
    ["2026-04-03", "C", 0, "Lat Pulldown", "110", "total", 0, "3", "10/10/10", ""],
    ["2026-04-03", "C", 0, "Cable Lateral Raise", "33", "total", 0, "3", "10/10/10", ""],
    ["2026-04-05", "A", 0, "Deadlift", "255", "total", 0, "3", "5/5/5", "RPE 8"],
    ["2026-04-05", "A", 0, "Machine Bench Press", "95", "total", 0, "3", "8/8/8", "RPE 6"],
    ["2026-04-05", "A", 0, "Barbell OHP", "65", "total", 0, "3", "10/10/10", "RPE 6"],
    ["2026-04-05", "A", 0, "DB Lateral Raise", "15", "per hand", 0, "3", "15/15/15", ""],
    ["2026-04-07", "B", 0, "Lat Pulldown", "120", "total", 0, "3", "8/8/8", ""],
    ["2026-04-07", "B", 0, "Cable Row", "90", "total", 0, "3", "8/8/8", ""],
    ["2026-04-07", "B", 0, "Pendulum Squat", "45", "total", 0, "5", "5/5/5/5/5", ""],
    ["2026-04-07", "B", 0, "DB Lateral Raise", "15", "per hand", 0, "3", "12/12/12", ""],
    ["2026-07-04", "D", 0, "Hammer Curl", "30", "per hand", 0, "4", "10/10/10/10", "Rear delt fly skipped"],
    ["2026-07-04", "D", 0, "Incline DB Curl", "20", "per hand", 0, "4", "10/10/10/10", ""],
    ["2026-07-04", "D", 0, "Cable Pushdown", "35", "total", 0, "4", "10/10/10/10", ""],
    ["2026-07-04", "D", 0, "Overhead Tricep Extension", "30", "total", 0, "4", "10/10/10/10", ""],
    ["2026-07-04", "D", 0, "Cable Lateral Raise", "5", "total", 0, "4", "15/15/15/15", ""],
    ["2026-07-06", "A", 0, "Deadlift", "275", "total", 0, "3", "5/5/5", "Rebuilding after illness reset"],
    ["2026-07-06", "A", 0, "Incline Smith", "150", "total (52.5/side)", 0, "4", "8/8/8/8", ""],
    ["2026-07-06", "A", 0, "Cable Low-to-High Fly", "40", "total", 0, "3", "12/12/12", ""],
    ["2026-07-06", "A", 0, "Multi Flight Lateral Raise", "33", "total", 0, "4", "15/15/15/15", ""],
    ["2026-07-06", "A", 0, "Pec Fly Machine", "125", "total", 0, "4", "8-12/8-12/8-12/8-12", "Superset w/ rear delt fly"],
    ["2026-07-06", "A", 0, "Rear Delt Fly", "30", "total", 0, "4", "15/15/15/15", ""],
    ["2026-07-06", "A", 0, "Decline Sit-up", "", "bodyweight", 1, "3", "6/6/6", ""],
    ["2026-07-06", "A", 0, "Hammer Curl", "", "", 0, "3", "20/20/20", "Superset w/ OH ext; weight not logged"],
    ["2026-07-06", "A", 0, "Overhead Tricep Extension", "", "", 0, "3", "15/15/15", "Weight not logged"],
    ["2026-07-08", "B", 1, "RDL", "175", "total", 0, "3", "8/8/8", "Only lift logged that day"],
    ["2026-07-13", "A", 0, "Deadlift", "285", "total", 0, "3", "5/5/5", "Grip failed rep 3; finished mixed grip"],
    ["2026-07-13", "A", 0, "Incline Smith", "160", "total (57.5/side)", 0, "3", "5/5/5", "First heavy-scheme session"],
    ["2026-07-13", "A", 0, "Multi Flight Lateral Raise", "45", "total", 0, "4", "15/15/15/15", ""],
    ["2026-07-15", "B", 0, "Incline Smith", "135", "total (45/side)", 0, "4", "10/10/10/10", "RPE 7"],
    ["2026-07-15", "B", 0, "Cable Low-to-High Fly", "40", "total", 0, "3", "12/12/12", "Dropped to 30 on sets 2-3"],
    ["2026-07-15", "B", 0, "RDL", "185", "total", 0, "3", "8/8/8", "Some rushed reps"],
    ["2026-07-15", "B", 0, "Multi Flight Lateral Raise", "45", "total", 0, "4", "15/15/15/15", ""],
    ["2026-07-15", "B", 0, "Rear Delt Fly", "40", "total", 0, "4", "15/15/15/15", "Pull-ups skipped"],
    ["2026-07-17", "C", 0, "Deadlift", "225", "total", 0, "5", "5/5/5/5/5", ""],
    ["2026-07-17", "C", 0, "Landmine Press", "35", "plate per arm", 0, "3", "8/8/8", "First session; pain-free"],
    ["2026-07-17", "C", 0, "Nordic Curl", "45", "assistance", 0, "3", "8/8/8", "Tighter ankle setup"],
    ["2026-07-20", "A", 0, "Deadlift", "295", "total", 0, "3", "5/5/5", ""],
    ["2026-07-20", "A", 0, "Incline Smith", "165", "total (60/side)", 0, "3", "5/5/5", ""],
    ["2026-07-20", "A", 0, "Cable Low-to-High Fly", "40", "total", 0, "3", "12/12/12", ""],
    ["2026-07-20", "A", 0, "Multi Flight Lateral Raise", "45", "total", 0, "4", "15/15/15/15", "Pec fly superset skipped"],
    ["2026-07-24", "C", 0, "Landmine Press", "45", "plate per arm", 0, "3", "8-10/8-10/8-10", ""],
    ["2026-07-24", "C", 0, "Multi Flight Lateral Raise", "80", "total", 0, "3", "8/8/8", "Plus drop set 80>40>20"],
    ["2026-07-24", "C", 0, "Cable Low-to-High Fly", "60", "total", 0, "3", "6/6/6", ""],
    ["2026-07-26", "A", 0, "Deadlift", "305", "total", 0, "3", "5/5/5", "Mixed grip all reps; fasted; back to pre-illness peak"],
    ["2026-07-30", "B", 0, "RDL", "185", "total", 0, "3", "8/8/8", "Abbreviated session after trip"],
    ["2026-07-30", "B", 0, "Multi Flight Lateral Raise", "45", "total", 0, "4", "15/15/15/15", ""],
    ["2026-07-30", "B", 0, "Rear Delt Fly", "40", "total", 0, "4", "15/15/15/15", ""],
    ["2026-07-31", "C", 0, "Deadlift", "225", "total", 0, "5", "5/5/5/5/5", "Felt strong"],
    ["2026-07-31", "C", 0, "Landmine Press", "55", "plate per arm", 0, "3", "8/8/5", ""],
    ["2026-07-31", "C", 0, "Nordic Curl", "35", "assistance", 0, "3", "8/8/8", ""],
    ["2026-07-31", "C", 0, "Incline Smith", "175", "total (65/side)", 0, "3", "5/5/4", "Heavy incline swapped onto Day C"],
    ["2026-07-31", "C", 0, "Cable Low-to-High Fly", "32.5", "total", 0, "3", "12/12/12", "30 + 2.5 add-on plate"],
    ["2026-07-31", "C", 0, "Multi Flight Lateral Raise", "45", "total", 0, "4", "15/15/15/15", ""],
    ["2026-07-31", "C", 0, "Rear Delt Fly", "40", "total", 0, "2", "15/15", ""],
    ["2026-08-05", "A", 0, "Deadlift", "315", "total", 0, "3", "5/5/5", "Milestone hit"],
    ["2026-08-05", "A", 0, "Incline Smith", "175", "total (65/side)", 0, "3", "5/5/5", ""],
    ["2026-08-05", "A", 0, "Cable Low-to-High Fly", "40", "total", 0, "3", "12/12/12", ""],
    ["2026-08-05", "A", 0, "Multi Flight Lateral Raise", "65", "total", 0, "3", "8/8/8", ""],
    ["2026-08-06", "B", 0, "Incline Smith", "135", "total (45/side)", 0, "4", "10/10/10/10", ""],
    ["2026-08-06", "B", 0, "Cable Low-to-High Fly", "40", "total", 0, "3", "8-10/8-10/8-10", ""],
    ["2026-08-06", "B", 0, "Neutral-Grip Pull-up", "", "bodyweight", 1, "4", "4/4/4/3", ""],
    ["2026-08-06", "B", 0, "RDL", "195", "total", 0, "3", "8/8/8", ""],
    ["2026-08-06", "B", 0, "Multi Flight Lateral Raise", "65", "total", 0, "3", "8/8/8", ""],
    ["2026-08-06", "B", 0, "Rear Delt Fly", "70", "total", 0, "4", "8/8/8/8", ""],
    ["2026-08-08", "C", 1, "Landmine Press", "45", "plate per arm", 0, "", "", "Dropped back from 55"],
    ["2026-08-08", "C", 1, "Incline Smith", "135", "total (45/side)", 0, "3", "12/12/12", "Light day bumped from 35/side"],
    ["2026-08-12", "B", 1, "Incline Smith", "135", "total (45/side)", 0, "4", "8/8/8/8", "2-sec paused reps"],
    ["2026-08-12", "B", 1, "Cable Low-to-High Fly", "50", "total", 0, "3", "8/8/8", ""],
    ["2026-08-17", "A", 1, "Deadlift", "325", "total", 0, "3", "4/4/4", "Passed rep-floor rule; video reviewed"],
    ["2026-08-19", "B", 1, "Incline Smith", "135", "total (45/side)", 0, "4", "9/9/9/8", "2-sec paused reps"],
    ["2026-08-19", "B", 1, "Cable Low-to-High Fly", "60", "total", 0, "3", "6/6/6", ""],
    ["2026-08-19", "B", 1, "Neutral-Grip Pull-up", "", "bodyweight", 1, "4", "4/4/4/3", ""],
    ["2026-08-19", "B", 1, "RDL", "205", "total", 0, "3", "5/5/5", "Switched to strength scheme"],
    ["2026-08-19", "B", 1, "Multi Flight Lateral Raise", "65", "total", 0, "3", "10/10/10", ""],
    ["2026-08-19", "B", 1, "Rear Delt Fly", "70", "total", 0, "4", "10/10/10/10", ""],
    ["2026-08-29", "C", 0, "Deadlift", "225", "total", 0, "5", "5/5/5/5/5", ""],
    ["2026-08-29", "C", 0, "Landmine Press", "45", "per arm", 0, "3", "12/12/12", ""],
    ["2026-08-29", "C", 0, "Incline Smith", "145", "total", 0, "3", "8/8/8", ""],
    ["2026-08-29", "C", 0, "Cable Low-to-High Fly", "40", "total", 0, "3", "12/12/8", ""],
    ["2026-08-29", "C", 0, "Multi Flight Lateral Raise", "65", "total", 0, "3", "12/12/12", ""],
    ["2026-08-29", "C", 0, "Rear Delt Fly", "70", "total", 0, "3", "12/12/12", ""],
    ["2026-08-29", "D", 0, "Nordic Curl", "35", "assistance", 0, "3", "8/8/8", ""],
    ["2026-08-29", "D", 0, "Cable Lateral Raise", "20", "per side", 0, "4", "12/12/12/12", ""],
    ["2026-08-29", "D", 0, "Cable Rear Delt Fly", "10", "total", 0, "4", "10/10/10/10", ""],
    ["2026-08-29", "D", 0, "Biceps Curl", "25", "total", 0, "3", "10/10/10", ""],
    ["2026-08-29", "D", 0, "Triceps Pushdown", "100", "total", 0, "3", "10/10/9", ""],
    ["2026-08-29", "D", 0, "Farmer Carry", "75", "per hand", 0, "4", "100 ft/100 ft/100 ft/100 ft", ""],
    ["2026-09-02", "B", 0, "Incline Smith", "175", "total", 0, "3", "5/5/4", ""],
    ["2026-09-02", "B", 0, "Cable Low-to-High Fly", "60", "total", 0, "3", "6/6/6", ""],
    ["2026-09-02", "B", 0, "Neutral-Grip Pull-up", "", "bodyweight", 1, "4", "4/4/4/4", ""],
    ["2026-09-02", "B", 0, "RDL", "185", "total", 0, "3", "8/8/8", ""],
    ["2026-09-02", "B", 0, "Multi Flight Lateral Raise", "65", "total", 0, "4", "12/12/12/12", ""],
    ["2026-09-02", "B", 0, "Rear Delt Fly", "70", "total", 0, "4", "12/12/12/12", ""],
    ["2026-09-05", "A", 0, "Deadlift", "315", "total", 0, "3", "5/5/5", "Last session before trips"],
    ["2026-09-05", "A", 0, "Incline Smith", "135", "total", 0, "4", "10/10/10/10", ""],
    ["2026-09-05", "A", 0, "Cable Low-to-High Fly", "40", "total", 0, "3", "8/8/8", ""],
    ["2026-09-05", "A", 0, "Multi Flight Lateral Raise", "65", "total", 0, "4", "12/12/12/12", ""],
    ["2026-09-05", "A", 0, "Rear Delt Fly", "70", "total", 0, "4", "12/12/12/12", ""],
    ["2026-11-17", "A", 0, "Deadlift", "295", "total", 0, "3", "5/5/5", "Only lift logged that day"]
  ];
  var OLD_HISTORY = OLD_RAW.map(function (a) {
    return { date: a[0], day: a[1], approx: !!a[2], exercise: a[3], weight: a[4], basis: a[5], bw: !!a[6], sets: a[7], reps: a[8], notes: a[9] };
  });

  root.TP = {
    DAY_META: DAY_META, DL_IDS: DL_IDS, SEED: SEED, SEED_CARDIO: SEED_CARDIO, OLD_HISTORY: OLD_HISTORY,
    dayExercises: dayExercises, isDeloadWeek: isDeloadWeek, dayGuidance: dayGuidance, freshDraft: freshDraft, buildSummary: buildSummary, sessionRows: sessionRows,
    parseNum: parseNum, normExName: normExName, rowVariant: rowVariant, lateralName: lateralName, filledReps: filledReps, suggestedWeight: suggestedWeight, dlWeekNum: dlWeekNum, lastSessionLine: lastSessionLine, lastCardioLine: lastCardioLine
  };
  if (typeof module !== "undefined" && module.exports) module.exports = root.TP;
})(typeof window !== "undefined" ? window : globalThis);
