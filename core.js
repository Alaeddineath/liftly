/* Liftly core: the maths and data rules behind the app, with no DOM code,
   so it runs the same in the browser and under Node's test runner. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LiftlyCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var KG_PER_LB = 0.45359237;
  var DAY = 86400000;

  /* ---------- Exercise library ---------- */

  var MUSCLES = ['chest', 'back', 'legs', 'shoulders', 'arms', 'core'];
  var EQUIPMENT = ['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight'];

  // id, muscle, equipment, names in English, French and Arabic.
  var LIBRARY = [
    ['bench', 'chest', 'barbell', 'Bench press', 'Développé couché', 'ضغط البنش'],
    ['incline_bench', 'chest', 'barbell', 'Incline bench press', 'Développé incliné', 'ضغط البنش المائل'],
    ['db_bench', 'chest', 'dumbbell', 'Dumbbell bench press', 'Développé couché haltères', 'ضغط الصدر بالدمبل'],
    ['pushup', 'chest', 'bodyweight', 'Push-up', 'Pompes', 'تمرين الضغط'],
    ['dip', 'chest', 'bodyweight', 'Dips', 'Dips', 'تمرين المتوازي'],
    ['chest_fly', 'chest', 'cable', 'Cable fly', 'Écarté à la poulie', 'تفتيح الصدر بالكابل'],
    ['squat', 'legs', 'barbell', 'Back squat', 'Squat', 'سكوات خلفي'],
    ['front_squat', 'legs', 'barbell', 'Front squat', 'Squat avant', 'سكوات أمامي'],
    ['deadlift', 'back', 'barbell', 'Deadlift', 'Soulevé de terre', 'الرفعة الميتة'],
    ['rdl', 'legs', 'barbell', 'Romanian deadlift', 'Soulevé de terre roumain', 'الرفعة الرومانية'],
    ['leg_press', 'legs', 'machine', 'Leg press', 'Presse à cuisses', 'ضغط الأرجل'],
    ['lunge', 'legs', 'dumbbell', 'Walking lunge', 'Fentes marchées', 'الطعنات'],
    ['leg_curl', 'legs', 'machine', 'Leg curl', 'Leg curl', 'ثني الأرجل'],
    ['leg_ext', 'legs', 'machine', 'Leg extension', 'Leg extension', 'مد الأرجل'],
    ['calf_raise', 'legs', 'machine', 'Calf raise', 'Mollets debout', 'رفع السمانة'],
    ['hip_thrust', 'legs', 'barbell', 'Hip thrust', 'Hip thrust', 'دفع الورك'],
    ['ohp', 'shoulders', 'barbell', 'Overhead press', 'Développé militaire', 'الضغط العسكري'],
    ['db_shoulder', 'shoulders', 'dumbbell', 'Dumbbell shoulder press', 'Développé épaules haltères', 'ضغط الأكتاف بالدمبل'],
    ['lateral_raise', 'shoulders', 'dumbbell', 'Lateral raise', 'Élévations latérales', 'الرفرفة الجانبية'],
    ['face_pull', 'shoulders', 'cable', 'Face pull', 'Face pull', 'سحب الحبل للوجه'],
    ['pullup', 'back', 'bodyweight', 'Pull-up', 'Tractions', 'العقلة'],
    ['chinup', 'back', 'bodyweight', 'Chin-up', 'Tractions supination', 'العقلة بقبضة معكوسة'],
    ['row', 'back', 'barbell', 'Barbell row', 'Rowing barre', 'التجديف بالبار'],
    ['db_row', 'back', 'dumbbell', 'One-arm dumbbell row', 'Rowing haltère', 'التجديف بالدمبل'],
    ['pulldown', 'back', 'cable', 'Lat pulldown', 'Tirage vertical', 'السحب العلوي'],
    ['cable_row', 'back', 'cable', 'Seated cable row', 'Tirage horizontal', 'التجديف بالكابل'],
    ['curl', 'arms', 'barbell', 'Barbell curl', 'Curl barre', 'ثني الذراعين بالبار'],
    ['db_curl', 'arms', 'dumbbell', 'Dumbbell curl', 'Curl haltères', 'ثني الذراعين بالدمبل'],
    ['hammer_curl', 'arms', 'dumbbell', 'Hammer curl', 'Curl marteau', 'تمرين المطرقة'],
    ['pushdown', 'arms', 'cable', 'Triceps pushdown', 'Extension triceps à la poulie', 'دفع الترايسبس بالكابل'],
    ['skullcrusher', 'arms', 'barbell', 'Skull crusher', 'Barre au front', 'تمديد الترايسبس مستلقيًا'],
    ['crunch', 'core', 'bodyweight', 'Crunch', 'Crunch', 'تمرين البطن'],
    ['leg_raise', 'core', 'bodyweight', 'Hanging leg raise', 'Relevé de jambes suspendu', 'رفع الأرجل معلقًا']
  ].map(function (r) {
    return { id: r[0], muscle: r[1], equip: r[2], names: { en: r[3], fr: r[4], ar: r[5] }, builtIn: true };
  });

  function exerciseName(ex, lang) {
    if (!ex) return '?';
    if (ex.names) return ex.names[lang] || ex.names.en;
    return ex.name || '?';
  }

  // Sample routines; names come from the translation keys given here.
  var SAMPLE_ROUTINES = [
    { key: 'samplePush', items: [['bench', 4, 6], ['ohp', 3, 8], ['incline_bench', 3, 10], ['lateral_raise', 3, 15], ['pushdown', 3, 12]] },
    { key: 'samplePull', items: [['deadlift', 3, 5], ['pullup', 4, 8], ['row', 3, 10], ['face_pull', 3, 15], ['curl', 3, 12]] },
    { key: 'sampleLegs', items: [['squat', 4, 6], ['rdl', 3, 8], ['leg_press', 3, 12], ['leg_curl', 3, 12], ['calf_raise', 4, 15]] }
  ];

  /* ---------- Small helpers ---------- */

  var counter = 0;
  function uid() {
    counter = (counter + 1) % 1679616;
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7) + counter.toString(36);
  }

  function num(v) {
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    if (typeof v !== 'string') return NaN;
    // Accept Arabic-Indic digits and a comma as the decimal mark.
    var s = v.trim()
      .replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[۰-۹]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); })
      .replace('٫', '.').replace(',', '.');
    if (!/^-?\d*\.?\d+$/.test(s)) return NaN;
    return parseFloat(s);
  }

  function round(v, step) {
    step = step || 0.01;
    return Math.round(v / step) * step;
  }

  function toUnit(kg, unit) { return unit === 'lb' ? kg / KG_PER_LB : kg; }
  function fromUnit(v, unit) { return unit === 'lb' ? v * KG_PER_LB : v; }

  // Show a stored kilogram value in the chosen unit, cleaned of float noise.
  function shown(kg, unit) {
    var v = toUnit(kg, unit);
    return Math.round(v * 100) / 100;
  }

  /* ---------- Strength maths ---------- */

  // Estimated one-rep max. Epley by default; Brzycki on request.
  function e1rm(weight, reps, formula) {
    weight = +weight; reps = Math.floor(+reps);
    if (!(weight > 0) || !(reps > 0)) return 0;
    if (reps === 1) return weight;
    if (formula === 'brzycki') {
      if (reps >= 37) return 0;
      return weight * 36 / (37 - reps);
    }
    return weight * (1 + reps / 30);
  }

  // How much you can expect to lift for a number of reps, from a one-rep max.
  function weightForReps(oneRm, reps) {
    if (!(oneRm > 0) || !(reps >= 1)) return 0;
    if (reps === 1) return oneRm;
    return oneRm / (1 + reps / 30);
  }

  var PERCENTS = [100, 95, 90, 85, 80, 75, 70, 65, 60, 55, 50];
  // Typical reps you can do at a percentage of your max (from the Epley formula).
  function repsAtPercent(pct) {
    if (pct >= 100) return 1;
    return Math.max(1, Math.round(30 * (100 / pct - 1)));
  }

  function percentTable(oneRm, step) {
    return PERCENTS.map(function (p) {
      return { pct: p, weight: round(oneRm * p / 100, step || 0.5), reps: repsAtPercent(p) };
    });
  }

  /* ---------- Plate calculator ---------- */

  var DEFAULT_PLATES = {
    kg: [25, 20, 15, 10, 5, 2.5, 1.25],
    lb: [45, 35, 25, 10, 5, 2.5]
  };

  /* Work out the plates for one side of the bar.
     plates: list of { w, pairs } (pairs = how many of that plate you have per side;
     Infinity when unlimited). Returns the closest load at or under the target,
     using as few plates as possible. All values are in the same unit. */
  function plateMath(target, bar, plates) {
    target = +target; bar = +bar;
    var res = { perSide: [], total: bar, short: 0, belowBar: false };
    if (!(target > 0) || !(bar >= 0)) return res;
    if (target < bar) { res.belowBar = true; res.short = target - bar; return res; }
    var SCALE = 100;
    var goal = Math.round((target - bar) / 2 * SCALE);
    var list = (plates || []).filter(function (p) { return p.w > 0 && p.pairs > 0; })
      .map(function (p) { return { w: Math.round(p.w * SCALE), pairs: p.pairs }; })
      .sort(function (a, b) { return b.w - a.w; });
    // best[s] = fewest plates that sum to s
    var best = new Array(goal + 1).fill(Infinity);
    best[0] = 0;
    list.forEach(function (p) {
      var maxCount = Math.min(p.pairs, Math.floor(goal / p.w));
      if (maxCount === Math.floor(goal / p.w)) {
        // As many as needed: one forward pass covers every count.
        for (var u = p.w; u <= goal; u++) {
          if (best[u - p.w] + 1 < best[u]) best[u] = best[u - p.w] + 1;
        }
        return;
      }
      for (var k = 0; k < maxCount; k++) {
        for (var s = goal; s >= p.w; s--) {
          if (best[s - p.w] + 1 < best[s]) best[s] = best[s - p.w] + 1;
        }
      }
    });
    var reach = goal;
    while (reach > 0 && best[reach] === Infinity) reach--;
    // Among the loads that use the fewest plates, prefer the heaviest plates.
    var need = best[reach], picks = [];
    (function search(i, left, used, chosen) {
      if (left === 0) { picks = chosen.slice(); return true; }
      if (i >= list.length || used >= need) return false;
      if (left > list[i].w * (need - used)) return false;
      for (var c = Math.min(list[i].pairs, Math.floor(left / list[i].w), need - used); c >= 0; c--) {
        for (var k = 0; k < c; k++) chosen.push(list[i].w / SCALE);
        if (search(i + 1, left - c * list[i].w, used + c, chosen)) return true;
        chosen.length -= c;
      }
      return false;
    })(0, reach, 0, []);
    picks.sort(function (a, b) { return b - a; });
    res.perSide = picks;
    res.total = round(bar + 2 * reach / SCALE, 0.01);
    res.short = round(target - res.total, 0.01);
    return res;
  }

  /* ---------- Workouts ---------- */

  function doneSets(entry) {
    return (entry.sets || []).filter(function (s) { return s.done && +s.r > 0; });
  }

  function entryVolume(entry) {
    return doneSets(entry).reduce(function (sum, s) { return sum + (+s.w || 0) * (+s.r); }, 0);
  }

  function summarize(w) {
    var sets = 0, reps = 0, volume = 0, exercises = 0;
    (w.entries || []).forEach(function (e) {
      var d = doneSets(e);
      if (d.length) exercises++;
      sets += d.length;
      d.forEach(function (s) { reps += +s.r; volume += (+s.w || 0) * (+s.r); });
    });
    var duration = w.end != null && w.start != null ? Math.max(0, w.end - w.start) : 0;
    return { sets: sets, reps: reps, volume: volume, exercises: exercises, duration: duration };
  }

  // The best set of an entry: highest estimated max; for bodyweight work, most reps.
  function bestSet(entry) {
    var top = null;
    doneSets(entry).forEach(function (s) {
      var score = e1rm(+s.w, +s.r);
      if (!top || score > top.e1rm || (score === top.e1rm && +s.r > top.r)) {
        top = { w: +s.w || 0, r: +s.r, e1rm: score };
      }
    });
    return top;
  }

  function sortByStart(list) {
    return list.slice().sort(function (a, b) { return a.start - b.start; });
  }

  // Sets from the last finished workout before `before` that included this exercise.
  function previousSets(workouts, exId, before) {
    var list = sortByStart(workouts).filter(function (w) { return !before || w.start < before; });
    for (var i = list.length - 1; i >= 0; i--) {
      var entry = (list[i].entries || []).find(function (e) { return e.exId === exId && doneSets(e).length; });
      if (entry) return doneSets(entry).map(function (s) { return { w: +s.w || 0, r: +s.r }; });
    }
    return [];
  }

  // One point per workout for an exercise, oldest first.
  function history(workouts, exId) {
    var out = [];
    sortByStart(workouts).forEach(function (w) {
      (w.entries || []).forEach(function (e) {
        if (e.exId !== exId) return;
        var b = bestSet(e);
        if (!b) return;
        var heaviest = doneSets(e).reduce(function (m, s) { return Math.max(m, +s.w || 0); }, 0);
        var reps = doneSets(e).reduce(function (m, s) { return Math.max(m, +s.r); }, 0);
        out.push({ date: w.start, workoutId: w.id, e1rm: b.e1rm, heaviest: heaviest, maxReps: reps, volume: entryVolume(e), best: b });
      });
    });
    return out;
  }

  /* Records set in `workout`, compared with every workout before it.
     Weighted lifts: best estimated max and heaviest weight. Bodyweight sets with
     no added weight: most reps in a set. An exercise done for the first time is
     not a record (there is nothing to beat yet). */
  function findRecords(workout, others) {
    var earlier = (others || []).filter(function (w) { return w.id !== workout.id && w.start < workout.start; });
    var records = [];
    (workout.entries || []).forEach(function (e) {
      var now = history([{ id: workout.id, start: workout.start, entries: [e] }], e.exId)[0];
      if (!now) return;
      var past = history(earlier, e.exId);
      if (!past.length) return;
      var bestE = Math.max.apply(null, past.map(function (p) { return p.e1rm; }));
      var bestW = Math.max.apply(null, past.map(function (p) { return p.heaviest; }));
      var bestR = Math.max.apply(null, past.map(function (p) { return p.maxReps; }));
      if (now.heaviest > 0) {
        if (now.e1rm > bestE + 1e-9) records.push({ exId: e.exId, kind: 'e1rm', value: now.e1rm, before: bestE });
        if (now.heaviest > bestW + 1e-9) records.push({ exId: e.exId, kind: 'weight', value: now.heaviest, before: bestW });
      } else if (now.maxReps > bestR) {
        records.push({ exId: e.exId, kind: 'reps', value: now.maxReps, before: bestR });
      }
    });
    return records;
  }

  // A new active workout, from a routine or empty, with last time's weights filled in.
  function startWorkout(opts, workouts, now) {
    opts = opts || {};
    now = now || Date.now();
    var w = { id: uid(), name: opts.name || '', routineId: opts.routineId || null, start: now, end: null, entries: [], note: '' };
    (opts.items || []).forEach(function (it) {
      w.entries.push(newEntry(it.exId, workouts, it.sets, it.reps));
    });
    return w;
  }

  function newEntry(exId, workouts, sets, reps) {
    var prev = previousSets(workouts || [], exId);
    var n = sets || Math.max(prev.length, 3);
    var list = [];
    for (var i = 0; i < n; i++) {
      var p = prev[i] || prev[prev.length - 1];
      list.push({ w: p ? p.w : '', r: reps || (p ? p.r : ''), done: false });
    }
    return { id: uid(), exId: exId, target: reps || null, sets: list };
  }

  /* ---------- Calendar ---------- */

  function dayKey(ts) {
    var d = new Date(ts);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  // Monday of the week holding ts, at local midnight.
  function weekStart(ts) {
    var d = new Date(ts);
    d.setHours(0, 0, 0, 0);
    var shift = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - shift);
    return d.getTime();
  }

  // Weeks in a row (Monday to Sunday) with at least one workout. The current week
  // counts once it has a workout; until then the streak runs to last week.
  function weekStreak(starts, now) {
    now = now || Date.now();
    var weeks = {};
    starts.forEach(function (t) { weeks[weekStart(t)] = true; });
    var cur = weekStart(now);
    var d = new Date(cur);
    if (!weeks[cur]) d.setDate(d.getDate() - 7);
    var n = 0;
    while (weeks[d.getTime()]) { n++; d.setDate(d.getDate() - 7); }
    return n;
  }

  // Workouts per day for the last `weeks` weeks, as columns of 7 days (Mon..Sun).
  function heatmap(starts, weeks, now) {
    now = now || Date.now();
    var counts = {};
    starts.forEach(function (t) { var k = dayKey(t); counts[k] = (counts[k] || 0) + 1; });
    var first = new Date(weekStart(now));
    first.setDate(first.getDate() - 7 * (weeks - 1));
    var cols = [];
    var today = dayKey(now);
    var d = new Date(first);
    for (var c = 0; c < weeks; c++) {
      var col = [];
      for (var r = 0; r < 7; r++) {
        var k = dayKey(d.getTime());
        col.push({ key: k, count: counts[k] || 0, future: k > today, ts: d.getTime() });
        d.setDate(d.getDate() + 1);
      }
      cols.push(col);
    }
    return cols;
  }

  function formatDuration(ms) {
    var t = Math.max(0, Math.floor(ms / 1000));
    var h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60;
    var mm = String(m).padStart(h ? 2 : 1, '0'), ss = String(s).padStart(2, '0');
    return h ? h + ':' + mm + ':' + ss : mm + ':' + ss;
  }

  /* ---------- Saving and loading ---------- */

  function emptyData() {
    return { version: 1, exercises: [], routines: [], workouts: [], active: null };
  }

  function cleanSets(sets) {
    if (!Array.isArray(sets)) return [];
    return sets.slice(0, 50).map(function (s) {
      s = s || {};
      var w = num(String(s.w)), r = num(String(s.r));
      return { w: isFinite(w) && w >= 0 ? w : '', r: isFinite(r) && r >= 0 ? Math.floor(r) : '', done: !!s.done };
    });
  }

  function cleanWorkout(w) {
    if (!w || typeof w !== 'object' || !isFinite(+w.start)) return null;
    return {
      id: typeof w.id === 'string' && w.id ? w.id : uid(),
      name: String(w.name || '').slice(0, 80),
      routineId: typeof w.routineId === 'string' ? w.routineId : null,
      start: +w.start,
      end: isFinite(+w.end) && +w.end > 0 ? +w.end : null,
      note: String(w.note || '').slice(0, 2000),
      entries: (Array.isArray(w.entries) ? w.entries : []).filter(function (e) { return e && typeof e.exId === 'string'; })
        .map(function (e) {
          return { id: typeof e.id === 'string' ? e.id : uid(), exId: e.exId, target: isFinite(+e.target) && +e.target > 0 ? +e.target : null, sets: cleanSets(e.sets) };
        })
    };
  }

  /* Check and tidy data read from storage or a backup file. Throws on anything
     that is not a Liftly backup. Unknown fields are dropped. */
  function sanitize(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('not-liftly');
    if (raw.app && raw.app !== 'liftly') throw new Error('not-liftly');
    var out = emptyData();
    out.exercises = (Array.isArray(raw.exercises) ? raw.exercises : []).filter(function (x) {
      return x && typeof x.id === 'string' && typeof x.name === 'string' && x.name.trim();
    }).map(function (x) {
      return { id: x.id, name: x.name.trim().slice(0, 60), muscle: MUSCLES.indexOf(x.muscle) >= 0 ? x.muscle : 'core', equip: EQUIPMENT.indexOf(x.equip) >= 0 ? x.equip : 'bodyweight' };
    });
    out.routines = (Array.isArray(raw.routines) ? raw.routines : []).filter(function (r) { return r && typeof r.name === 'string'; })
      .map(function (r) {
        return {
          id: typeof r.id === 'string' ? r.id : uid(),
          name: r.name.slice(0, 60),
          items: (Array.isArray(r.items) ? r.items : []).filter(function (i) { return i && typeof i.exId === 'string'; })
            .map(function (i) { return { exId: i.exId, sets: clampInt(i.sets, 1, 20, 3), reps: clampInt(i.reps, 1, 100, 10) }; })
        };
      });
    out.workouts = (Array.isArray(raw.workouts) ? raw.workouts : []).map(cleanWorkout).filter(function (w) { return w && w.end; });
    out.active = raw.active ? cleanWorkout(raw.active) : null;
    if (out.active) out.active.end = null;
    return out;
  }

  function clampInt(v, lo, hi, dflt) {
    v = Math.floor(+v);
    if (!isFinite(v)) return dflt;
    return Math.min(hi, Math.max(lo, v));
  }

  function backup(data, now) {
    return { app: 'liftly', version: 1, exported: new Date(now || Date.now()).toISOString(), exercises: data.exercises, routines: data.routines, workouts: data.workouts };
  }

  return {
    KG_PER_LB: KG_PER_LB, DAY: DAY, MUSCLES: MUSCLES, EQUIPMENT: EQUIPMENT, LIBRARY: LIBRARY,
    SAMPLE_ROUTINES: SAMPLE_ROUTINES, DEFAULT_PLATES: DEFAULT_PLATES, PERCENTS: PERCENTS,
    uid: uid, num: num, round: round, toUnit: toUnit, fromUnit: fromUnit, shown: shown,
    exerciseName: exerciseName, e1rm: e1rm, weightForReps: weightForReps, repsAtPercent: repsAtPercent,
    percentTable: percentTable, plateMath: plateMath, doneSets: doneSets, entryVolume: entryVolume,
    summarize: summarize, bestSet: bestSet, previousSets: previousSets, history: history,
    findRecords: findRecords, startWorkout: startWorkout, newEntry: newEntry, dayKey: dayKey,
    weekStart: weekStart, weekStreak: weekStreak, heatmap: heatmap, formatDuration: formatDuration,
    emptyData: emptyData, sanitize: sanitize, backup: backup
  };
});
