'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const I = require('../i18n.js');
const C = require('../core.js');

const langs = Object.keys(I.LANGS);
const en = I.STRINGS.en;
const holes = (v) => (typeof v === 'object' ? Object.values(v).join(' ') : v).match(/\{\w+\}/g) || [];

test('every language has every string, with the same placeholders', () => {
  for (const lang of langs) {
    const table = I.STRINGS[lang];
    assert.deepEqual(Object.keys(table).sort(), Object.keys(en).sort(), lang);
    for (const key of Object.keys(en)) {
      const want = new Set(holes(en[key]).filter((h) => h !== '{n}'));
      const got = new Set(holes(table[key]).filter((h) => h !== '{n}'));
      assert.deepEqual([...got].sort(), [...want].sort(), `${lang}.${key}`);
      if (typeof en[key] === 'object') assert.ok(table[key].other, `${lang}.${key} needs an "other" form`);
    }
  }
});

test('every string the page asks for exists', () => {
  const root = path.join(__dirname, '..');
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const used = new Set();
  for (const m of app.matchAll(/\bt\('([a-zA-Z_]+)'/g)) used.add(m[1]);
  for (const m of app.matchAll(/'((?:hello|morning|afternoon|evening)[A-Za-z]+)'/g)) used.add(m[1]);
  for (const m of html.matchAll(/data-i18n(?:-title|-aria)?="(\w+)"/g)) used.add(m[1]);
  C.MUSCLES.forEach((m) => used.add('m_' + m));
  C.EQUIPMENT.forEach((q) => used.add('q_' + q));
  ['e1rm', 'heaviest', 'volume', 'reps'].forEach((m) => used.add('metric_' + m));
  ['e1rm', 'weight', 'reps'].forEach((k) => used.add('rec_' + k));
  ['system', 'light', 'dark'].forEach((k) => used.add('theme_' + k));
  ['kg', 'lb'].forEach((u) => { used.add(u); used.add('unit_' + u); });
  C.SAMPLE_ROUTINES.forEach((r) => used.add(r.key));
  ['undoSetN', 'doneSetN'].forEach((k) => used.add(k));
  const missing = [...used].filter((k) => !(k in en) && !['m_', 'q_', 'metric_', 'rec_', 'theme_', 'unit_'].includes(k));
  assert.deepEqual(missing, []);
});

test('fills placeholders and picks plural forms', () => {
  assert.equal(I.t('en', 'setsN', { n: 1 }), '1 set');
  assert.equal(I.t('en', 'setsN', { n: 4 }), '4 sets');
  assert.equal(I.t('fr', 'setsN', { n: 0 }), '0 série');
  assert.equal(I.t('fr', 'setsN', { n: 2 }), '2 séries');
  assert.equal(I.t('ar', 'setsN', { n: 2 }), 'مجموعتان');
  assert.equal(I.t('ar', 'setsN', { n: 5 }), '5 مجموعات');
  assert.equal(I.t('ar', 'setsN', { n: 11 }), '11 مجموعة');
  assert.equal(I.t('en', 'lastWorkout', { name: 'Legs', when: 'yesterday' }), 'Last workout: Legs, yesterday.');
  assert.equal(I.t('xx', 'save'), 'Save');
  assert.equal(I.t('en', 'noSuchKey'), 'noSuchKey');
});

test('Arabic reads right to left', () => {
  assert.equal(I.LANGS.ar.dir, 'rtl');
  assert.equal(I.LANGS.en.dir, 'ltr');
  assert.equal(I.LANGS.fr.dir, 'ltr');
});
