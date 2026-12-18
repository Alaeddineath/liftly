'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../core.js');

const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} is not ${b}`);
const H = 3600000;

function workout(start, entries, extra) {
  return Object.assign({ id: 'w' + start, start, end: start + H, entries }, extra || {});
}
const set = (w, r, done = true) => ({ w, r, done });

test('reads numbers typed in any of the three languages', () => {
  assert.equal(C.num('82.5'), 82.5);
  assert.equal(C.num('82,5'), 82.5);
  assert.equal(C.num('٨٢٫٥'), 82.5);
  assert.equal(C.num(' 100 '), 100);
  assert.ok(Number.isNaN(C.num('abc')));
  assert.ok(Number.isNaN(C.num('')));
  assert.ok(Number.isNaN(C.num('1e5')));
});

test('converts between kilograms and pounds without drift', () => {
  close(C.fromUnit(45, 'lb'), 20.41165665);
  assert.equal(C.shown(C.fromUnit(135, 'lb'), 'lb'), 135);
  assert.equal(C.shown(C.fromUnit(102.5, 'kg'), 'kg'), 102.5);
  assert.equal(C.shown(100, 'lb'), 220.46);
});

test('estimates a one-rep max', () => {
  assert.equal(C.e1rm(100, 1), 100);
  close(C.e1rm(100, 5), 116.6666667);
  close(C.e1rm(100, 5, 'brzycki'), 112.5);
  assert.equal(C.e1rm(0, 10), 0);
  assert.equal(C.e1rm(100, 0), 0);
  assert.equal(C.e1rm('', 5), 0);
  close(C.weightForReps(C.e1rm(80, 8), 8), 80);
});

test('builds a percentage table rounded to the step', () => {
  const t = C.percentTable(140, 2.5);
  assert.equal(t[0].pct, 100);
  assert.equal(t[0].weight, 140);
  assert.equal(t[0].reps, 1);
  assert.equal(t.find((r) => r.pct === 80).weight, 112.5);
  assert.equal(C.repsAtPercent(75), 10);
  t.forEach((r) => assert.equal(r.weight % 2.5, 0));
});

test('loads the bar with the fewest plates', () => {
  const plates = C.DEFAULT_PLATES.kg.map((w) => ({ w, pairs: Infinity }));
  const r = C.plateMath(100, 20, plates);
  assert.deepEqual(r.perSide, [25, 15]);
  assert.equal(r.total, 100);
  assert.equal(r.short, 0);
  assert.deepEqual(C.plateMath(102.5, 20, plates).perSide, [25, 15, 1.25]);
  assert.deepEqual(C.plateMath(20, 20, plates).perSide, []);
});

test('respects how many plates you own and gets as close as it can', () => {
  const plates = [{ w: 20, pairs: 1 }, { w: 10, pairs: 2 }, { w: 2.5, pairs: 1 }];
  const r = C.plateMath(140, 20, plates);
  assert.deepEqual(r.perSide, [20, 10, 10, 2.5]);
  assert.equal(r.total, 105);
  assert.equal(r.short, 35);
  const odd = C.plateMath(101, 20, C.DEFAULT_PLATES.kg.map((w) => ({ w, pairs: 9 })));
  assert.equal(odd.total, 100);
  assert.equal(odd.short, 1);
  assert.equal(C.plateMath(15, 20, plates).belowBar, true);
});

test('works in pounds too', () => {
  const plates = C.DEFAULT_PLATES.lb.map((w) => ({ w, pairs: Infinity }));
  assert.deepEqual(C.plateMath(225, 45, plates).perSide, [45, 45]);
  assert.deepEqual(C.plateMath(185, 45, plates).perSide, [45, 25]);
});

test('sums a workout from the sets marked done', () => {
  const w = workout(0, [
    { exId: 'bench', sets: [set(100, 5), set(100, 5), set(100, 4, false)] },
    { exId: 'pullup', sets: [set('', 10), set(0, 8)] },
    { exId: 'curl', sets: [set(30, 10, false)] }
  ]);
  const s = C.summarize(w);
  assert.equal(s.sets, 4);
  assert.equal(s.reps, 28);
  assert.equal(s.volume, 1000);
  assert.equal(s.exercises, 2);
  assert.equal(s.duration, H);
});

test('finds last time\'s sets for an exercise', () => {
  const list = [
    workout(1000, [{ exId: 'squat', sets: [set(100, 5), set(100, 5)] }]),
    workout(5000, [{ exId: 'squat', sets: [set(105, 5), set(105, 3), set(110, 1, false)] }]),
    workout(3000, [{ exId: 'bench', sets: [set(80, 8)] }])
  ];
  assert.deepEqual(C.previousSets(list, 'squat'), [{ w: 105, r: 5 }, { w: 105, r: 3 }]);
  assert.deepEqual(C.previousSets(list, 'squat', 4000), [{ w: 100, r: 5 }, { w: 100, r: 5 }]);
  assert.deepEqual(C.previousSets(list, 'deadlift'), []);
});

test('starts a workout with last time\'s weights filled in', () => {
  const list = [workout(1000, [{ exId: 'squat', sets: [set(100, 5), set(102.5, 5)] }])];
  const w = C.startWorkout({ name: 'Legs', items: [{ exId: 'squat', sets: 3, reps: 5 }, { exId: 'lunge', sets: 2, reps: 12 }] }, list, 9000);
  assert.equal(w.start, 9000);
  assert.equal(w.end, null);
  assert.deepEqual(w.entries[0].sets.map((s) => s.w), [100, 102.5, 102.5]);
  assert.ok(w.entries[0].sets.every((s) => s.r === 5 && !s.done));
  assert.deepEqual(w.entries[1].sets, [{ w: '', r: 12, done: false }, { w: '', r: 12, done: false }]);
});

test('spots new records, but not on the first try', () => {
  const a = workout(1000, [{ exId: 'bench', sets: [set(100, 5)] }, { exId: 'pullup', sets: [set(0, 8)] }]);
  const b = workout(2000, [{ exId: 'bench', sets: [set(95, 10)] }, { exId: 'pullup', sets: [set(0, 10)] }, { exId: 'ohp', sets: [set(50, 5)] }]);
  const recs = C.findRecords(b, [a, b]);
  assert.deepEqual(recs.map((r) => r.exId + ':' + r.kind), ['bench:e1rm', 'pullup:reps']);
  assert.deepEqual(C.findRecords(a, [a, b]), []);
  const c = workout(3000, [{ exId: 'bench', sets: [set(105, 1)] }]);
  assert.deepEqual(C.findRecords(c, [a, b, c]).map((r) => r.kind), ['weight']);
});

test('tracks progress per exercise in date order', () => {
  const list = [
    workout(3000, [{ exId: 'bench', sets: [set(90, 5)] }]),
    workout(1000, [{ exId: 'bench', sets: [set(80, 5), set(85, 3)] }]),
    workout(2000, [{ exId: 'squat', sets: [set(100, 5)] }])
  ];
  const h = C.history(list, 'bench');
  assert.equal(h.length, 2);
  assert.equal(h[0].date, 1000);
  assert.equal(h[0].heaviest, 85);
  close(h[0].e1rm, 93.5);
  assert.equal(h[0].volume, 655);
  assert.equal(h[1].e1rm, 105);
});

test('counts weeks in a row with training', () => {
  const at = (y, m, d) => new Date(y, m - 1, d, 18).getTime();
  const starts = [at(2026, 12, 1), at(2026, 12, 9), at(2026, 12, 15), at(2026, 11, 20)];
  assert.equal(C.weekStreak(starts, at(2026, 12, 17)), 3);
  assert.equal(C.weekStreak(starts, at(2026, 12, 22)), 3, 'a new week with no workout yet keeps the streak');
  assert.equal(C.weekStreak(starts, at(2026, 12, 29)), 0);
  assert.equal(C.weekStreak([], at(2026, 12, 29)), 0);
});

test('lays out a calendar heat map from Monday', () => {
  const at = (y, m, d) => new Date(y, m - 1, d, 12).getTime();
  const cols = C.heatmap([at(2026, 12, 14), at(2026, 12, 14), at(2026, 12, 2)], 3, at(2026, 12, 16));
  assert.equal(cols.length, 3);
  assert.equal(cols[0][0].key, '2026-11-30');
  assert.equal(new Date(cols[0][0].ts).getDay(), 1);
  assert.equal(cols[2][0].count, 2);
  assert.equal(cols[0][2].count, 1);
  assert.equal(cols[2][3].future, true);
  assert.equal(cols[2][2].future, false);
});

test('formats durations', () => {
  assert.equal(C.formatDuration(0), '0:00');
  assert.equal(C.formatDuration(65000), '1:05');
  assert.equal(C.formatDuration(3723000), '1:02:03');
  assert.equal(C.formatDuration(-5), '0:00');
});

test('reads a backup and drops what does not belong', () => {
  const raw = {
    app: 'liftly',
    exercises: [{ id: 'x1', name: ' Landmine press ', muscle: 'shoulders', equip: 'barbell', extra: 1 }, { id: 'x2', name: '' }],
    routines: [{ id: 'r1', name: 'A', items: [{ exId: 'bench', sets: 99, reps: '8' }, { nope: true }] }],
    workouts: [
      { id: 'w1', start: 1000, end: 2000, entries: [{ exId: 'bench', sets: [{ w: '80', r: '5.7', done: 1 }, { w: -3, r: 'x' }] }] },
      { id: 'w2', start: 3000 },
      { start: 'bad' }
    ],
    active: { id: 'a', start: 5000, end: 6000, entries: [] }
  };
  const d = C.sanitize(raw);
  assert.deepEqual(d.exercises, [{ id: 'x1', name: 'Landmine press', muscle: 'shoulders', equip: 'barbell' }]);
  assert.deepEqual(d.routines[0].items, [{ exId: 'bench', sets: 20, reps: 8 }]);
  assert.equal(d.workouts.length, 1);
  assert.deepEqual(d.workouts[0].entries[0].sets, [{ w: 80, r: 5, done: true }, { w: '', r: '', done: false }]);
  assert.equal(d.active.end, null);
  assert.throws(() => C.sanitize([]), /not-liftly/);
  assert.throws(() => C.sanitize({ app: 'plately' }), /not-liftly/);
});

test('backup round-trips', () => {
  const data = C.sanitize({ workouts: [workout(1000, [{ id: 'e', exId: 'bench', sets: [set(80, 5)] }])] });
  const back = C.sanitize(JSON.parse(JSON.stringify(C.backup(data, 0))));
  assert.deepEqual(back.workouts, data.workouts);
});

test('every built-in exercise has a name in each language and a known group', () => {
  const ids = new Set();
  C.LIBRARY.forEach((ex) => {
    assert.ok(!ids.has(ex.id), 'duplicate ' + ex.id);
    ids.add(ex.id);
    ['en', 'fr', 'ar'].forEach((l) => assert.ok(ex.names[l], ex.id + ' ' + l));
    assert.ok(C.MUSCLES.includes(ex.muscle));
    assert.ok(C.EQUIPMENT.includes(ex.equip));
  });
  C.SAMPLE_ROUTINES.forEach((r) => r.items.forEach((i) => assert.ok(ids.has(i[0]), i[0])));
  assert.equal(C.exerciseName({ name: 'Mine' }, 'fr'), 'Mine');
  assert.equal(C.exerciseName(C.LIBRARY[0], 'ar'), 'ضغط البنش');
});
