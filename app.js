/* Liftly: the page. Everything is stored in this browser (localStorage). */
(function () {
  'use strict';

  var C = window.LiftlyCore;
  var I = window.LiftlyI18n;
  var DATA_KEY = 'liftly.v1.data';
  var PREFS_KEY = 'liftly.v1.prefs';
  var REST_CHOICES = [0, 30, 45, 60, 90, 120, 150, 180, 240, 300];
  var BARS = { kg: [20, 15, 10, 0], lb: [45, 35, 15, 0] };

  /* ---------- State ---------- */

  function readJSON(key) {
    try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; }
  }

  var prefs = Object.assign({
    lang: null, theme: 'system', unit: 'kg', rest: 90, sound: true, vibrate: true, wake: true,
    view: 'train', progEx: null, progMetric: 'e1rm',
    plates: { kg: {}, lb: {} }, bar: { kg: 20, lb: 45 },
    tool: { target: '', w: '', r: '' }
  }, readJSON(PREFS_KEY) || {});
  if (!I.LANGS[prefs.lang]) prefs.lang = guessLang();
  if (prefs.unit !== 'lb') prefs.unit = 'kg';

  var data;
  try { data = C.sanitize(readJSON(DATA_KEY) || {}); } catch (e) { data = C.emptyData(); }

  var storageOk = true;
  function save() {
    try {
      localStorage.setItem(DATA_KEY, JSON.stringify(data));
      storageOk = true;
    } catch (e) {
      if (storageOk) toast(t('storageFull'));
      storageOk = false;
    }
    recordsCache = null;
  }
  function savePrefs() {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch (e) {}
  }

  function guessLang() {
    var langs = (navigator.languages || [navigator.language || 'en']).map(function (l) { return String(l).slice(0, 2).toLowerCase(); });
    for (var i = 0; i < langs.length; i++) if (I.LANGS[langs[i]]) return langs[i];
    return 'en';
  }

  /* ---------- Text and numbers ---------- */

  function t(key, params) { return I.t(prefs.lang, key, params); }
  function locale() { return I.LANGS[prefs.lang].locale; }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var nfCache = {};
  function fmtNum(v, digits) {
    digits = digits == null ? 2 : digits;
    var k = locale() + digits;
    if (!nfCache[k]) nfCache[k] = new Intl.NumberFormat(locale(), { maximumFractionDigits: digits });
    return nfCache[k].format(v);
  }
  function unitLabel() { return t(prefs.unit); }
  function fmtW(kg, digits) { return fmtNum(C.shown(kg, prefs.unit), digits) + '\u00a0' + unitLabel(); }
  function fmtVolume(kg) {
    var v = C.toUnit(kg, prefs.unit);
    if (v >= 10000) return fmtNum(v / 1000, 1) + '\u00a0' + t('thousandUnit', { unit: unitLabel() });
    return fmtNum(v, 0) + '\u00a0' + unitLabel();
  }
  function fmtSet(s) {
    var w = +s.w || 0;
    return w > 0 ? t('setText', { w: fmtNum(C.shown(w, prefs.unit)), unit: unitLabel(), r: fmtNum(+s.r, 0) }) : t('repsOnly', { n: +s.r });
  }
  function fmtDate(ts, opts) { return new Date(ts).toLocaleDateString(locale(), opts || { weekday: 'short', day: 'numeric', month: 'short' }); }
  function fmtTime(ts) { return new Date(ts).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }); }
  function relDay(ts) {
    var days = Math.round((startOfDay(Date.now()) - startOfDay(ts)) / C.DAY);
    try { return new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' }).format(-days, 'day'); } catch (e) { return fmtDate(ts); }
  }
  function startOfDay(ts) { var d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); }
  function durationText(ms) {
    var m = Math.round(ms / 60000);
    if (m < 60) return t('minutesShort', { n: m });
    return t('hoursMinutes', { h: Math.floor(m / 60), m: String(m % 60).padStart(2, '0') });
  }
  function icon(id, cls) { return '<svg class="ic ' + (cls || '') + '" aria-hidden="true"><use href="#i-' + id + '"/></svg>'; }

  /* ---------- Exercises ---------- */

  var builtIn = {};
  C.LIBRARY.forEach(function (ex) { builtIn[ex.id] = ex; });
  function exById(id) {
    return builtIn[id] || data.exercises.find(function (x) { return x.id === id; }) || { id: id, name: t('unknownExercise'), muscle: 'core', equip: 'bodyweight' };
  }
  function exName(id) { return C.exerciseName(exById(id), prefs.lang); }
  function allExercises() { return C.LIBRARY.concat(data.exercises); }

  function defaultName(ts) {
    var h = new Date(ts).getHours();
    return t(h < 12 ? 'morningWorkout' : h < 18 ? 'afternoonWorkout' : 'eveningWorkout');
  }

  var recordsCache = null;
  function recordsByWorkout() {
    if (recordsCache) return recordsCache;
    recordsCache = {};
    data.workouts.forEach(function (w) { recordsCache[w.id] = C.findRecords(w, data.workouts); });
    return recordsCache;
  }

  /* ---------- Shell: language, theme, tabs ---------- */

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var views = { train: renderTrain, history: renderHistory, progress: renderProgress, tools: renderTools };

  function applyLang() {
    var L = I.LANGS[prefs.lang];
    document.documentElement.lang = prefs.lang;
    document.documentElement.dir = L.dir;
    document.querySelectorAll('[data-i18n]').forEach(function (el) { el.textContent = t(el.dataset.i18n); });
    document.querySelectorAll('[data-i18n-title]').forEach(function (el) {
      el.title = t(el.dataset.i18nTitle); el.setAttribute('aria-label', el.title);
    });
    document.querySelectorAll('[data-i18n-aria]').forEach(function (el) { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
    var sel = $('#lang');
    sel.innerHTML = Object.keys(I.LANGS).map(function (k) {
      return '<option value="' + k + '"' + (k === prefs.lang ? ' selected' : '') + '>' + I.LANGS[k].name + '</option>';
    }).join('');
    document.title = 'Liftly · ' + t('tagline');
  }

  function effectiveTheme() {
    if (prefs.theme === 'light' || prefs.theme === 'dark') return prefs.theme;
    return window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  function applyTheme() {
    if (prefs.theme === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = prefs.theme;
    $('#themeBtn use').setAttribute('href', effectiveTheme() === 'dark' ? '#i-sun' : '#i-moon');
  }

  function show(view, focus) {
    if (!views[view]) view = 'train';
    prefs.view = view; savePrefs();
    document.querySelectorAll('.tab').forEach(function (b) {
      var on = b.dataset.view === view;
      b.classList.toggle('on', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    document.querySelectorAll('.view').forEach(function (v) { v.hidden = v.id !== 'view-' + view; });
    render();
    if (focus) $('#main').focus({ preventScroll: true });
  }

  // Re-render the current view, keeping focus on the same control.
  function render() {
    var active = document.activeElement;
    var key = active && active.dataset && active.dataset.focus;
    var caret = key && active.selectionStart != null ? [active.selectionStart, active.selectionEnd] : null;
    views[prefs.view]($('#view-' + prefs.view));
    if (key) {
      var again = document.querySelector('[data-focus="' + CSS.escape(key) + '"]');
      if (again) {
        again.focus({ preventScroll: true });
        if (caret && again.setSelectionRange) { try { again.setSelectionRange(caret[0], caret[1]); } catch (e) {} }
      }
    }
    tick();
  }

  /* ---------- Train: home ---------- */

  function renderTrain(el) {
    if (data.active) return renderActive(el);
    var starts = data.workouts.map(function (w) { return w.start; });
    var streak = C.weekStreak(starts);
    var weekFrom = C.weekStart(Date.now());
    var thisWeek = starts.filter(function (s) { return s >= weekFrom; }).length;
    var last = data.workouts.reduce(function (m, w) { return !m || w.start > m.start ? w : m; }, null);
    var h = new Date().getHours();

    var html = '<div class="hero card">' +
      '<div class="hero-text"><p class="eyebrow">' + esc(t(h < 12 ? 'helloMorning' : h < 18 ? 'helloAfternoon' : 'helloEvening')) + '</p>' +
      '<h1>' + esc(t('readyTitle')) + '</h1>' +
      '<p class="muted">' + (last ? esc(t('lastWorkout', { name: last.name, when: relDay(last.start) })) : esc(t('firstWorkoutHint'))) + '</p></div>' +
      '<div class="stat-row">' +
        stat(icon('flame', 'hot'), fmtNum(streak, 0), t('weekStreak', { n: streak })) +
        stat(icon('bolt'), fmtNum(thisWeek, 0), t('thisWeekN', { n: thisWeek })) +
        stat(icon('trophy'), fmtNum(data.workouts.length, 0), t('totalN', { n: data.workouts.length })) +
      '</div>' +
      '<button class="btn primary big" data-act="start-empty">' + icon('play') + esc(t('startEmpty')) + '</button>' +
      '</div>';

    html += '<div class="section-head"><h2>' + esc(t('routines')) + '</h2>' +
      (data.routines.length ? '<button class="btn ghost" data-act="routine-new">' + icon('plus') + esc(t('newRoutine')) + '</button>' : '') + '</div>';

    if (!data.routines.length) {
      html += '<div class="empty card"><div class="empty-art">' + icon('logo') + '</div><h3>' + esc(t('noRoutines')) + '</h3>' +
        '<p class="muted">' + esc(t('noRoutinesHint')) + '</p><div class="btn-row center">' +
        '<button class="btn primary" data-act="add-samples">' + esc(t('addSamples')) + '</button>' +
        '<button class="btn" data-act="routine-new">' + icon('plus') + esc(t('newRoutine')) + '</button></div></div>';
    } else {
      html += '<div class="routine-grid">' + data.routines.map(routineCard).join('') + '</div>';
    }
    el.innerHTML = html;
  }

  function stat(ic, value, label) {
    return '<div class="stat">' + ic + '<strong>' + value + '</strong><span>' + esc(label) + '</span></div>';
  }

  function routineCard(r) {
    var last = data.workouts.filter(function (w) { return w.routineId === r.id; })
      .reduce(function (m, w) { return Math.max(m, w.start); }, 0);
    var list = r.items.slice(0, 5).map(function (it) {
      return '<li><span>' + esc(exName(it.exId)) + '</span><span class="muted num">' + esc(t('setsByReps', { s: it.sets, r: it.reps })) + '</span></li>';
    }).join('');
    var more = r.items.length > 5 ? '<li class="muted">' + esc(t('andMore', { n: r.items.length - 5 })) + '</li>' : '';
    return '<article class="routine card" data-routine="' + esc(r.id) + '">' +
      '<header><h3>' + esc(r.name) + '</h3><button class="icon-btn sm" data-act="routine-edit" title="' + esc(t('edit')) + '" aria-label="' + esc(t('editNamed', { name: r.name })) + '">' + icon('dots') + '</button></header>' +
      '<ul class="routine-list">' + (list || '<li class="muted">' + esc(t('noExercisesYet')) + '</li>') + more + '</ul>' +
      '<footer><span class="muted small">' + esc(last ? t('lastDone', { when: relDay(last) }) : t('neverDone')) + '</span>' +
      '<button class="btn primary sm" data-act="routine-start"' + (r.items.length ? '' : ' disabled') + '>' + icon('play') + esc(t('start')) + '</button></footer>' +
      '</article>';
  }

  /* ---------- Train: active workout ---------- */

  function renderActive(el) {
    var w = data.active;
    var s = C.summarize(w);
    var total = w.entries.reduce(function (n, e) { return n + e.sets.length; }, 0);
    var html = '<div class="active-head card">' +
      '<div class="active-top"><label class="sr-only" for="wname">' + esc(t('workoutName')) + '</label>' +
      '<input id="wname" class="title-input" data-field="wname" data-focus="wname" maxlength="80" value="' + esc(w.name) + '" placeholder="' + esc(defaultName(w.start)) + '">' +
      '<span class="live-dot" aria-hidden="true"></span></div>' +
      '<div class="active-meta"><span class="timer num" id="elapsed">' + C.formatDuration(Date.now() - w.start) + '</span>' +
      '<span>' + esc(t('setsDone', { d: s.sets, n: total })) + '</span><span>' + esc(fmtVolume(s.volume)) + '</span></div>' +
      '<div class="progress-line" aria-hidden="true"><i style="width:' + (total ? Math.round(s.sets / total * 100) : 0) + '%"></i></div>' +
      '<div class="btn-row"><button class="btn ghost danger" data-act="discard">' + esc(t('discard')) + '</button>' +
      '<button class="btn primary" data-act="finish">' + icon('check') + esc(t('finish')) + '</button></div></div>';

    if (!w.entries.length) {
      html += '<div class="empty card slim"><p class="muted">' + esc(t('emptyWorkoutHint')) + '</p></div>';
    }
    html += w.entries.map(function (e, i) { return entryCard(e, i, w.entries.length); }).join('');
    html += '<button class="btn add-ex" data-act="add-exercise">' + icon('plus') + esc(t('addExercise')) + '</button>';
    html += '<label class="note-field"><span>' + esc(t('notes')) + '</span><textarea data-field="wnote" data-focus="wnote" rows="2" maxlength="2000" placeholder="' + esc(t('notesPh')) + '">' + esc(w.note) + '</textarea></label>';
    el.innerHTML = html;
  }

  function entryCard(e, idx, count) {
    var ex = exById(e.exId);
    var prev = C.previousSets(data.workouts, e.exId, data.active.start);
    var hist = C.history(data.workouts, e.exId);
    var bestBefore = hist.reduce(function (m, p) { return Math.max(m, p.e1rm); }, 0);
    var u = unitLabel();
    var rows = e.sets.map(function (s, i) {
      var p = prev[i];
      var key = e.id + ':' + i;
      var pr = s.done && hist.length && +s.w > 0 && C.e1rm(+s.w, +s.r) > bestBefore + 1e-9;
      return '<div class="set-row' + (s.done ? ' done' : '') + '" role="row">' +
        '<span class="set-no num" role="cell">' + (pr ? icon('trophy', 'pr') : fmtNum(i + 1, 0)) + '</span>' +
        '<span role="cell"><button class="prev num" data-act="use-prev" data-i="' + i + '"' + (p ? '' : ' disabled') + ' title="' + esc(p ? t('usePrev') : t('noPrev')) + '">' + (p ? esc(fmtSet(p)) : '—') + '</button></span>' +
        '<span role="cell"><input class="num" inputmode="decimal" autocomplete="off" data-field="w" data-i="' + i + '" data-focus="' + key + ':w" value="' + (s.w === '' ? '' : esc(fmtInput(C.shown(s.w, prefs.unit)))) + '" placeholder="' + (p ? esc(fmtInput(C.shown(p.w, prefs.unit))) : '0') + '" aria-label="' + esc(t('weightSetN', { n: i + 1, unit: u })) + '"></span>' +
        '<span role="cell"><input class="num" inputmode="numeric" autocomplete="off" data-field="r" data-i="' + i + '" data-focus="' + key + ':r" value="' + (s.r === '' ? '' : esc(s.r)) + '" placeholder="' + esc(p ? p.r : (e.target || '')) + '" aria-label="' + esc(t('repsSetN', { n: i + 1 })) + '"></span>' +
        '<span role="cell"><button class="tick" data-act="toggle-set" data-i="' + i + '" data-focus="' + key + ':t" aria-pressed="' + s.done + '" aria-label="' + esc(t(s.done ? 'undoSetN' : 'doneSetN', { n: i + 1 })) + '">' + icon('check') + '</button></span>' +
        '</div>';
    }).join('');
    var target = e.target ? '<span class="tag soft">' + esc(t('targetReps', { n: e.target })) + '</span>' : '';
    var best = bestBefore ? '<span class="muted small">' + esc(t('bestEst', { w: fmtW(bestBefore, 1) })) + '</span>' : '';
    return '<article class="entry card" data-entry="' + esc(e.id) + '">' +
      '<header><div class="entry-title"><h3>' + esc(exName(e.exId)) + '</h3><div class="tags"><span class="tag m-' + ex.muscle + '">' + esc(t('m_' + ex.muscle)) + '</span>' + target + '</div></div>' +
      '<div class="entry-tools">' +
        '<button class="icon-btn sm" data-act="entry-up" data-focus="' + e.id + ':up"' + (idx === 0 ? ' disabled' : '') + ' aria-label="' + esc(t('moveUp')) + '" title="' + esc(t('moveUp')) + '">' + icon('up') + '</button>' +
        '<button class="icon-btn sm" data-act="entry-down" data-focus="' + e.id + ':down"' + (idx === count - 1 ? ' disabled' : '') + ' aria-label="' + esc(t('moveDown')) + '" title="' + esc(t('moveDown')) + '">' + icon('down') + '</button>' +
        '<button class="icon-btn sm" data-act="entry-remove" aria-label="' + esc(t('removeExercise')) + '" title="' + esc(t('removeExercise')) + '">' + icon('trash') + '</button>' +
      '</div></header>' +
      '<div class="sets" role="table" aria-label="' + esc(exName(e.exId)) + '">' +
        '<div class="set-row head" role="row"><span role="columnheader">' + esc(t('setCol')) + '</span><span role="columnheader">' + esc(t('prevCol')) + '</span><span role="columnheader">' + esc(u) + '</span><span role="columnheader">' + esc(t('repsCol')) + '</span><span role="columnheader"><span class="sr-only">' + esc(t('doneCol')) + '</span></span></div>' +
        rows + '</div>' +
      '<footer class="entry-foot"><button class="chip" data-act="set-add" data-focus="' + e.id + ':add">' + icon('plus') + esc(t('addSet')) + '</button>' +
      '<button class="chip" data-act="set-remove" data-focus="' + e.id + ':rm"' + (e.sets.length <= 1 ? ' disabled' : '') + '>' + icon('minus') + esc(t('removeSet')) + '</button>' + best + '</footer>' +
      '</article>';
  }

  function fmtInput(v) { return String(Math.round(v * 100) / 100); }

  function findEntry(el) {
    var host = el.closest('[data-entry]');
    if (!host || !data.active) return null;
    return data.active.entries.find(function (e) { return e.id === host.dataset.entry; }) || null;
  }

  function startWorkout(opts) {
    if (data.active) { show('train'); toast(t('alreadyTraining')); return; }
    data.active = C.startWorkout(opts, data.workouts);
    save();
    show('train');
    keepAwake(true);
    var first = document.querySelector('[data-field="w"]');
    if (first && matchMedia('(hover: hover)').matches) first.focus();
  }

  function toggleSet(entry, i) {
    var s = entry.sets[i];
    if (!s) return;
    if (!s.done) {
      var p = C.previousSets(data.workouts, entry.exId, data.active.start)[i];
      if (s.w === '' && p) s.w = p.w;
      if (s.r === '' || !(+s.r > 0)) s.r = p ? p.r : (entry.target || '');
      if (!(+s.r > 0)) {
        s.r = '';
        toast(t('needReps'));
        render();
        var r = document.querySelector('[data-focus="' + CSS.escape(entry.id + ':' + i + ':r') + '"]');
        if (r) r.focus();
        return;
      }
      s.done = true;
      startRest();
    } else {
      s.done = false;
    }
    save();
    render();
  }

  function finishWorkout() {
    var w = data.active;
    var s = C.summarize(w);
    if (!s.sets) {
      openSheet(confirmSheet(t('nothingDoneTitle'), t('nothingDoneBody'), t('discard'), function () { discardWorkout(true); }, true));
      return;
    }
    w.end = Date.now();
    if (!w.name.trim()) w.name = defaultName(w.start);
    w.entries = w.entries.map(function (e) {
      return { id: e.id, exId: e.exId, target: e.target, sets: e.sets.filter(function (x) { return x.done && +x.r > 0; }) };
    }).filter(function (e) { return e.sets.length; });
    data.workouts.push(w);
    data.active = null;
    save();
    stopRest();
    keepAwake(false);
    show('train');
    openSheet(summarySheet(w));
  }

  function discardWorkout(quiet) {
    var kept = data.active;
    data.active = null;
    save(); stopRest(); keepAwake(false);
    show('train');
    if (!quiet) toast(t('workoutDiscarded'), function () { data.active = kept; save(); show('train'); keepAwake(true); });
  }

  /* ---------- Rest timer ---------- */

  var rest = null; // { end, total }
  function startRest() {
    if (!prefs.rest) return;
    rest = { end: Date.now() + prefs.rest * 1000, total: prefs.rest * 1000, rung: false };
    tick();
  }
  function stopRest() { rest = null; $('#restBar').hidden = true; document.body.classList.remove('resting'); }

  var ticker = null;
  function tick() {
    var el = document.getElementById('elapsed');
    if (el && data.active) el.textContent = C.formatDuration(Date.now() - data.active.start);
    var bar = $('#restBar');
    if (rest) {
      var left = rest.end - Date.now();
      bar.hidden = false;
      document.body.classList.add('resting');
      $('#restTime').textContent = C.formatDuration(Math.max(0, left) + 999);
      $('#restFill').style.width = Math.max(0, Math.min(100, left / rest.total * 100)) + '%';
      bar.classList.toggle('over', left <= 0);
      if (left <= 0 && !rest.rung) {
        rest.rung = true;
        chime();
        announce(t('restOver'));
        setTimeout(function () { if (rest && rest.rung) stopRest(); }, 2500);
      }
    }
    var need = !!(data.active || rest);
    if (need && !ticker) ticker = setInterval(tick, 250);
    if (!need && ticker) { clearInterval(ticker); ticker = null; }
  }

  var audio = null;
  function chime() {
    if (prefs.vibrate && navigator.vibrate) { try { navigator.vibrate([180, 90, 180]); } catch (e) {} }
    if (!prefs.sound) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.18].forEach(function (offset, i) {
        var o = audio.createOscillator(), g = audio.createGain();
        o.type = 'sine';
        o.frequency.value = i ? 1046.5 : 784;
        g.gain.setValueAtTime(0.0001, audio.currentTime + offset);
        g.gain.exponentialRampToValueAtTime(0.25, audio.currentTime + offset + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + offset + 0.45);
        o.connect(g); g.connect(audio.destination);
        o.start(audio.currentTime + offset); o.stop(audio.currentTime + offset + 0.5);
      });
    } catch (e) {}
  }

  var wakeLock = null;
  function keepAwake(on) {
    if (!('wakeLock' in navigator)) return;
    if (on && prefs.wake && data.active && document.visibilityState === 'visible') {
      if (wakeLock) return;
      navigator.wakeLock.request('screen').then(function (l) {
        wakeLock = l;
        l.addEventListener('release', function () { wakeLock = null; });
      }).catch(function () {});
    } else if (!on && wakeLock) {
      wakeLock.release().catch(function () {});
      wakeLock = null;
    }
  }

  /* ---------- History ---------- */

  function renderHistory(el) {
    var list = data.workouts.slice().sort(function (a, b) { return b.start - a.start; });
    var starts = list.map(function (w) { return w.start; });
    var monthFrom = new Date(); monthFrom.setDate(1); monthFrom.setHours(0, 0, 0, 0);
    var month = list.filter(function (w) { return w.start >= monthFrom.getTime(); });
    var monthVol = month.reduce(function (v, w) { return v + C.summarize(w).volume; }, 0);
    var html = '<div class="card heat-card"><div class="section-head tight"><h2>' + esc(t('consistency')) + '</h2><span class="muted small">' + esc(t('last16Weeks')) + '</span></div>' +
      heatmapHTML(starts) +
      '<div class="stat-row">' +
        stat(icon('flame', 'hot'), fmtNum(C.weekStreak(starts), 0), t('weekStreak', { n: C.weekStreak(starts) })) +
        stat(icon('cal'), fmtNum(month.length, 0), t('thisMonthN', { n: month.length })) +
        stat(icon('chart'), esc(fmtVolume(monthVol)), t('liftedThisMonth')) +
      '</div></div>';

    if (!list.length) {
      html += '<div class="empty card"><h3>' + esc(t('noHistory')) + '</h3><p class="muted">' + esc(t('noHistoryHint')) + '</p>' +
        '<div class="btn-row center"><button class="btn primary" data-act="goto" data-view="train">' + esc(t('goTrain')) + '</button></div></div>';
      el.innerHTML = html;
      return;
    }
    var recs = recordsByWorkout();
    var lastMonth = '';
    list.forEach(function (w) {
      var m = new Date(w.start).toLocaleDateString(locale(), { month: 'long', year: 'numeric' });
      if (m !== lastMonth) {
        if (lastMonth) html += '</div>';
        html += '<h2 class="month">' + esc(m) + '</h2><div class="hist-list">';
        lastMonth = m;
      }
      var s = C.summarize(w);
      var n = (recs[w.id] || []).length;
      html += '<button class="hist-item card" data-act="open-workout" data-id="' + esc(w.id) + '">' +
        '<span class="hist-date"><strong class="num">' + fmtNum(new Date(w.start).getDate(), 0) + '</strong><span>' + esc(new Date(w.start).toLocaleDateString(locale(), { weekday: 'short' })) + '</span></span>' +
        '<span class="hist-main"><strong>' + esc(w.name) + '</strong><span class="muted small">' +
          esc([durationText(s.duration), t('setsN', { n: s.sets }), fmtVolume(s.volume)].join(' · ')) + '</span>' +
          '<span class="hist-ex small">' + esc(w.entries.map(function (e) { return exName(e.exId); }).join(', ')) + '</span></span>' +
        (n ? '<span class="badge gold">' + icon('trophy') + fmtNum(n, 0) + '</span>' : '') +
        '</button>';
    });
    html += '</div>';
    el.innerHTML = html;
  }

  function heatmapHTML(starts) {
    var cols = C.heatmap(starts, 16);
    var dayNames = [];
    for (var i = 0; i < 7; i++) dayNames.push(new Date(cols[0][i].ts).toLocaleDateString(locale(), { weekday: 'narrow' }));
    var html = '<div class="heat" role="img" aria-label="' + esc(t('heatLabel', { n: starts.filter(function (s) { return s >= cols[0][0].ts; }).length })) + '">' +
      '<div class="heat-days" aria-hidden="true">' + dayNames.map(function (d, i) { return '<span>' + (i % 2 ? '' : esc(d)) + '</span>'; }).join('') + '</div>' +
      '<div class="heat-grid">';
    cols.forEach(function (col) {
      html += '<div class="heat-col">' + col.map(function (c) {
        var lvl = c.future ? 'f' : Math.min(c.count, 2);
        return '<i class="l' + lvl + '" title="' + esc(fmtDate(c.ts) + (c.count ? ' · ' + t('workoutsN', { n: c.count }) : '')) + '"></i>';
      }).join('') + '</div>';
    });
    return html + '</div></div>';
  }

  function workoutSheet(w) {
    var s = C.summarize(w);
    var recs = recordsByWorkout()[w.id] || [];
    var recEx = {};
    recs.forEach(function (r) { recEx[r.exId] = true; });
    return {
      html: function () {
        return sheetHead(w.name, fmtDate(w.start, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + ' · ' + fmtTime(w.start)) +
          '<div class="mini-stats">' + miniStat(durationText(s.duration), t('duration')) + miniStat(fmtNum(s.sets, 0), t('setsLabel')) + miniStat(fmtVolume(s.volume), t('volume')) + '</div>' +
          w.entries.map(function (e) {
            var best = C.bestSet(e);
            return '<section class="detail-ex"><h3>' + esc(exName(e.exId)) + (recEx[e.exId] ? ' <span class="badge gold">' + icon('trophy') + esc(t('record')) + '</span>' : '') + '</h3>' +
              '<ol class="detail-sets">' + e.sets.map(function (x) { return '<li class="num' + (best && x.w === best.w && +x.r === best.r ? ' top' : '') + '">' + esc(fmtSet(x)) + '</li>'; }).join('') + '</ol>' +
              (best && best.w > 0 ? '<p class="muted small">' + esc(t('bestEst', { w: fmtW(best.e1rm, 1) })) + '</p>' : '') + '</section>';
          }).join('') +
          (w.note ? '<p class="detail-note">' + esc(w.note) + '</p>' : '') +
          '<div class="btn-row sheet-actions"><button class="btn ghost danger" data-act="delete-workout">' + icon('trash') + esc(t('delete')) + '</button>' +
          '<button class="btn" data-act="save-routine">' + esc(t('saveAsRoutine')) + '</button>' +
          '<button class="btn primary" data-act="repeat-workout"' + (data.active ? ' disabled title="' + esc(t('alreadyTraining')) + '"' : '') + '>' + icon('repeat') + esc(t('repeat')) + '</button></div>';
      },
      onClick: function (act) {
        if (act === 'delete-workout') {
          var idx = data.workouts.indexOf(w);
          if (idx < 0) return;
          data.workouts.splice(idx, 1); save(); closeSheet(); render();
          toast(t('workoutDeleted'), function () { data.workouts.splice(idx, 0, w); save(); render(); });
        } else if (act === 'repeat-workout') {
          closeAll();
          startWorkout({ name: w.name, routineId: w.routineId, items: w.entries.map(function (e) { return { exId: e.exId, sets: e.sets.length, reps: e.target || null }; }) });
        } else if (act === 'save-routine') {
          openSheet(routineSheet(null, routineFromWorkout(w)));
        }
      }
    };
  }

  function routineFromWorkout(w) {
    return {
      name: w.name,
      items: w.entries.map(function (e) {
        var reps = e.target || Math.round(e.sets.reduce(function (n, s) { return n + (+s.r || 0); }, 0) / Math.max(1, e.sets.length)) || 10;
        return { exId: e.exId, sets: Math.max(1, e.sets.length), reps: reps };
      })
    };
  }

  function miniStat(v, label) { return '<div><strong class="num">' + esc(v) + '</strong><span>' + esc(label) + '</span></div>'; }

  function summarySheet(w) {
    var s = C.summarize(w);
    var recs = C.findRecords(w, data.workouts);
    return {
      html: function () {
        var head = '<div class="summary-hero' + (recs.length ? ' gold' : '') + '">' + icon(recs.length ? 'trophy' : 'check') +
          '<h2 id="sheetTitle">' + esc(recs.length ? t('newRecords', { n: recs.length }) : t('niceWork')) + '</h2>' +
          '<p class="muted">' + esc(w.name) + '</p></div>';
        var recList = recs.length ? '<ul class="rec-list">' + recs.map(function (r) {
          var v = r.kind === 'reps' ? t('repsOnly', { n: r.value }) : fmtW(r.value, 1);
          var before = r.kind === 'reps' ? t('repsOnly', { n: r.before }) : fmtW(r.before, 1);
          return '<li><strong>' + esc(exName(r.exId)) + '</strong><span>' + esc(t('rec_' + r.kind)) + ': <b class="num">' + esc(v) + '</b> <span class="muted">(' + esc(t('wasValue', { v: before })) + ')</span></span></li>';
        }).join('') + '</ul>' : '';
        return '<button class="icon-btn sheet-x" data-act="close" aria-label="' + esc(t('close')) + '">' + icon('x') + '</button>' + head +
          '<div class="mini-stats">' + miniStat(durationText(s.duration), t('duration')) + miniStat(fmtNum(s.sets, 0), t('setsLabel')) + miniStat(fmtVolume(s.volume), t('volume')) + '</div>' +
          recList +
          '<div class="btn-row sheet-actions">' + (w.routineId ? '' : '<button class="btn" data-act="save-routine">' + esc(t('saveAsRoutine')) + '</button>') +
          '<button class="btn primary" data-act="close" autofocus>' + esc(t('done')) + '</button></div>';
      },
      onClick: function (act) {
        if (act === 'save-routine') openSheet(routineSheet(null, routineFromWorkout(w)));
      }
    };
  }

  /* ---------- Progress ---------- */

  function renderProgress(el) {
    var counts = {};
    data.workouts.forEach(function (w) { w.entries.forEach(function (e) { counts[e.exId] = (counts[e.exId] || 0) + 1; }); });
    var ids = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] || exName(a).localeCompare(exName(b)); });
    if (!ids.length) {
      el.innerHTML = '<div class="empty card"><div class="empty-art">' + icon('chart') + '</div><h3>' + esc(t('noProgress')) + '</h3><p class="muted">' + esc(t('noProgressHint')) + '</p></div>';
      return;
    }
    if (ids.indexOf(prefs.progEx) < 0) prefs.progEx = ids[0];
    var exId = prefs.progEx;
    var hist = C.history(data.workouts, exId);
    var metric = prefs.progMetric;
    var weighted = hist.some(function (p) { return p.heaviest > 0; });
    if (!weighted && metric !== 'reps') metric = 'reps';
    if (weighted && metric === 'reps') metric = 'e1rm';
    var metrics = weighted ? ['e1rm', 'heaviest', 'volume'] : ['reps'];

    var html = '<div class="card prog-card"><div class="prog-head">' +
      '<label class="field grow"><span>' + esc(t('exercise')) + '</span><select data-field="progEx" data-focus="progEx">' +
      ids.map(function (id) { return '<option value="' + esc(id) + '"' + (id === exId ? ' selected' : '') + '>' + esc(exName(id)) + ' (' + fmtNum(counts[id], 0) + ')</option>'; }).join('') +
      '</select></label>' +
      '<div class="seg" role="group" aria-label="' + esc(t('metric')) + '">' + metrics.map(function (m) {
        return '<button data-act="metric" data-m="' + m + '" data-focus="metric-' + m + '" aria-pressed="' + (m === metric) + '">' + esc(t('metric_' + m)) + '</button>';
      }).join('') + '</div></div>';

    var pts = hist.map(function (p) { return { x: p.date, y: metric === 'reps' ? p.maxReps : metric === 'volume' ? p.volume : metric === 'heaviest' ? p.heaviest : p.e1rm }; });
    html += chartHTML(pts, metric);
    var bestE = hist.reduce(function (m, p) { return Math.max(m, p.e1rm); }, 0);
    var heavy = hist.reduce(function (m, p) { return Math.max(m, p.heaviest); }, 0);
    var reps = hist.reduce(function (m, p) { return Math.max(m, p.maxReps); }, 0);
    var firstE = hist[0] ? hist[0].e1rm : 0;
    html += '<div class="mini-stats four">' +
      (weighted ? miniStat(fmtW(bestE, 1), t('bestEstMax')) + miniStat(fmtW(heavy), t('metric_heaviest')) : miniStat(t('repsOnly', { n: reps }), t('metric_reps'))) +
      miniStat(fmtNum(hist.length, 0), t('sessions')) +
      (weighted && hist.length > 1 ? miniStat((bestE >= firstE ? '+' : '') + fmtNum(Math.round((bestE - firstE) / Math.max(firstE, 1) * 100), 0) + '%', t('sinceFirst')) : miniStat(relDay(hist[hist.length - 1].date), t('lastTime'))) +
      '</div></div>';

    html += '<div class="two-col"><section class="card"><h2>' + esc(t('recentSessions')) + '</h2><table class="tbl"><thead><tr><th>' + esc(t('date')) + '</th><th>' + esc(t('bestSet')) + '</th><th>' + esc(weighted ? t('estMax') : t('metric_volume')) + '</th></tr></thead><tbody>' +
      hist.slice(-8).reverse().map(function (p) {
        return '<tr><td>' + esc(fmtDate(p.date)) + '</td><td class="num">' + esc(fmtSet(p.best)) + '</td><td class="num">' + esc(weighted ? fmtW(p.e1rm, 1) : t('repsOnly', { n: p.maxReps })) + '</td></tr>';
      }).join('') + '</tbody></table></section>';

    var recs = recordsByWorkout();
    var recent = [];
    data.workouts.slice().sort(function (a, b) { return b.start - a.start; }).forEach(function (w) {
      (recs[w.id] || []).forEach(function (r) { if (recent.length < 8 && r.kind !== 'weight') recent.push({ r: r, at: w.start }); });
    });
    html += '<section class="card"><h2>' + icon('trophy', 'gold-ic') + esc(t('recentRecords')) + '</h2>' +
      (recent.length ? '<ul class="rec-list compact">' + recent.map(function (x) {
        var v = x.r.kind === 'reps' ? t('repsOnly', { n: x.r.value }) : fmtW(x.r.value, 1);
        return '<li><strong>' + esc(exName(x.r.exId)) + '</strong><span><b class="num">' + esc(v) + '</b> <span class="muted">' + esc(t('rec_' + x.r.kind)) + ' · ' + esc(relDay(x.at)) + '</span></span></li>';
      }).join('') + '</ul>' : '<p class="muted">' + esc(t('noRecordsYet')) + '</p>') + '</section></div>';
    el.innerHTML = html;
  }

  function chartHTML(pts, metric) {
    if (pts.length < 2) {
      return '<div class="chart-empty muted">' + esc(t('needTwo')) + '</div>';
    }
    var W = 640, H = 240, L = 52, R = 16, T = 16, B = 30;
    var xs = pts.map(function (p) { return p.x; }), ys = pts.map(function (p) { return metric === 'reps' ? p.y : C.toUnit(p.y, prefs.unit); });
    var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
    var y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
    var pad = (y1 - y0) * 0.15 || Math.max(1, y1 * 0.1);
    y0 = Math.max(0, y0 - pad); y1 = y1 + pad;
    var rtl = I.LANGS[prefs.lang].dir === 'rtl';
    function X(v) { var f = x1 === x0 ? 0.5 : (v - x0) / (x1 - x0); if (rtl) f = 1 - f; return L + f * (W - L - R); }
    function Y(v) { return T + (1 - (v - y0) / (y1 - y0)) * (H - T - B); }
    var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + X(p.x).toFixed(1) + ' ' + Y(ys[i]).toFixed(1); }).join(' ');
    var area = d + ' L' + X(pts[pts.length - 1].x).toFixed(1) + ' ' + (H - B) + ' L' + X(pts[0].x).toFixed(1) + ' ' + (H - B) + ' Z';
    var grid = '';
    for (var g = 0; g <= 3; g++) {
      var v = y0 + (y1 - y0) * g / 3;
      grid += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '"/>' +
        '<text x="' + (L - 8) + '" y="' + (Y(v) + 4).toFixed(1) + '" text-anchor="end">' + esc(fmtNum(v, v < 20 ? 1 : 0)) + '</text>';
    }
    var maxI = ys.indexOf(Math.max.apply(null, ys));
    var dots = pts.map(function (p, i) {
      var label = fmtDate(p.x) + ': ' + (metric === 'reps' ? t('repsOnly', { n: p.y }) : fmtW(p.y, 1));
      return '<circle class="' + (i === maxI ? 'peak' : '') + '" cx="' + X(p.x).toFixed(1) + '" cy="' + Y(ys[i]).toFixed(1) + '" r="' + (i === maxI ? 5.5 : 3.5) + '"><title>' + esc(label) + '</title></circle>';
    }).join('');
    var unit = metric === 'reps' ? t('repsCol') : unitLabel();
    return '<figure class="chart"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(t('chartLabel', { metric: t('metric_' + metric), from: fmtDate(x0), to: fmtDate(x1) })) + '">' +
      '<defs><linearGradient id="fillg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".28"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>' +
      '<g class="grid">' + grid + '</g>' +
      '<path class="area" d="' + area + '" fill="url(#fillg)"/><path class="line" d="' + d + '"/>' + dots +
      '<text class="axis" x="' + X(x0) + '" y="' + (H - 8) + '" text-anchor="' + (rtl ? 'end' : 'start') + '">' + esc(fmtDate(x0, { day: 'numeric', month: 'short' })) + '</text>' +
      '<text class="axis" x="' + X(x1) + '" y="' + (H - 8) + '" text-anchor="' + (rtl ? 'start' : 'end') + '">' + esc(fmtDate(x1, { day: 'numeric', month: 'short' })) + '</text>' +
      '<text class="axis unit" x="' + (L - 8) + '" y="10" text-anchor="end">' + esc(unit) + '</text>' +
      '</svg></figure>';
  }

  /* ---------- Tools ---------- */

  function platesFor(unit) {
    var have = prefs.plates[unit] || {};
    return C.DEFAULT_PLATES[unit].map(function (w) {
      var n = have[w];
      return { w: w, pairs: n === undefined || n === '' || n === null ? Infinity : +n };
    });
  }

  function renderTools(el) {
    var u = prefs.unit;
    var bar = prefs.bar[u];
    if (BARS[u].indexOf(bar) < 0) bar = BARS[u][0];
    var html = '<div class="two-col"><section class="card tool">' +
      '<h2>' + esc(t('plateCalc')) + '</h2><p class="muted small">' + esc(t('plateCalcHint')) + '</p>' +
      '<div class="field-row"><label class="field grow"><span>' + esc(t('targetWeight', { unit: unitLabel() })) + '</span>' +
      '<input class="num big-input" inputmode="decimal" data-field="tool-target" data-focus="tool-target" value="' + esc(prefs.tool.target) + '" placeholder="100"></label>' +
      '<label class="field"><span>' + esc(t('bar')) + '</span><select data-field="tool-bar" data-focus="tool-bar">' +
      BARS[u].map(function (b) { return '<option value="' + b + '"' + (b === bar ? ' selected' : '') + '>' + esc(b ? fmtNum(b) + ' ' + unitLabel() : t('noBar')) + '</option>'; }).join('') +
      '</select></label></div><div id="plateOut" aria-live="polite">' + plateOutput() + '</div>' +
      '<details class="plates-have"><summary>' + esc(t('platesYouHave')) + '</summary><p class="muted small">' + esc(t('platesYouHaveHint')) + '</p><div class="plate-inv">' +
      C.DEFAULT_PLATES[u].map(function (w) {
        var v = (prefs.plates[u] || {})[w];
        return '<label><span class="plate-chip p' + plateClass(w, u) + '">' + esc(fmtNum(w)) + '</span><input class="num" inputmode="numeric" data-field="plate-have" data-w="' + w + '" data-focus="plate-' + w + '" value="' + (v === undefined || v === null ? '' : esc(v)) + '" placeholder="∞" aria-label="' + esc(t('pairsOf', { w: fmtNum(w), unit: unitLabel() })) + '"></label>';
      }).join('') + '</div></details></section>';

    html += '<section class="card tool"><h2>' + esc(t('oneRm')) + '</h2><p class="muted small">' + esc(t('oneRmHint')) + '</p>' +
      '<div class="field-row"><label class="field grow"><span>' + esc(t('weightLifted', { unit: unitLabel() })) + '</span><input class="num" inputmode="decimal" data-field="tool-w" data-focus="tool-w" value="' + esc(prefs.tool.w) + '" placeholder="80"></label>' +
      '<label class="field grow"><span>' + esc(t('repsCol')) + '</span><input class="num" inputmode="numeric" data-field="tool-r" data-focus="tool-r" value="' + esc(prefs.tool.r) + '" placeholder="5"></label></div>' +
      '<div id="ormOut" aria-live="polite">' + ormOutput() + '</div></section></div>';
    el.innerHTML = html;
  }

  function plateClass(w, unit) {
    var kg = unit === 'lb' ? w * C.KG_PER_LB : w;
    return kg >= 24 ? 25 : kg >= 19 ? 20 : kg >= 14 ? 15 : kg >= 9 ? 10 : kg >= 4.5 ? 5 : 'small';
  }

  function plateOutput() {
    var u = prefs.unit;
    var target = C.num(String(prefs.tool.target));
    var bar = BARS[u].indexOf(prefs.bar[u]) >= 0 ? prefs.bar[u] : BARS[u][0];
    if (!(target > 0)) return '<div class="bar-viz empty">' + barSVG([]) + '</div><p class="muted">' + esc(t('enterTarget')) + '</p>';
    if (target > (u === 'kg' ? 600 : 1300)) return '<p class="warn">' + esc(t('tooHeavy')) + '</p>';
    var r = C.plateMath(target, bar, platesFor(u));
    if (r.belowBar) return '<p class="warn">' + esc(t('belowBar', { w: fmtNum(bar) + ' ' + unitLabel() })) + '</p>';
    var side = r.perSide.length ? r.perSide.map(function (w) { return fmtNum(w); }).join(' + ') : t('emptyBar');
    return '<div class="bar-viz">' + barSVG(r.perSide) + '</div>' +
      '<p class="plate-line"><span class="muted">' + esc(t('eachSide')) + '</span> <strong class="num">' + esc(side) + '</strong></p>' +
      (r.short > 0.001 ? '<p class="warn">' + esc(t('closest', { w: fmtNum(r.total) + ' ' + unitLabel(), d: fmtNum(r.short) })) + '</p>' : '<p class="ok">' + esc(t('exactLoad', { w: fmtNum(r.total) + ' ' + unitLabel() })) + '</p>');
  }

  function barSVG(side) {
    var u = prefs.unit, W = 320, H = 110, cx = W / 2;
    var parts = '<rect class="sleeve" x="10" y="51" width="' + (W - 20) + '" height="8" rx="3"/><rect class="grip" x="' + (cx - 50) + '" y="50" width="100" height="10" rx="3"/>' +
      '<rect class="collar" x="' + (cx - 58) + '" y="44" width="8" height="22" rx="2"/><rect class="collar" x="' + (cx + 50) + '" y="44" width="8" height="22" rx="2"/>';
    var offset = 0;
    side.forEach(function (w) {
      var cls = plateClass(w, u);
      var kg = u === 'lb' ? w * C.KG_PER_LB : w;
      var h = Math.max(30, Math.min(100, 30 + kg * 2.8)), thick = kg >= 9 ? 12 : kg >= 4.5 ? 9 : 7;
      var y = 55 - h / 2;
      parts += '<rect class="plate p' + cls + '" x="' + (cx + 59 + offset) + '" y="' + y + '" width="' + thick + '" height="' + h + '" rx="2.5"/>' +
        '<rect class="plate p' + cls + '" x="' + (cx - 59 - offset - thick) + '" y="' + y + '" width="' + thick + '" height="' + h + '" rx="2.5"/>';
      offset += thick + 1.5;
    });
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">' + parts + '</svg>';
  }

  function ormOutput() {
    var w = C.num(String(prefs.tool.w)), r = C.num(String(prefs.tool.r));
    if (!(w > 0) || !(r >= 1)) return '<p class="muted">' + esc(t('enterLift')) + '</p>';
    if (r > 15) return '<p class="warn">' + esc(t('tooManyReps')) + '</p>';
    var max = C.e1rm(w, Math.floor(r));
    var step = prefs.unit === 'kg' ? 2.5 : 5;
    return '<p class="orm-big"><span class="muted">' + esc(t('estMax')) + '</span><strong class="num">' + esc(fmtNum(max, 1)) + '</strong> ' + esc(unitLabel()) + '</p>' +
      '<table class="tbl pct"><thead><tr><th>%</th><th>' + esc(unitLabel()) + '</th><th>' + esc(t('aboutReps')) + '</th></tr></thead><tbody>' +
      C.percentTable(max, step).map(function (row) {
        return '<tr><td class="num">' + fmtNum(row.pct, 0) + '%</td><td class="num"><strong>' + esc(fmtNum(row.weight)) + '</strong></td><td class="num">' + fmtNum(row.reps, 0) + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  /* ---------- Sheets (dialogs) ---------- */

  var dlg = $('#dlg'), dlgBody = $('#dlgBody');
  var sheets = [];
  var opener = null;

  function openSheet(s) {
    if (!sheets.length) opener = document.activeElement;
    sheets.push(s);
    drawSheet(true);
    if (!dlg.open) dlg.showModal();
  }
  function drawSheet(fresh) {
    var s = sheets[sheets.length - 1];
    dlgBody.innerHTML = s.html();
    var title = dlgBody.querySelector('#sheetTitle');
    if (title) dlg.setAttribute('aria-labelledby', 'sheetTitle'); else dlg.removeAttribute('aria-labelledby');
    if (s.after) s.after(dlgBody);
    if (fresh) {
      var f = dlgBody.querySelector('[autofocus]') || dlgBody.querySelector('input, select, textarea, button:not(.sheet-x)');
      if (f) setTimeout(function () { f.focus(); }, 30);
    }
  }
  function closeSheet() {
    var s = sheets.pop();
    if (s && s.onClose) s.onClose();
    if (sheets.length) drawSheet(true);
    else {
      dlg.close();
      if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
    }
  }
  function closeAll() { while (sheets.length) closeSheet(); }

  function sheetHead(title, sub) {
    return '<header class="sheet-head"><div><h2 id="sheetTitle">' + esc(title) + '</h2>' + (sub ? '<p class="muted small">' + esc(sub) + '</p>' : '') + '</div>' +
      '<button class="icon-btn" data-act="close" aria-label="' + esc(t('close')) + '">' + icon('x') + '</button></header>';
  }

  function confirmSheet(title, body, yes, onYes, danger) {
    return {
      html: function () {
        return sheetHead(title) + '<p>' + esc(body) + '</p><div class="btn-row sheet-actions"><button class="btn" data-act="close" autofocus>' + esc(t('cancel')) + '</button>' +
          '<button class="btn ' + (danger ? 'danger-fill' : 'primary') + '" data-act="confirm">' + esc(yes) + '</button></div>';
      },
      onClick: function (act) { if (act === 'confirm') { closeSheet(); onYes(); } }
    };
  }

  dlg.addEventListener('cancel', function (e) { e.preventDefault(); closeSheet(); });
  dlg.addEventListener('click', function (e) {
    if (e.target === dlg) { closeSheet(); return; }
    var b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    if (b.dataset.act === 'close') { closeSheet(); return; }
    var s = sheets[sheets.length - 1];
    if (s && s.onClick) s.onClick(b.dataset.act, b, e);
  });
  dlg.addEventListener('input', function (e) {
    var s = sheets[sheets.length - 1];
    if (s && s.onInput) s.onInput(e.target, e);
  });
  dlg.addEventListener('change', function (e) {
    var s = sheets[sheets.length - 1];
    if (s && s.onChange) s.onChange(e.target, e);
  });
  dlg.addEventListener('keydown', function (e) {
    var s = sheets[sheets.length - 1];
    if (s && s.onKey) s.onKey(e);
  });

  /* Exercise picker. onPick(exId) is called with the chosen exercise. */
  function pickerSheet(onPick) {
    var state = { q: '', muscle: 'all', creating: false, named: false };
    function listHTML() {
      var q = state.q.trim().toLowerCase();
      var items = allExercises().filter(function (ex) {
        if (state.muscle !== 'all' && ex.muscle !== state.muscle) return false;
        if (!q) return true;
        var names = ex.names ? [ex.names.en, ex.names.fr, ex.names.ar] : [ex.name];
        return names.some(function (n) { return n.toLowerCase().indexOf(q) >= 0; });
      }).sort(function (a, b) { return C.exerciseName(a, prefs.lang).localeCompare(C.exerciseName(b, prefs.lang), locale()); });
      if (!items.length) return '<p class="muted center pad">' + esc(t('noExerciseMatch')) + '</p>';
      return '<ul class="ex-list">' + items.map(function (ex) {
        return '<li><button data-act="pick" data-id="' + esc(ex.id) + '"><span>' + esc(C.exerciseName(ex, prefs.lang)) + '</span>' +
          '<span class="tag m-' + ex.muscle + '">' + esc(t('m_' + ex.muscle)) + '</span><span class="muted small">' + esc(t('q_' + ex.equip)) + (ex.builtIn ? '' : ' · ' + esc(t('yours'))) + '</span></button></li>';
      }).join('') + '</ul>';
    }
    return {
      html: function () {
        return sheetHead(t('chooseExercise')) +
          '<label class="search"><span class="sr-only">' + esc(t('searchExercises')) + '</span>' + icon('search') + '<input id="exQ" type="search" autocomplete="off" value="' + esc(state.q) + '" placeholder="' + esc(t('searchExercises')) + '"></label>' +
          '<div class="chips scroll" role="group" aria-label="' + esc(t('muscle')) + '">' + ['all'].concat(C.MUSCLES).map(function (m) {
            return '<button class="chip" data-act="muscle" data-m="' + m + '" aria-pressed="' + (state.muscle === m) + '">' + esc(m === 'all' ? t('all') : t('m_' + m)) + '</button>';
          }).join('') + '</div>' +
          '<div id="exResults">' + listHTML() + '</div>' +
          '<details class="new-ex"' + (state.creating ? ' open' : '') + '><summary>' + icon('plus') + esc(t('customExercise')) + '</summary>' +
          '<div class="field-row wrap"><label class="field grow"><span>' + esc(t('name')) + '</span><input id="newExName" maxlength="60" value="' + esc(state.q) + '"></label>' +
          '<label class="field"><span>' + esc(t('muscle')) + '</span><select id="newExMuscle">' + C.MUSCLES.map(function (m) { return '<option value="' + m + '"' + (m === (state.muscle === 'all' ? 'chest' : state.muscle) ? ' selected' : '') + '>' + esc(t('m_' + m)) + '</option>'; }).join('') + '</select></label>' +
          '<label class="field"><span>' + esc(t('equipment')) + '</span><select id="newExEquip">' + C.EQUIPMENT.map(function (q) { return '<option value="' + q + '">' + esc(t('q_' + q)) + '</option>'; }).join('') + '</select></label></div>' +
          '<button class="btn primary" data-act="create">' + esc(t('createAndAdd')) + '</button></details>';
      },
      onInput: function (el) {
        if (el.id === 'exQ') {
          state.q = el.value;
          $('#exResults', dlgBody).innerHTML = listHTML();
          if (!state.named) $('#newExName', dlgBody).value = el.value.trim();
        } else if (el.id === 'newExName') state.named = true;
      },
      onKey: function (e) {
        if (e.key === 'Enter' && e.target.id === 'exQ') {
          var first = dlgBody.querySelector('.ex-list button');
          if (first) { e.preventDefault(); first.click(); }
        } else if (e.key === 'Enter' && e.target.id === 'newExName') { e.preventDefault(); this.onClick('create'); }
      },
      onClick: function (act, b) {
        if (act === 'muscle') { state.muscle = b.dataset.m; state.q = $('#exQ', dlgBody).value; drawSheet(); }
        else if (act === 'pick') { closeSheet(); onPick(b.dataset.id); }
        else if (act === 'create') {
          var name = $('#newExName', dlgBody).value.trim();
          if (!name) { state.creating = true; $('#newExName', dlgBody).focus(); toast(t('nameNeeded')); return; }
          var dup = allExercises().find(function (x) { return C.exerciseName(x, prefs.lang).toLowerCase() === name.toLowerCase(); });
          if (dup) { closeSheet(); onPick(dup.id); return; }
          var ex = { id: 'x' + C.uid(), name: name, muscle: $('#newExMuscle', dlgBody).value, equip: $('#newExEquip', dlgBody).value };
          data.exercises.push(ex); save();
          closeSheet(); onPick(ex.id);
        }
      }
    };
  }

  /* Routine editor. `seed` fills a new routine (from a workout). */
  function routineSheet(routine, seed) {
    var draft = JSON.parse(JSON.stringify(routine || seed || { name: '', items: [] }));
    function itemsHTML() {
      if (!draft.items.length) return '<p class="muted center pad">' + esc(t('routineEmpty')) + '</p>';
      return '<ol class="r-items">' + draft.items.map(function (it, i) {
        return '<li><div class="r-name"><span class="num muted">' + fmtNum(i + 1, 0) + '</span><strong>' + esc(exName(it.exId)) + '</strong></div>' +
          '<div class="r-ctrl">' + stepper('sets', i, it.sets, t('setsLabel')) + '<span class="times">×</span>' + stepper('reps', i, it.reps, t('repsCol')) +
          '<button class="icon-btn sm" data-act="r-up" data-i="' + i + '"' + (i ? '' : ' disabled') + ' aria-label="' + esc(t('moveUp')) + '">' + icon('up') + '</button>' +
          '<button class="icon-btn sm" data-act="r-del" data-i="' + i + '" aria-label="' + esc(t('removeExercise')) + '">' + icon('trash') + '</button></div></li>';
      }).join('') + '</ol>';
    }
    function stepper(field, i, v, label) {
      return '<span class="stepper"><button data-act="r-step" data-f="' + field + '" data-i="' + i + '" data-d="-1" aria-label="' + esc(t('fewerOf', { what: label })) + '">' + icon('minus') + '</button>' +
        '<input class="num" inputmode="numeric" data-rf="' + field + '" data-i="' + i + '" value="' + v + '" aria-label="' + esc(label) + '">' +
        '<button data-act="r-step" data-f="' + field + '" data-i="' + i + '" data-d="1" aria-label="' + esc(t('moreOf', { what: label })) + '">' + icon('plus') + '</button></span>';
    }
    function clamp(field, v) { return Math.max(1, Math.min(field === 'sets' ? 20 : 100, Math.floor(v) || 1)); }
    return {
      html: function () {
        return sheetHead(routine ? t('editRoutine') : t('newRoutine')) +
          '<label class="field"><span>' + esc(t('name')) + '</span><input id="rName" maxlength="60" value="' + esc(draft.name) + '" placeholder="' + esc(t('routineNamePh')) + '"></label>' +
          '<div id="rItems">' + itemsHTML() + '</div>' +
          '<button class="btn add-ex" data-act="r-add">' + icon('plus') + esc(t('addExercise')) + '</button>' +
          '<div class="btn-row sheet-actions">' +
          (routine ? '<button class="btn ghost danger" data-act="r-delete">' + icon('trash') + esc(t('delete')) + '</button><button class="btn" data-act="r-dup">' + esc(t('duplicate')) + '</button>' : '<button class="btn" data-act="close">' + esc(t('cancel')) + '</button>') +
          '<button class="btn primary" data-act="r-save">' + esc(t('save')) + '</button></div>';
      },
      onInput: function (el) {
        if (el.id === 'rName') draft.name = el.value;
        if (el.dataset.rf) { var v = C.num(el.value); if (v >= 1) draft.items[+el.dataset.i][el.dataset.rf] = clamp(el.dataset.rf, v); }
      },
      onChange: function (el) { if (el.dataset.rf) el.value = draft.items[+el.dataset.i][el.dataset.rf]; },
      onClick: function (act, b) {
        var i = +b.dataset.i;
        if (act === 'r-step') {
          var it = draft.items[i];
          it[b.dataset.f] = clamp(b.dataset.f, it[b.dataset.f] + (+b.dataset.d));
          $('#rItems', dlgBody).innerHTML = itemsHTML();
          var again = dlgBody.querySelector('[data-act="r-step"][data-f="' + b.dataset.f + '"][data-i="' + i + '"][data-d="' + b.dataset.d + '"]');
          if (again) again.focus();
        } else if (act === 'r-up' && i > 0) {
          draft.items.splice(i - 1, 0, draft.items.splice(i, 1)[0]); $('#rItems', dlgBody).innerHTML = itemsHTML();
        } else if (act === 'r-del') {
          draft.items.splice(i, 1); $('#rItems', dlgBody).innerHTML = itemsHTML();
        } else if (act === 'r-add') {
          openSheet(pickerSheet(function (exId) {
            draft.items.push({ exId: exId, sets: 3, reps: 10 });
            $('#rItems', dlgBody).innerHTML = itemsHTML();
          }));
        } else if (act === 'r-save') {
          draft.name = draft.name.trim() || t('routineNamePh');
          if (routine) { routine.name = draft.name; routine.items = draft.items; }
          else data.routines.push({ id: C.uid(), name: draft.name, items: draft.items });
          save(); closeAll(); show('train'); toast(t('routineSaved'));
        } else if (act === 'r-dup') {
          data.routines.push({ id: C.uid(), name: t('copyOf', { name: draft.name.trim() || routine.name }), items: JSON.parse(JSON.stringify(draft.items)) });
          save(); closeAll(); render(); toast(t('routineCopied'));
        } else if (act === 'r-delete') {
          var idx = data.routines.indexOf(routine);
          data.routines.splice(idx, 1); save(); closeAll(); render();
          toast(t('routineDeleted', { name: routine.name }), function () { data.routines.splice(idx, 0, routine); save(); render(); });
        }
      }
    };
  }

  function settingsSheet() {
    return {
      html: function () {
        var stats = t('dataSummary', { w: data.workouts.length, r: data.routines.length });
        return sheetHead(t('settings')) +
          '<div class="settings">' +
          '<fieldset class="field"><legend>' + esc(t('units')) + '</legend><div class="seg">' + ['kg', 'lb'].map(function (u) {
            return '<button data-act="unit" data-u="' + u + '" aria-pressed="' + (prefs.unit === u) + '">' + esc(t('unit_' + u)) + '</button>';
          }).join('') + '</div></fieldset>' +
          '<label class="field"><span>' + esc(t('restTimer')) + '</span><select id="sRest">' + REST_CHOICES.map(function (s) {
            return '<option value="' + s + '"' + (s === prefs.rest ? ' selected' : '') + '>' + esc(s ? C.formatDuration(s * 1000) : t('off')) + '</option>';
          }).join('') + '</select></label>' +
          toggle('sound', t('soundOn')) + toggle('vibrate', t('vibrateOn')) + toggle('wake', t('wakeOn')) +
          '<label class="field"><span>' + esc(t('theme')) + '</span><select id="sTheme">' + ['system', 'light', 'dark'].map(function (m) {
            return '<option value="' + m + '"' + (prefs.theme === m ? ' selected' : '') + '>' + esc(t('theme_' + m)) + '</option>';
          }).join('') + '</select></label>' +
          '<label class="field"><span>' + esc(t('language')) + '</span><select id="sLang">' + Object.keys(I.LANGS).map(function (k) {
            return '<option value="' + k + '"' + (k === prefs.lang ? ' selected' : '') + '>' + I.LANGS[k].name + '</option>';
          }).join('') + '</select></label>' +
          '<div class="field"><span>' + esc(t('yourData')) + '</span><p class="muted small">' + esc(stats) + ' ' + esc(t('privacy')) + '</p>' +
          '<div class="btn-row wrap"><button class="btn" data-act="export">' + esc(t('exportBackup')) + '</button>' +
          '<label class="btn file-btn">' + esc(t('importBackup')) + '<input type="file" id="sImport" accept="application/json,.json"></label>' +
          '<button class="btn ghost danger" data-act="erase">' + esc(t('eraseAll')) + '</button></div></div>' +
          '</div>';
      },
      onChange: function (el) {
        if (el.id === 'sRest') { prefs.rest = +el.value; savePrefs(); }
        else if (el.dataset.pref) { prefs[el.dataset.pref] = el.checked; savePrefs(); if (el.dataset.pref === 'wake') keepAwake(el.checked); }
        else if (el.id === 'sTheme') { prefs.theme = el.value; savePrefs(); applyTheme(); }
        else if (el.id === 'sLang') { setLang(el.value); drawSheet(); }
        else if (el.id === 'sImport' && el.files[0]) importFile(el.files[0]);
      },
      onClick: function (act, b) {
        if (act === 'unit') { prefs.unit = b.dataset.u; savePrefs(); drawSheet(); render(); }
        else if (act === 'export') exportBackup();
        else if (act === 'erase') {
          openSheet(confirmSheet(t('eraseTitle'), t('eraseBody'), t('eraseAll'), function () {
            data = C.emptyData(); save(); stopRest(); keepAwake(false); closeAll(); show('train'); toast(t('erased'));
          }, true));
        }
      }
    };
    function toggle(key, label) {
      return '<label class="switch"><input type="checkbox" data-pref="' + key + '"' + (prefs[key] ? ' checked' : '') + '><span class="track" aria-hidden="true"></span><span>' + esc(label) + '</span></label>';
    }
  }

  function exportBackup() {
    var blob = new Blob([JSON.stringify(C.backup(data), null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'liftly-backup-' + C.dayKey(Date.now()) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    toast(t('exported'));
  }

  function importFile(file) {
    var reader = new FileReader();
    reader.onload = function () {
      var incoming;
      try { incoming = C.sanitize(JSON.parse(reader.result)); } catch (e) { toast(t('importFailed')); return; }
      // Merge: keep what is here, add what is new (matched by id).
      var before = data.workouts.length + data.routines.length;
      ['exercises', 'routines', 'workouts'].forEach(function (k) {
        var have = {};
        data[k].forEach(function (x) { have[x.id] = true; });
        incoming[k].forEach(function (x) { if (!have[x.id]) data[k].push(x); });
      });
      save(); closeAll(); render();
      toast(t('imported', { n: data.workouts.length + data.routines.length - before }));
    };
    reader.readAsText(file);
  }

  function setLang(l) {
    if (!I.LANGS[l]) return;
    prefs.lang = l; nfCache = {}; savePrefs();
    applyLang(); render();
  }

  /* ---------- Toasts ---------- */

  function toast(msg, undo) {
    var wrap = $('#toasts');
    var el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = '<span>' + esc(msg) + '</span>' + (undo ? '<button class="toast-btn">' + esc(t('undo')) + '</button>' : '');
    wrap.appendChild(el);
    var timer = setTimeout(remove, undo ? 6000 : 3200);
    function remove() { clearTimeout(timer); el.classList.add('out'); setTimeout(function () { el.remove(); }, 250); }
    if (undo) el.querySelector('button').addEventListener('click', function () { undo(); remove(); });
    while (wrap.children.length > 3) wrap.firstChild.remove();
  }
  function announce(msg) { var a = $('#announce'); a.textContent = ''; setTimeout(function () { a.textContent = msg; }, 50); }

  /* ---------- Events on the page ---------- */

  document.addEventListener('click', function (e) {
    if (dlg.contains(e.target)) return;
    var tab = e.target.closest('.tab');
    if (tab) { show(tab.dataset.view, true); return; }
    var b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    var act = b.dataset.act;
    var entry = findEntry(b);
    var i = +b.dataset.i;

    if (act === 'start-empty') startWorkout({});
    else if (act === 'routine-start') {
      var r = data.routines.find(function (x) { return x.id === b.closest('[data-routine]').dataset.routine; });
      if (r) startWorkout({ name: r.name, routineId: r.id, items: r.items });
    } else if (act === 'routine-edit') {
      var re = data.routines.find(function (x) { return x.id === b.closest('[data-routine]').dataset.routine; });
      if (re) openSheet(routineSheet(re));
    } else if (act === 'routine-new') openSheet(routineSheet(null));
    else if (act === 'add-samples') {
      C.SAMPLE_ROUTINES.forEach(function (s) {
        data.routines.push({ id: C.uid(), name: t(s.key), items: s.items.map(function (x) { return { exId: x[0], sets: x[1], reps: x[2] }; }) });
      });
      save(); render(); toast(t('samplesAdded'));
    } else if (act === 'finish') finishWorkout();
    else if (act === 'discard') {
      openSheet(confirmSheet(t('discardTitle'), t('discardBody'), t('discard'), function () { discardWorkout(); }, true));
    } else if (act === 'add-exercise') {
      openSheet(pickerSheet(function (exId) {
        var en = C.newEntry(exId, data.workouts);
        data.active.entries.push(en); save(); render();
        var el = document.querySelector('[data-entry="' + CSS.escape(en.id) + '"]');
        if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
      }));
    } else if (act === 'toggle-set' && entry) toggleSet(entry, i);
    else if (act === 'use-prev' && entry) {
      var p = C.previousSets(data.workouts, entry.exId, data.active.start)[i];
      if (p) { entry.sets[i].w = p.w; entry.sets[i].r = p.r; save(); render(); }
    } else if (act === 'set-add' && entry) {
      var last = entry.sets[entry.sets.length - 1] || { w: '', r: entry.target || '' };
      entry.sets.push({ w: last.w, r: last.r, done: false }); save(); render();
    } else if (act === 'set-remove' && entry && entry.sets.length > 1) {
      entry.sets.pop(); save(); render();
    } else if ((act === 'entry-up' || act === 'entry-down') && entry) {
      var list = data.active.entries, at = list.indexOf(entry), to = at + (act === 'entry-up' ? -1 : 1);
      if (to >= 0 && to < list.length) { list.splice(to, 0, list.splice(at, 1)[0]); save(); render(); }
    } else if (act === 'entry-remove' && entry) {
      var pos = data.active.entries.indexOf(entry);
      data.active.entries.splice(pos, 1); save(); render();
      toast(t('exerciseRemoved', { name: exName(entry.exId) }), function () {
        if (data.active) { data.active.entries.splice(pos, 0, entry); save(); render(); }
      });
    } else if (act === 'rest-add' && rest) {
      rest.end += (+b.dataset.sec) * 1000;
      rest.total = Math.max(rest.total, rest.end - Date.now());
      rest.rung = rest.end <= Date.now();
      if (rest.end - Date.now() <= 0) stopRest(); else tick();
    } else if (act === 'rest-skip') stopRest();
    else if (act === 'open-workout') {
      var w = data.workouts.find(function (x) { return x.id === b.dataset.id; });
      if (w) openSheet(workoutSheet(w));
    } else if (act === 'metric') { prefs.progMetric = b.dataset.m; savePrefs(); render(); }
    else if (act === 'goto') show(b.dataset.view, true);
  });

  document.addEventListener('input', function (e) {
    var el = e.target;
    if (dlg.contains(el) || !el.dataset) return;
    var f = el.dataset.field;
    if (!f) return;
    if (data.active && (f === 'w' || f === 'r')) {
      var entry = findEntry(el);
      if (!entry) return;
      var s = entry.sets[+el.dataset.i];
      var v = C.num(el.value);
      if (f === 'w') s.w = isNaN(v) || v < 0 ? '' : C.fromUnit(v, prefs.unit);
      else s.r = isNaN(v) || v < 0 ? '' : Math.floor(v);
      el.classList.toggle('bad', el.value.trim() !== '' && (isNaN(v) || v < 0));
      save();
      updateActiveMeta();
    } else if (f === 'wname' && data.active) { data.active.name = el.value; save(); }
    else if (f === 'wnote' && data.active) { data.active.note = el.value; save(); }
    else if (f === 'tool-target') { prefs.tool.target = el.value; savePrefs(); $('#plateOut').innerHTML = plateOutput(); }
    else if (f === 'tool-w' || f === 'tool-r') { prefs.tool[f.slice(5)] = el.value; savePrefs(); $('#ormOut').innerHTML = ormOutput(); }
    else if (f === 'plate-have') {
      var n = C.num(el.value);
      prefs.plates[prefs.unit] = prefs.plates[prefs.unit] || {};
      if (el.value.trim() === '' || isNaN(n)) delete prefs.plates[prefs.unit][el.dataset.w];
      else prefs.plates[prefs.unit][el.dataset.w] = Math.max(0, Math.floor(n));
      savePrefs(); $('#plateOut').innerHTML = plateOutput();
    }
  });

  document.addEventListener('change', function (e) {
    var el = e.target;
    if (dlg.contains(el)) return;
    if (el.id === 'lang') setLang(el.value);
    else if (el.dataset.field === 'progEx') { prefs.progEx = el.value; savePrefs(); render(); }
    else if (el.dataset.field === 'tool-bar') { prefs.bar[prefs.unit] = +el.value; savePrefs(); $('#plateOut').innerHTML = plateOutput(); }
    else if ((el.dataset.field === 'w' || el.dataset.field === 'r') && data.active) render();
  });

  // Enter moves from weight to reps, and from reps ticks the set.
  document.addEventListener('keydown', function (e) {
    var el = e.target;
    var typing = /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable;
    if (!typing && !dlg.open && !e.ctrlKey && !e.metaKey && !e.altKey && /^[1-4]$/.test(e.key)) {
      show(['train', 'history', 'progress', 'tools'][+e.key - 1], true);
      return;
    }
    if (e.key !== 'Enter' || dlg.open) return;
    if (!el.dataset || !el.dataset.field) return;
    var entry = findEntry(el);
    if (el.dataset.field === 'w' && entry) {
      e.preventDefault();
      var r = document.querySelector('[data-focus="' + CSS.escape(entry.id + ':' + el.dataset.i + ':r') + '"]');
      if (r) { r.focus(); r.select(); }
    } else if (el.dataset.field === 'r' && entry) {
      e.preventDefault();
      if (!entry.sets[+el.dataset.i].done) toggleSet(entry, +el.dataset.i);
      var next = document.querySelector('[data-focus="' + CSS.escape(entry.id + ':' + (+el.dataset.i + 1) + ':w') + '"]');
      if (next) { next.focus(); next.select(); }
    } else if (el.dataset.field === 'wname') { e.preventDefault(); el.blur(); }
  });

  function updateActiveMeta() {
    var meta = document.querySelector('.active-meta');
    if (!meta || !data.active) return;
    var s = C.summarize(data.active);
    var total = data.active.entries.reduce(function (n, e) { return n + e.sets.length; }, 0);
    meta.children[1].textContent = t('setsDone', { d: s.sets, n: total });
    meta.children[2].textContent = fmtVolume(s.volume);
  }

  $('#themeBtn').addEventListener('click', function () {
    prefs.theme = effectiveTheme() === 'dark' ? 'light' : 'dark';
    savePrefs(); applyTheme();
  });
  $('#settingsBtn').addEventListener('click', function () { openSheet(settingsSheet()); });
  if (window.matchMedia) {
    var mq = matchMedia('(prefers-color-scheme: dark)');
    if (mq.addEventListener) mq.addEventListener('change', applyTheme);
  }

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') { keepAwake(true); tick(); }
  });

  // Another tab changed the data: pick it up.
  window.addEventListener('storage', function (e) {
    if (e.key !== DATA_KEY) return;
    try { data = C.sanitize(JSON.parse(e.newValue || '{}')); } catch (err) { return; }
    recordsCache = null;
    if (!dlg.open) render();
  });

  /* ---------- Start ---------- */

  applyLang();
  applyTheme();
  show(data.active ? 'train' : prefs.view);
  if (data.active) keepAwake(true);

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }

  // Small hook for automated checks; does nothing for users.
  window.__liftly = { get data() { return data; }, get prefs() { return prefs; }, render: render };
})();
