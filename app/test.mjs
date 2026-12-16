/* Checks the Dec–Jan block baked into index.html against the spreadsheet it
   came from ("Training block Dec 14 – Jan 22").

   Run with:  node app/test.mjs      # no dependencies

   The .xlsx itself isn't in the repo, so block-fixture.json holds every cell
   of it as the sheet states it, load formulas included. The browser test,
   test-ui.mjs, covers how the app behaves.                                */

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

/* ── load the block out of the single-file app ─────── */
const html = readFileSync(join(here, 'index.html'), 'utf8');
const m = html.match(/^const B1 = (\{.*\});$/m);
if (!m) { console.error('Could not find B1 in index.html'); process.exit(1); }
const B1 = JSON.parse(m[1]);
const FIX = JSON.parse(readFileSync(join(here, 'block-fixture.json'), 'utf8'));

/* ── the Setup sheet ─────── */
const LIFT = { B3: 'sq', B4: 'dl', B5: 'pdl', B6: 'cgb', B7: 'lib' };
check('five estimated maxes', B1.lifts.length, FIX.setup.lifts.length);
for (const l of FIX.setup.lifts) {
  const app = B1.lifts.find(x => x.k === LIFT[l.cell]);
  check(`${l.lift}: e1RM`, app && app.e1rm, l.e1rm);
  check(`${l.lift}: name`, app && app.name, l.lift);
  check(`${l.lift}: based on`, app && app.basis, l.basedOn);
}
check('"How to run it", word for word', B1.howto, FIX.setup.howToRunIt);
check('"Why it\'s built this way", word for word',
  B1.why.map(w => w.cite ? `${w.t} ${w.cite}` : w.t), FIX.setup.whyItsBuiltThisWay);

/* ── every week, every row ─────── */
const e1rm = Object.fromEntries(FIX.setup.lifts.map(l => [LIFT[l.cell], l.e1rm]));
const sheetLoad = (load) => {   // the sheet's own formula, evaluated as Excel would
  const f = String(load).match(/^=ROUND\('Setup'!\$B\$(\d)\*([\d.]+)\/5,0\)\*5$/);
  return f ? Math.round(e1rm[LIFT['B' + f[1]]] * +f[2] / 5) * 5 : null;
};
const appLoad = (r) => {
  if (r.pct) return Math.round(e1rm[r.lift] * r.pct / 5) * 5;
  return { earned: '↑ if earned', wk5: 'Wk 5 load', set: 'Set this wk' }[r.load] ?? r.load;
};

check('six weeks', B1.weeks.length, FIX.weeks.length);
FIX.weeks.forEach((wk, i) => {
  const rows = B1.weeks[i] || [];
  check(`${wk.sheet}: week starts`, B1.weekStarts[i], wk.sheet.match(/\((.*)\)/)[1]);
  check(`${wk.sheet}: row count`, rows.length, wk.rows.length);
  wk.rows.forEach((s, j) => {
    const r = rows[j] || {};
    const name = `${wk.sheet} · ${s.day} · ${s.exercise}`;
    check(`${name}: day`, r.d, s.day.split(' ')[1]);
    check(`${name}: exercise`, r.part ? `${r.ex}: ${r.part[0].toLowerCase()}${r.part.slice(1)}` : r.ex, s.exercise);
    check(`${name}: sets × reps`, r.sr, s.setsReps);
    check(`${name}: RPE`, r.rpe, s.rpe);
    check(`${name}: notes`, r.note || '', s.notes);
    check(`${name}: load`, appLoad(r), sheetLoad(s.load) ?? s.load);
    // the set rows the app lays out match the sheet's set count
    check(`${name}: set rows`, r.sets, /^Work up to/.test(s.setsReps) ? 1 : +s.setsReps.split('×')[0]);
  });
});

/* ── ids the logs are stored under must not collide within a week ─────── */
B1.weeks.forEach((rows, i) => {
  const ids = rows.map(r => r.id);
  check(`week ${i + 1}: row ids are unique`, new Set(ids).size, ids.length);
});

console.log(results.join('\n'));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
