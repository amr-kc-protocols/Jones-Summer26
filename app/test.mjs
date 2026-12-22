/* Checks each block baked into index.html against the spreadsheet it came
   from: B1 against "Training block Dec 14 – Jan 22", B2 against "Training
   block Jan 25 – Mar 5".

   Run with:  node app/test.mjs      # no dependencies

   The .xlsx files aren't in the repo, so block-fixture.json and
   block2-fixture.json hold every cell of them as the sheets state them, load
   formulas included. The browser test, test-ui.mjs, covers how the app
   behaves.                                                                */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));

let pass = 0, fail = 0;
const results = [];
function check(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) { pass++; }
  else { fail++; results.push(`  ✗ ${name}\n      got  ${g}\n      want ${w}`); }
}

const html = readFileSync(join(here, 'index.html'), 'utf8');
// The Setup sheet names each lift; the app keys it. Longest prefix first.
const KEY = [['Paused squat', 'sq'], ['Paused deadlift', 'pdl'], ['Deadlift', 'dl'], ['Close-grip bench', 'cgb'], ['Low incline bench', 'lib']];
const keyOf = (name) => (KEY.find(([p]) => name.startsWith(p)) || [])[1];

for (const [v, fixture] of [['B1', 'block-fixture.json'], ['B2', 'block2-fixture.json']]) {
  /* ── load the block out of the single-file app ─────── */
  const m = html.match(new RegExp(`^const ${v} = (\\{.*\\});$`, 'm'));
  if (!m) { console.error(`Could not find ${v} in index.html`); process.exit(1); }
  const B = JSON.parse(m[1]);
  const FIX = JSON.parse(readFileSync(join(here, fixture), 'utf8'));
  const tag = (s) => `${v} ${s}`;

  /* ── the Setup sheet ─────── */
  const LIFT = Object.fromEntries(FIX.setup.lifts.map(l => [l.cell, keyOf(l.lift)]));
  check(tag('estimated maxes'), B.lifts.length, FIX.setup.lifts.length);
  for (const l of FIX.setup.lifts) {
    const app = B.lifts.find(x => x.k === LIFT[l.cell]);
    check(tag(`${l.lift}: e1RM`), app && app.e1rm, l.e1rm);
    check(tag(`${l.lift}: name`), app && app.name, l.lift);
    check(tag(`${l.lift}: based on`), app && app.basis, l.basedOn);
  }
  check(tag('"How to run it", word for word'), B.howto, FIX.setup.howToRunIt);
  check(tag('"Why it\'s built this way", word for word'),
    B.why.map(w => w.cite ? `${w.t} ${w.cite}` : w.t), FIX.setup.whyItsBuiltThisWay);
  check(tag('"At your home gym", word for word'),
    [...B.homeNotes, ...Object.entries(B.homeHow).map(([n, t]) => `${n}: ${t}`)], FIX.setup.atYourHomeGym);

  /* ── every week, every row ─────── */
  const e1rm = Object.fromEntries(FIX.setup.lifts.map(l => [LIFT[l.cell], l.e1rm]));
  const sheetLoad = (load) => {   // the sheet's own formula, evaluated as Excel would
    const f = String(load).match(/^=ROUND\('Setup'!\$B\$(\d)\*([\d.]+)\/5,0\)\*5$/);
    return f ? Math.round(e1rm[LIFT['B' + f[1]]] * +f[2] / 5) * 5 : null;
  };
  const appLoad = (r) => {
    if (r.pct) return Math.round(e1rm[r.lift] * r.pct / 5) * 5;
    return { earned: '↑ if earned', wk5: 'Wk 5 load', set: 'Set this wk', carry: 'Last block' }[r.load] ?? r.load;
  };

  check(tag('six weeks'), B.weeks.length, FIX.weeks.length);
  FIX.weeks.forEach((wk, i) => {
    const rows = B.weeks[i] || [];
    check(tag(`${wk.sheet}: week starts`), B.weekStarts[i], wk.sheet.match(/\((.*)\)/)[1]);
    check(tag(`${wk.sheet}: row count`), rows.length, wk.rows.length);
    wk.rows.forEach((s, j) => {
      const r = rows[j] || {};
      const name = tag(`${wk.sheet} · ${s.day} · ${s.exercise}`);
      check(`${name}: day`, r.d, s.day.split(' ')[1]);
      check(`${name}: exercise`, r.part ? `${r.ex}: ${r.part[0].toLowerCase()}${r.part.slice(1)}` : r.ex, s.exercise);
      check(`${name}: sets × reps`, r.sr, s.setsReps);
      check(`${name}: RPE`, r.rpe, s.rpe);
      check(`${name}: notes`, r.note || '', s.notes);
      check(`${name}: at home`, r.home || '', s.atHome || '');
      if (r.home) check(`${name}: home swap has its how-to`, typeof B.homeHow[r.home], 'string');
      if (r.home) check(`${name}: main lifts stay the same at home`, !r.pct && !String(r.load).startsWith('+'), true);
      check(`${name}: load`, appLoad(r), sheetLoad(s.load) ?? s.load);
      // the set rows the app lays out match the sheet's set count
      check(`${name}: set rows`, r.sets, /^Work up to/.test(s.setsReps) ? 1 : +s.setsReps.split('×')[0]);
    });
  });

  /* ── ids the logs are stored under must not collide within a week ─────── */
  B.weeks.forEach((rows, i) => {
    const ids = rows.map(r => r.id);
    check(tag(`week ${i + 1}: row ids are unique`), new Set(ids).size, ids.length);
  });
}

/* ── swaps: every planned row has a menu, the sheet's home pick is in it, and
      every exercise on offer says how it moves on ─────── */
{
  const obj = (name) => new Function(`return ${html.match(new RegExp(`^const ${name} = (\\{[\\s\\S]*?\\n\\});$`, 'm'))[1]}`)();
  const FAMILY = obj('SWAP_FAMILY'), OPTIONS = obj('SWAP_OPTIONS'), EX = obj('EX');
  const how = {};
  for (const [v, from] of [['B1', 1], ['B2', 0]]) {
    const B = JSON.parse(html.match(new RegExp(`^const ${v} = (\\{.*\\});$`, 'm'))[1]);
    Object.assign(how, B.homeHow);
    B.weeks.slice(from).forEach((rows, i) => rows.forEach(r => {
      const name = `${v} wk ${from + i + 1} ${r.d} ${r.ex}`;
      check(`${name}: has a swap menu`, !!OPTIONS[FAMILY[r.ex]], true);
      if (r.home) check(`${name}: the home pick (${r.home}) is on its menu and works at home`,
        (OPTIONS[FAMILY[r.ex]] || []).includes(r.home) && !!(EX[r.home] || {}).home, true);
    }));
  }
  const offered = new Set(Object.values(OPTIONS).flat());
  for (const [fam, list] of Object.entries(OPTIONS)) check(`${fam}: no exercise listed twice`, new Set(list).size, list.length);
  for (const n of offered) {
    const k = EX[n] || {};
    check(`${n}: a known kind`, [undefined, 'bar', 'kb', 'plate', 'bw'].includes(k.kind), true);
    if (k.kind === 'kb') check(`${n}: starts on one of its bells`, k.bells.includes(k.start), true);
    if (k.kind === 'kb' || (k.kind === 'bw' && !k.add)) check(`${n}: says how to make it harder`, typeof k.harder, 'string');
    if (k.kind) check(`${n}: says how to do it`, !!(how[n] || k.cue), true);
  }
  check('EX has nothing no menu offers', Object.keys(EX).filter(n => !offered.has(n)), []);
}

/* ── rep caps: 8 on squat, bench and deadlift patterns, 10 elsewhere. Block 1
      from week 2 (week 1 was run as first written), all of block 2. ─────── */
{
  const big = /squat|bench|deadlift/i;
  for (const [v, from] of [['B1', 1], ['B2', 0]]) {
    const B = JSON.parse(html.match(new RegExp(`^const ${v} = (\\{.*\\});$`, 'm'))[1]);
    B.weeks.slice(from).forEach((rows, i) => rows.forEach(r => {
      check(`${v} wk ${from + i + 1} ${r.d} ${r.ex}: top of the rep range within its cap`, r.hi <= (big.test(r.ex) ? 8 : 10), true);
    }));
  }
}

console.log(results.join('\n'));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
