/* Drives index.html in headless Chromium on fixed dates and checks how the
   Dec–Jan block behaves: loads, progression, the first-set RPE hint, holiday
   moves, week 6 maxes, the Done tab, and that a Hypertrophy II save from
   before the block still loads with its data. Then the Jan–Mar block: the
   switch on its first day, maxes and "Last block" weights from block 1, and
   its own logs.

   Run with:  node app/test-ui.mjs      # needs Playwright and its Chromium

   The page is served from a local HTTP server, as GitHub Pages serves it: over
   file:// headless Chromium sometimes hands a reloaded page empty localStorage,
   which made the reload checks flaky. The service worker is blocked so every
   load is the file on disk.

   test.mjs checks the block's numbers against the spreadsheet itself.     */

import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname } from 'node:path';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = dirname(fileURLToPath(import.meta.url));
const TYPES = {'.html':'text/html', '.js':'text/javascript', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png'};
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  const file = join(ROOT, path === '/' ? 'index.html' : path);
  if(!file.startsWith(ROOT + '/')){ res.writeHead(403); return res.end(); }
  try{ const body = await readFile(file); res.writeHead(200, {'content-type': TYPES[extname(file)] || 'application/octet-stream'}); res.end(body); }
  catch{ res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const PAGE = `http://127.0.0.1:${server.address().port}/index.html`;
const KEY = 'hyp2_fullbody_state_v1';
let pass = 0, fail = 0;
const fails = [];
function ok(name, cond, detail){
  if(cond){ pass++; console.log('  ok  ' + name); }
  else { fail++; fails.push(name + (detail!==undefined ? ` (${detail})` : '')); console.log('  FAIL ' + name + (detail!==undefined ? ` (${detail})` : '')); }
}

(async () => {
  const browser = await chromium.launch();
  const errs = [];
  async function open(date, state){
    const ctx = await browser.newContext({viewport:{width:390, height:844}, serviceWorkers:'block'});
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push(`${date}: ${e.message}`));
    await page.clock.setFixedTime(new Date(date + 'T10:00:00'));
    if(state) await page.addInitScript(([k, s]) => {
      if(!sessionStorage.getItem('seeded')){ localStorage.setItem(k, s); sessionStorage.setItem('seeded', '1'); }
    }, [KEY, JSON.stringify(state)]);
    await page.goto(PAGE);
    await page.waitForTimeout(150);
    return page;
  }
  const text = (p, sel) => p.locator(sel).first().innerText().then(t => t.replace(/\s+/g, ' ').trim());
  const sug = (p, week, id) => p.evaluate(([w, i]) => { const s = b1Suggest(w, b1Row(w, i)); return s && (s.bw ? 'BW' : s.w); }, [week, id]);
  const fill = async (p, key, i, f, v) => p.fill(`input[data-logkey="${key}"][data-idx="${i}"][data-field="${f}"]`, String(v));

  console.log('\nOpening day');
  let p = await open('2026-12-14');
  ok('opens on the block', (await p.locator('#headerTitle').textContent()) === 'Dec–Jan Block');
  ok('Monday Dec 14 is Week 1 · Day A', (await text(p, '.today-line')).includes('Today: Week 1 · Day A'));
  ok('Day A lists 6 exercises', await p.locator('#tab-today [data-setswrap]').count() === 6);
  ok('squat gets 4 set rows for 4 × 5', await p.locator('table.sets[data-logkey="b1_1_A-paused-squat"] tbody tr').count() === 4);

  console.log('\nLoads match the spreadsheet (ROUND(e1RM × % / 5) × 5)');
  const expect = [
    [1, 'A-paused-squat', 340], [1, 'A-close-grip-bench', 260], [1, 'B-paused-deadlift-below-knee', 375],
    [2, 'A-paused-squat', 310], [3, 'B-paused-deadlift-below-knee', 370], [4, 'C-low-incline-bench', 220],
    [5, 'C-deadlift', 420], [5, 'A-paused-squat', 350], [6, 'A-paused-squat', 310], [1, 'A-row-your-a-day-row', 170],
    [1, 'B-hip-thrust', 425], [1, 'D-weighted-pull-up', 40], [2, 'D-weighted-pull-up', 20], [1, 'A-trunk-bodyweight', 'BW'],
  ];
  for(const [w, id, v] of expect) ok(`wk ${w} ${id} = ${v}`, (await sug(p, w, id)) === v, await sug(p, w, id));
  await p.evaluate(() => { STATE.b1.e1rm.sq = '460'; });
  ok('changing the squat e1RM moves its loads', (await sug(p, 1, 'A-paused-squat')) === 355);
  await p.evaluate(() => { STATE.b1.e1rm.sq = ''; });

  console.log('\nLogging');
  const sq = 'b1_1_A-paused-squat';
  await p.locator(`button[onclick="b1Fill(1,'A-paused-squat')"]`).click();
  ok('Fill writes the load into every set', (await p.locator(`input[data-logkey="${sq}"][data-field="w"]`).evaluateAll(es => es.map(e => e.value))).every(v => v === '340'));
  await fill(p, sq, 0, 'r', 5); await fill(p, sq, 0, 'p', 6);
  ok('first set 1 RPE easy says add 5–10 lb', (await text(p, `#adj-${sq}`)).includes('add 5–10 lb'));
  await fill(p, sq, 0, 'p', 8.5);
  ok('first set 1+ RPE heavy says drop about 5%', (await text(p, `#adj-${sq}`)).includes('drop about 5% to 325 lb'));
  ok('the set shows an e1RM', /e1RM \d+/.test(await text(p, `#stats-${sq}`)));
  ok('the day counter follows as you type', (await text(p, '#dayFrac')) === '1/6 logged');
  ok("the card's done dot appears", await p.locator(`#dd-${sq}`).isVisible());
  const row = 'b1_1_A-row-your-a-day-row', calf = 'b1_1_A-calf-raise';
  for(let i = 0; i < 3; i++){ await fill(p, row, i, 'w', 170); await fill(p, row, i, 'r', 12); await fill(p, calf, i, 'w', 400); await fill(p, calf, i, 'r', 10); }
  await p.waitForTimeout(350);
  ok("week 1's 12s at 8–12 move to week 2's 8–10 reps (170 -> 185)", (await sug(p, 2, 'A-row-your-a-day-row')) === 185);
  ok('10s at 8–12 already suit 8–10: same weight', (await sug(p, 2, 'A-calf-raise')) === 400);
  ok('"Wk 5 load" carries the earned weight forward', (await sug(p, 6, 'A-row-your-a-day-row')) === 185);
  console.log('\nNew exercises with no set weight in week 1');
  const lat = 'b1_1_A-lateral-raise';
  ok('week 1 lateral raise has no planned load', (await sug(p, 1, 'A-lateral-raise')) === null);
  ok('and its card says so', (await text(p, '#tab-today .card:has([data-setswrap="b1_1_A-lateral-raise"]) .suggest')).startsWith('No set weight this week'));
  ok('its sets are 3 × 12–20', await p.locator(`table.sets[data-logkey="${lat}"] tbody tr`).count() === 3);
  for(let i = 0; i < 3; i++){ await fill(p, lat, i, 'w', 25); await fill(p, lat, i, 'r', 20); }
  await p.waitForTimeout(350);
  ok("Thursday's lateral raise starts from Monday's weight", (await sug(p, 1, 'D-lateral-raise')) === 25);
  ok("week 1's 20s move to week 2's 8–10 reps (25 -> 30)", (await sug(p, 2, 'A-lateral-raise')) === 30);
  ok("week 2 Thursday, with week 1 Thursday unlogged, follows Monday's target", (await sug(p, 2, 'D-lateral-raise')) === 30);
  ok('an unlogged new exercise in week 2 says to log it once', (await sug(p, 2, 'B-lat-pulldown-or-chest-supported-row')) === null);
  ok('C-day triceps is the overhead cable extension', (await p.evaluate(() => b1Name(b1Row(1, 'C-overhead-cable-triceps-extension')))) === 'Overhead cable triceps extension');
  ok('the row uses the Hypertrophy II pick', (await p.evaluate(() => b1Name(b1Row(1, 'A-row-your-a-day-row')))) === 'Seated Row');
  await p.evaluate(() => b1SetWeek(2));
  ok("week 2's row card shows week 1's sets", (await text(p, '#tab-today .card:has([data-setswrap="b1_2_A-row-your-a-day-row"]) .lastwk')).toLowerCase().startsWith('wk 1 170 × 12, 12, 12'));
  ok("from week 2, Monday's bodyweight trunk work is a seated hamstring curl", (await p.locator('[data-setswrap="b1_2_A-seated-hamstring-curl"]').count()) === 1
     && (await p.locator('[data-setswrap="b1_2_A-trunk-bodyweight"]').count()) === 0);
  ok("Monday's new curl starts from last Friday's", (await p.evaluate(() => { STATE.logs['b1_1_C-seated-hamstring-curl'] = {sets:[{w:130,r:10,p:8.5},{w:130,r:10,p:8.5},{w:130,r:10,p:8.5}], n:3};
     const s = b1Suggest(2, b1Row(2, 'A-seated-hamstring-curl')); delete STATE.logs['b1_1_C-seated-hamstring-curl']; return s && s.w + ' ' + s.note; })) === "130 Day C's target this week");
  await p.evaluate(() => b1SetWeek(1));
  await p.locator('.donebtn').click();
  ok('Mark day complete ticks the block day', (await p.evaluate(() => !!STATE.daysDone['b1_1_A'])) && !(await p.evaluate(() => STATE.daysDone['1_A'])));
  await p.evaluate(() => jumpTo('done'));
  ok('the Done tab has 6 weeks of 4 days', await p.locator('#tab-done .cgrid').first().locator('button.cell').count() === 24);
  ok('and counts the ticked day', (await text(p, '#tab-done .streak')).startsWith('1 / 24'));
  ok('its running row has 6 weeks', await p.locator('#tab-done .cgrid').nth(1).locator('button.cell').count() === 6);
  await p.locator('#tab-done .cgrid').first().locator('button.cell').nth(5).click();
  ok('tapping a cell opens that day', (await p.evaluate(() => [STATE.b1.week, STATE.b1.day].join())) === '2,B');
  const saved = await p.evaluate(k => localStorage.getItem(k), KEY);
  ok('logs are saved', JSON.parse(saved).logs[row].sets[0].w === 170);
  await p.evaluate(() => jumpTo('settings'));
  const st = (await p.locator('#tab-settings').textContent()).replace(/\s+/g, ' ');
  ok('Settings cites the overhead-triceps trial', st.includes('Maeo 2023 · Eur J Sport Sci'));
  ok('Settings shows the lateral-raise caveat', st.includes('Lateral raises are optional and low-certainty'));
  ok('C-day triceps is no longer an accessory pick', (await p.locator('#tab-settings select').evaluateAll(es => es.map(e => e.closest('.field').textContent).join('|'))).includes('C-day curl') && !st.includes('C-day triceps'));
  for(const tab of ['conditioning', 'done', 'progress', 'settings']){
    await p.evaluate(t => jumpTo(t), tab);
    ok(`${tab} tab renders`, (await p.locator(`#tab-${tab} .card`).count()) > 0);
  }
  await p.context().close();

  console.log('\nSuggestions follow last week (reps and RPE)');
  p = await open('2026-12-21');
  const S = (w, reps, rpe) => ({sets: reps.map((r, i) => ({w, r, p: Array.isArray(rpe) ? rpe[i] : rpe})), n: reps.length});
  // replaces every log, then reads one row's suggestion
  const after = (logs, week, id) => p.evaluate(([l, w, i]) => {
    STATE.logs = l; const s = b1Suggest(w, b1Row(w, i)); return s && {w: s.w, note: s.note || ''};
  }, [logs, week, id]);
  const sqk = 'b1_1_A-paused-squat';
  let g = await after({[sqk]: S(340, [5,5,5,5], 7)}, 2, 'A-paused-squat');
  ok('squat on target in wk 1 -> the sheet\'s 310', g.w === 310 && g.note.includes('wk 1 on target') && !g.note.includes('sheet'), JSON.stringify(g));
  g = await after({[sqk]: S(340, [5,5,5,5], [6,6,6.5,7])}, 2, 'A-paused-squat');
  ok('two sets a point under RPE 7 -> 315, and says why', g.w === 315 && g.note.includes('went better than planned') && g.note.includes('sheet 310'), JSON.stringify(g));
  g = await after({[sqk]: S(340, [5,5,5,5], 6)}, 2, 'A-paused-squat');
  ok('every set at RPE 6 -> 320', g.w === 320, JSON.stringify(g));
  g = await after({[sqk]: S(340, [5,5,5,5], 9)}, 2, 'A-paused-squat');
  ok('every set at RPE 9 vs 7 -> down, capped at 5% (295)', g.w === 295 && g.note.includes('harder than planned'), JSON.stringify(g));
  g = await after({[sqk]: S(340, [5,5,4,4], null)}, 2, 'A-paused-squat');
  ok('missed reps with no RPE -> down (295)', g.w === 295 && g.note.includes('reps short in wk 1'), JSON.stringify(g));
  g = await after({[sqk]: S(340, [5,5,5,5], null)}, 2, 'A-paused-squat');
  ok('every rep done, no RPE -> on target', g.w === 310 && g.note.includes('on target'), JSON.stringify(g));
  g = await after({[sqk]: S(340, [5,5,5,5], [null,null,null,6])}, 2, 'A-paused-squat');
  ok('RPE on the last set only reads that set (it was 6: 320)', g.w === 320, JSON.stringify(g));
  g = await after({[sqk]: {sets:[{w:null,r:5,p:6},{w:null,r:5,p:6},{w:null,r:5,p:6},{w:null,r:5,p:6}], n:4}}, 2, 'A-paused-squat');
  ok('an old log with reps and RPE but no weight reads at the weight shown (340)', g.w === 320, JSON.stringify(g));
  g = await after({'b1_1_B-hip-thrust': {sets:[{w:null,r:12,p:7},{w:null,r:12,p:7},{w:null,r:12,p:7}], n:3}}, 2, 'B-hip-thrust');
  ok('... and for a planned accessory (425 × 12 at RPE 7 -> 470 for 8–10)', g.w === 470, JSON.stringify(g));
  g = await after({'b1_1_A-lateral-raise': {sets:[{w:null,r:20,p:8}], n:3}}, 2, 'A-lateral-raise');
  ok('... but not where no weight was shown', g === null, JSON.stringify(g));
  g = await after({[sqk]: S(3400, [5,5,5,5], 7)}, 2, 'A-paused-squat');
  ok('a typo can move it at most 5% (325)', g.w === 325, JSON.stringify(g));
  g = await after({[sqk]: S(340, [5,5,5,5], 6), 'b1_2_A-paused-squat': S(320, [8,8,8,8], 7)}, 3, 'A-paused-squat');
  ok('wk 2 on target keeps wk 1\'s gain into wk 3 (325 vs sheet 315)', g.w === 325 && g.note.includes('wk 2 on target') && g.note.includes('sheet 315'), JSON.stringify(g));
  g = await after({[sqk]: S(340, [5,5,5,5], 6)}, 2, 'D-paused-squat');
  ok("Thursday's squat follows Thursday, not Monday", g.w === 310, JSON.stringify(g));
  g = await after({'b1_4_A-paused-squat': S(330, [7,7,7,7], 9.5)}, 5, 'A-paused-squat');
  ok('week 5 follows week 4 of the same lift (RPE 9.5 vs 8 -> 330, sheet 350)', g.w === 330 && g.note.includes('wk 4') && g.note.includes('sheet 350'), JSON.stringify(g));
  g = await after({'b1_1_A-close-grip-bench': S(260, [5,5,5,4], [7,7.5,8.5,9.5])}, 2, 'A-close-grip-bench');
  ok('close-grip bench a rep short at 9.5 -> 240 (sheet 250)', g.w === 240, JSON.stringify(g));
  const pu = 'b1_1_D-weighted-pull-up';
  g = await after({[pu]: S(40, [5,5,5,4], [7,8,8.5,9.5])}, 2, 'D-weighted-pull-up');
  ok('pull-ups a rep short -> 5 under the plan (+15)', g.w === 15 && g.note.includes('sheet +20'), JSON.stringify(g));
  g = await after({[pu]: S(40, [5,5,5,5], 6)}, 2, 'D-weighted-pull-up');
  ok('pull-ups a point under -> 5 over the plan (+25)', g.w === 25, JSON.stringify(g));
  g = await after({[pu]: S(45, [5,5,5,5], 7.5)}, 2, 'D-weighted-pull-up');
  ok('pull-ups 5 over plan, on target -> stays 5 over (+25)', g.w === 25 && g.note.includes('on target'), JSON.stringify(g));
  g = await after({'b1_1_B-hip-thrust': S(425, [12,12,12], [6.5,7,7])}, 2, 'B-hip-thrust');
  ok('week 1 -> 2: 425 × 12 at RPE 6.5–7 (8–12) -> 475 for 8–10', g.w === 475 && g.note === 'wk 1: 425 × 12, 12, 12, moved to 8–10 reps', JSON.stringify(g));
  g = await after({'b1_1_B-ez-bar-curl': S(115, [10,9,7], 9)}, 2, 'B-ez-bar-curl');
  ok('week 1 -> 2: sets that already fit 8–10 keep the weight', g.w === 115, JSON.stringify(g));
  const ht = 'b1_2_B-hip-thrust', ez = 'b1_2_B-ez-bar-curl';
  g = await after({[ht]: S(455, [10,10,10], [6.5,7,7])}, 3, 'B-hip-thrust');
  ok('accessory: top of range at RPE 7 or less -> +10', g.w === 465, JSON.stringify(g));
  g = await after({[ht]: S(455, [10,10,10], [8,9,10])}, 3, 'B-hip-thrust');
  ok('accessory: top of range but RPE 10 -> same weight', g.w === 455 && g.note.includes('same weight'), JSON.stringify(g));
  g = await after({[ht]: S(455, [10,10,10], [8,8.5,9])}, 3, 'B-hip-thrust');
  ok('accessory: top of range on target -> +5', g.w === 460, JSON.stringify(g));
  g = await after({[ht]: S(455, [10,10,10], 8.5)}, 3, 'C-hip-thrust');
  ok("Friday's hip thrust follows Tuesday's when it has nothing of its own", g.w === 460 && g.note.includes('Day B'), JSON.stringify(g));
  g = await after({[ez]: S(115, [9,7,7], [9,10,10])}, 3, 'B-ez-bar-curl');
  ok('accessory: two sets under the range -> drop', g.w === 110 && g.note.includes('drop'), JSON.stringify(g));
  g = await after({[ez]: S(115, [7,9,9], 9)}, 3, 'B-ez-bar-curl');
  ok('accessory: first set under the range -> drop', g.w === 110, JSON.stringify(g));
  g = await after({[ez]: S(115, [10,9,7], 9)}, 3, 'B-ez-bar-curl');
  ok('accessory: one late set short -> same weight', g.w === 115, JSON.stringify(g));
  await p.evaluate(() => { STATE.logs = {}; jumpTo('settings'); });
  await p.evaluate(l => { STATE.logs = l; }, {[sqk]: S(340, [5,5,5,5], 6)});
  await p.fill('input[data-b1e1rm="sq"]', '460');
  ok('typing an e1RM in Settings restarts that lift this week', (await p.evaluate(() => [STATE.b1.e1rmFrom.sq, b1Suggest(2, b1Row(2, 'A-paused-squat')).w].join())) === '2,320');
  await p.evaluate(() => jumpTo('settings'));
  ok('Settings shows what the next sessions use', /Next: \d+ Day A wk 2/.test(await text(p, '#tab-settings .e1now')));
  await p.context().close();

  console.log('\nHypertrophy II rep ranges read RPE too');
  p = await open('2026-12-21');
  const h = (logs) => p.evaluate(l => { STATE.program = 'hyp2'; STATE.logs = l; const s = suggestionFor('quad', 3); return s && s.weights[0]; }, logs);
  ok('maxed reps up to RPE 9 -> add weight', (await h({'2_quad_1': S(100, [10,10,10], [7,8,9])})) === 105);
  ok('maxed reps but a set at RPE 10 -> same weight', (await h({'2_quad_1': S(100, [10,10,10], [8,9,10])})) === 100);
  await p.context().close();

  console.log('\nUsability');
  p = await open('2026-12-14');
  const sq1 = 'b1_1_A-paused-squat';
  await fill(p, sq1, 0, 'r', 5);
  ok('reps typed under a ghosted weight keep that weight', (await p.evaluate(k => STATE.logs[k].sets[0].w, sq1)) === 340
     && (await p.inputValue(`input[data-logkey="${sq1}"][data-idx="0"][data-field="w"]`)) === '340');
  await fill(p, sq1, 1, 'w', 345);
  ok('the next empty weight ghosts the one above', (await p.getAttribute(`input[data-logkey="${sq1}"][data-idx="2"][data-field="w"]`, 'placeholder')) === '345');
  await fill(p, sq1, 2, 'p', 7);
  ok('and RPE typed there keeps 345', (await p.evaluate(k => STATE.logs[k].sets[2].w, sq1)) === 345);
  await fill(p, 'b1_1_A-trunk-bodyweight', 0, 'r', 12);
  ok('a bodyweight row gets no weight', (await p.evaluate(() => STATE.logs['b1_1_A-trunk-bodyweight'].sets[0].w)) === null);
  const fonts = await p.locator('input, select').evaluateAll(es => es.map(e => parseFloat(getComputedStyle(e).fontSize)));
  ok('every field is 16px or more (no iPhone zoom on tap)', fonts.every(f => f >= 16), Math.min(...fonts));
  const fb = await p.locator('.fillbtn').first().boundingBox();
  ok('Fill is a real button (34px tall)', fb && fb.height >= 34, fb && fb.height);
  await p.evaluate(() => { STATE.logs['b1_1_A-row-your-a-day-row'] = {sets:[{w:170,r:12,p:6},{w:170,r:12,p:null},{w:170,r:12,p:8}], n:3}; b1SetWeek(2); });
  ok("last week's line lists every set's RPE", (await text(p, '#tab-today .card:has([data-setswrap="b1_2_A-row-your-a-day-row"]) .lastwk .rpe')) === 'RPE 6, –, 8');
  await p.evaluate(() => { STATE.logs['b1_4_A-paused-squat'] = {sets:[{w:330,r:7,p:8}], n:4}; b1SetWeek(5); });
  ok("week 5's squat shows week 4's", (await text(p, '#tab-today .card:has([data-setswrap="b1_5_A-paused-squat"]) .lastwk')).toLowerCase().startsWith('wk 4 330'));
  await p.evaluate(() => jumpTo('done'));
  ok('the Done grid runs in lifting order with weekdays', (await p.locator('#tab-done .cgrid').first().locator('.chead').allTextContents()).join('|') === 'AMon|BTue|DThu|CFri');
  ok('weeks with no runs show a dash, not the week number', (await p.locator('#tab-done .cgrid').nth(1).locator('button.cell').allTextContents()).join('') === '––––––');
  await p.context().close();

  console.log('\nHolidays');
  for(const [date, want] of [
    ['2026-12-25', 'Christmas · move Day C to the weekend'],
    ['2026-12-26', 'Today: Week 2 · Day C · moved from Christmas'],
    ['2027-01-02', "Today: Week 3 · Day C · moved from New Year's Day"],
    ['2026-12-23', 'Rest / run day · next lift Thu (Day D)'],
  ]){
    p = await open(date);
    const got = await text(p, '.today-line');
    ok(`${date}: ${want}`, got.includes(want), got);
    await p.context().close();
  }
  p = await open('2026-12-26');
  await p.evaluate(() => { STATE.logs['b1_2_C-deadlift'] = {sets:[{w:400, r:5, p:7}], n:3}; save(); });
  await p.waitForTimeout(350); await p.reload(); await p.waitForTimeout(150);
  ok('once Day C is logged, the weekend is a rest day again', (await text(p, '.today-line')).startsWith('Rest / run day'));
  await p.context().close();

  console.log('\nWeek 6');
  p = await open('2027-01-18', JSON.parse(saved));
  // the saved log has one week 1 squat set, 340 × 5 at RPE 8.5 against 7: e1RM 440 -> 420, and 70% of that is 295
  ok('week 6 is lighter: 2 × 6 squats at 70%, no singles', (await text(p, '#tab-today .presc')).startsWith('2 × 6 @ RPE 6') && (await sug(p, 6, 'A-paused-squat')) === 295);
  await p.evaluate(() => jumpTo('progress'));
  ok("Stats hands on where the logged sessions leave each lift", (await text(p, '#tab-progress .card:nth-child(2)')).includes('Paused squat · Day A wk 1 420'));
  await p.context().close();

  console.log('\nAn existing Hypertrophy II save');
  const old = {meta:{startDate:'2026-04-27', age:'34', units:'lb', overrides:{suppRow2:'1-Arm Cable Row'}, startE1RM:{}, trainDays:[1,2,4,5], dayOrder:['A','B','D','C']},
    logs:{'1_squat_1':{sets:[{w:315,r:8,p:7},{w:325,r:8,p:8},{w:335,r:8,p:9}], time:'', srpe:''}},
    conditioningLogs:[{week:1, date:'2026-05-01', zone:'Zone 2 (steady)', duration:'30', dist:'3', hr:'', notes:''}],
    daysDone:{'1_A':'2026-04-27T20:00:00.000Z'}, ui:{day:'C'}, currentWeek:7};
  p = await open('2026-12-15', old);
  ok('it opens on the block, Tuesday = Day B', (await text(p, '.today-line')).includes('Week 1 · Day B'));
  ok('block rows follow its overrides', (await p.evaluate(() => b1Name(b1Row(1, 'A-row-your-a-day-row')))) === '1-Arm Cable Row');
  ok("its runs stay out of the block's week", (await p.evaluate(() => condLogs(1).length)) === 0);
  await p.evaluate(() => { jumpTo('done'); });
  ok("the block's Done tab ignores Hypertrophy II ticks", (await text(p, '#tab-done .streak')).startsWith('0 / 24'));
  await p.evaluate(() => { setProgram('hyp2'); jumpTo('done'); });
  ok("Hypertrophy II's Done tab still has 40 days", (await text(p, '#tab-done .streak')).startsWith('1 / 40'));
  await p.evaluate(() => { jumpTo('today'); setWeek(1); setDay('A'); });
  ok('switching back shows Hypertrophy II', (await p.locator('#headerTitle').textContent()) === 'Hypertrophy II');
  ok('its logs are intact', (await text(p, '#stats-1_squat_1')).includes('e1RM 446'));
  ok('its runs are intact', (await p.evaluate(() => condLogs(1).length)) === 1);
  await p.context().close();

  console.log('\nBlock 2 (Jan 25 – Mar 5)');
  // block 1 finished: week 6 singles, week 5 accessories
  const b1done = {program:'b1', b1:{startDate:'2026-12-14', e1rm:{}, e1rmFrom:{}, trainDays:[1,2,4,5], dayOrder:['A','B','D','C'], week:6, day:'C'},
    logs:{'b1_5_A-paused-squat': S(350, [6,6,6,6], 7), 'b1_5_C-deadlift': S(420, [4,4,4], 8.5),
      'b1_5_A-row-your-a-day-row': S(175, [12,12,11], [8,9,9]), 'b1_5_A-lateral-raise': S(30, [20,18,16], 9),
      'b1_5_C-seated-hamstring-curl': S(135, [12,11,10], 9), 'b1_5_B-lat-pulldown-or-chest-supported-row': S(160, [12,12,12], 8),
      'b1_5_D-quad-accessory-your-d-day': S(190, [12,12,12], null), 'b1_5_B-ez-bar-curl': S(120, [10,10,9], 9)},
    daysDone:{'b1_6_A':'2027-01-18T20:00:00.000Z'}};
  p = await open('2027-01-25', b1done);
  ok('Jan 25 opens on block 2', (await p.locator('#headerTitle').textContent()) === 'Jan–Mar Block');
  ok('and says so, with Undo', (await text(p, '#undoToast')).startsWith('Jan–Mar Block starts today'));
  ok('Monday Jan 25 is Week 1 · Day A', (await text(p, '.today-line')).includes('Today: Week 1 · Day A'));
  ok("it takes block 1's lifting days", (await p.evaluate(() => [STATE.b2.trainDays, STATE.b2.dayOrder].join('|'))) === '1,2,4,5|A,B,D,C');
  ok('Day A lists 6 exercises', await p.locator('#tab-today [data-setswrap]').count() === 6);
  const b2s = (week, id) => p.evaluate(([w, i]) => { const s = b1Suggest(w, b1Row(w, i)); return s && {w: s.w, note: s.note || ''}; }, [week, id]);
  g = await b2s(1, 'A-paused-squat');
  ok("squat e1RM starts where block 1 left it (wk 5 at RPE 7 vs 8–9: 454; 70% = 320)", g.w === 320 && g.note.includes('e1RM 454') && g.note.includes('from block 1'), JSON.stringify(g));
  ok('deadlift on target in block 1 starts at 500 (77% = 385)', (await b2s(1, 'C-deadlift')).w === 385);
  ok('a lift with no single starts from the sheet', (await b2s(1, 'A-close-grip-bench')).w === 250);
  g = await b2s(1, 'A-row-your-a-day-row');
  ok('"Last block" row: 175 × 12 at RPE 8–9 -> 185 for 8–10', g.w === 185 && g.note === 'from block 1 wk 5, moved to 8–10 reps', JSON.stringify(g));
  ok('lateral raise: 30 × 20 at RPE 9 -> 35 for 8–10', (await b2s(1, 'A-lateral-raise')).w === 35);
  g = await b2s(1, 'B-ez-bar-curl');
  ok('curl already at 9–10 reps keeps its weight (120)', g.w === 120 && g.note === 'from block 1 wk 5', JSON.stringify(g));
  ok("Monday's hamstring curl starts from block 1's Friday curl", (await b2s(1, 'A-seated-hamstring-curl')).w === 140);
  ok("leg extension starts from block 1's quad pick (190 × 12, no RPE at 9 -> 200)", (await b2s(1, 'B-leg-extension-your-quad-pick')).w === 200);
  ok("block 2's hip thrusts start from block 1's (none logged: 425 planned at 8–12 -> 425)", (await b2s(1, 'B-hip-thrust')).w === 425 && (await b2s(1, 'C-hip-thrust')).w === 425);
  ok('lat pulldown finds "Lat pulldown (or chest-supported row)" (160 -> 175)', (await b2s(1, 'B-lat-pulldown')).w === 175);
  ok('RDL is "Set this wk": no load', (await b2s(1, 'B-romanian-deadlift')) === null);
  g = await p.evaluate(() => ({ids: BK().weeks.map(w => w.filter(r => r.d === 'D').map(r => r.ex).join('|')), focus: BLOCK_META.b2.days.D.focus}));
  ok('Thursday has no machine squat: a Bulgarian split squat every week, 6–8 per leg', g.ids.every(x => x.includes('Bulgarian split squat') && !/hack|leg press/i.test(x)) && g.focus === 'Pull-ups + split squat', JSON.stringify(g));
  ok('the split squat is "Set this wk": no load', (await b2s(1, 'D-bulgarian-split-squat')) === null);
  ok("the row's card shows block 1's sets", (await text(p, '#tab-today .card:has([data-setswrap="b2_1_A-row-your-a-day-row"]) .lastwk')).toLowerCase().startsWith('blk 1 · wk 5 175 × 12, 12, 11'));
  await p.locator(`button[onclick="b1Fill(1,'A-row-your-a-day-row')"]`).click();
  for(let i = 0; i < 3; i++) await fill(p, 'b2_1_A-row-your-a-day-row', i, 'r', 10);
  for(let i = 0; i < 4; i++){ await fill(p, 'b2_1_A-paused-squat', i, 'r', 8); await fill(p, 'b2_1_A-paused-squat', i, 'p', 7); }
  await p.waitForTimeout(350);
  ok('block 2 logs go under b2_ keys', (await p.evaluate(() => STATE.logs['b2_1_A-row-your-a-day-row'].sets.map(s => s.w).join())) === '185,185,185');
  ok("block 1's logs are untouched", (await p.evaluate(() => STATE.logs['b1_5_A-row-your-a-day-row'].sets[0].w)) === 175);
  ok('every set at 10 earns +5 in week 2 (190)', (await b2s(2, 'A-row-your-a-day-row')).w === 190);
  g = await b2s(2, 'A-paused-squat');
  ok('squat on target in wk 1 -> 72% of 454 = 325, no "sheet" note', g.w === 325 && g.note.includes('wk 1 on target') && !g.note.includes('sheet'), JSON.stringify(g));
  await p.locator('.donebtn').click();
  await p.evaluate(() => jumpTo('done'));
  ok("block 2's Done tab counts its own days (1 / 24)", (await text(p, '#tab-done .streak')).startsWith('1 / 24') && (await p.evaluate(() => !!STATE.daysDone['b2_1_A'])));
  await p.evaluate(() => jumpTo('settings'));
  const st2 = (await p.locator('#tab-settings').textContent()).replace(/\s+/g, ' ');
  ok('Settings says where each max came from', st2.includes("Block 1 left it at 454: where its logged sessions left it (Day A wk 5)."));
  ok('and that the start date follows block 1', st2.includes("The Monday after block 1's week 6"));
  ok('Settings cites block 2\'s evidence', st2.includes('Maeo 2021 · Med Sci Sports Exerc') && st2.includes('Coleman 2024 · PeerJ') && st2.includes('Robinson 2024 and Refalo 2023 meta-analyses · Sports Med') && st2.includes('Plotkin 2023 · Front Physiol'));
  ok('three programs to pick from', (await p.locator('#tab-settings .pillrow').first().locator('.pill').allTextContents()).join('|') === 'Dec–Jan Block · 6 wk|Jan–Mar Block · 6 wk|Hypertrophy II · 10 wk');
  await p.fill('input[data-b1e1rm="sq"]', '450');
  ok("typing block 2's squat max leaves block 1's alone", (await p.evaluate(() => [STATE.b2.e1rm.sq, STATE.b1.e1rm.sq || ''].join('|'))) === '450|');
  await p.evaluate(() => setProgram('b1'));
  await p.waitForTimeout(350); await p.reload(); await p.waitForTimeout(150);
  ok('switching back to block 1 sticks after a reload', (await p.locator('#headerTitle').textContent()) === 'Dec–Jan Block');
  ok('block 1 shows it finished, with a link on', (await text(p, '.today-line')).includes('All 6 weeks complete') && (await text(p, '.today-line')).includes('Jan–Mar Block →'));
  await p.locator('.today-line .textlink').click();
  ok('the link opens block 2', (await p.locator('#headerTitle').textContent()) === 'Jan–Mar Block');
  await p.context().close();

  p = await open('2027-01-25', b1done);
  await p.locator('#undoToast button').click();
  ok('Undo goes back to block 1', (await p.locator('#headerTitle').textContent()) === 'Dec–Jan Block');
  // leaving the app straight after Undo writes the pending save at once, not 250 ms later
  ok('hiding the page writes the pending save at once', (await p.evaluate(k => { dispatchEvent(new Event('pagehide'));
    const s = JSON.parse(localStorage.getItem(k)); return s.program + ' ' + !!s.ui.advanced.b2; }, KEY)) === 'b1 true');
  await p.waitForTimeout(100); await p.reload(); await p.waitForTimeout(150);
  ok('and it does not move again on reload', (await p.locator('#headerTitle').textContent()) === 'Dec–Jan Block');
  await p.context().close();

  p = await open('2027-01-26', {});
  ok('a fresh install on Jan 26 opens block 2, Tuesday = Day B', (await p.locator('#headerTitle').textContent()) === 'Jan–Mar Block' && (await text(p, '.today-line')).includes('Week 1 · Day B'));
  ok('nothing logged in block 1: lat pulldown asks for a weight', (await text(p, '#tab-today .card:has([data-setswrap="b2_1_B-lat-pulldown"]) .suggest')).startsWith('Nothing logged in block 1'));
  g = await b2s(1, 'B-pec-deck-reverse-fly');
  ok("pec deck starts from block 1's planned 125, moved to 8–10 (135)", g.w === 135 && g.note.includes("block 1's plan 125"), JSON.stringify(g));
  ok('main lifts use the sheet (squat 310)', (await b2s(1, 'A-paused-squat')).w === 310);
  await p.context().close();

  p = await open('2027-01-25', Object.assign({}, b1done, {b1: Object.assign({}, b1done.b1, {startDate:'2026-12-21', dayOrder:['A','C','D','B']})}));
  ok('a later block 1 start moves block 2 back a week: Jan 25 is still block 1', (await p.locator('#headerTitle').textContent()) === 'Dec–Jan Block' && (await text(p, '.today-line')).includes('Week 6 · Day A'));
  ok("block 2's start follows it (Feb 1)", (await p.evaluate(() => bStart('b2'))) === '2027-02-01');
  await p.evaluate(() => { setProgram('b2'); jumpTo('today'); });
  ok('block 2 opened early takes block 1\'s day order', (await p.evaluate(() => STATE.b2.dayOrder.join(''))) === 'ACDB' && (await text(p, '.today-line')).includes('Starts in'));
  await p.context().close();

  console.log('\nSwaps');
  {
    const wk1 = {'b1_1_A-paused-squat': S(340, [5,5,5,5], 7), 'b1_1_A-row-your-a-day-row': S(170, [12,12,11], [8,8.5,9]),
      'b1_1_A-calf-raise': S(400, [12,11,10], 9), 'b1_1_A-lateral-raise': S(25, [18,16,15], 9)};
    p = await open('2026-12-21', {program:'b1', logs:wk1, b1:{startDate:'2026-12-14', e1rm:{}, e1rmFrom:{}, trainDays:[1,2,4,5], dayOrder:['A','B','D','C'], week:1, day:'A'}});
    const card = key => `#tab-today .card:has([data-setswrap="${key}"])`;
    const menu = key => p.locator(`${card(key)} select.swapsel`);
    const pick = async (key, v) => { await (v ? menu(key).selectOption(v) : menu(key).selectOption({index:0})); await p.waitForTimeout(100); };
    const names = async () => (await p.locator('#tab-today .ex-name').allTextContents()).join('|');
    const hs = (week, id) => p.evaluate(([w, i]) => { const s = b1Suggest(w, b1Row(w, i)); return s && {w: s.bw ? 'BW' : s.w, note: s.note || ''}; }, [week, id]);
    ok('every card on week 2 Day A has a swap menu on its name', await p.locator('#tab-today select.swapsel').count() === 6 && (await names()).startsWith('Paused squat|Close-grip bench|'));
    const rowName = await p.evaluate(() => b1Name(b1Row(2, 'A-row-your-a-day-row')));
    const opts = await menu('b1_2_A-row-your-a-day-row').locator('option').allTextContents();
    ok("the row's menu: the plan first, then its home pick", opts[0] === `${rowName} · planned` && opts[1] === 'Kettlebell row · home pick', opts.join(' / '));
    ok('home-gym swaps grouped apart from gym-only ones', (await menu('b1_2_A-row-your-a-day-row').locator('optgroup').evaluateAll(g => g.map(x => x.label))).join('|') === 'Works at home|Gym');
    ok("the menu doesn't offer the planned exercise again", !opts.slice(1).some(o => o.toLowerCase().startsWith(rowName.toLowerCase())), opts.join(' / '));
    await p.evaluate(() => b1SetWeek(1));
    ok("week 1 (run as first written, no home column) has menus but no home link", await p.locator('#tab-today select.swapsel').count() > 0 && await p.locator('.swaphint button').count() === 0);
    await p.evaluate(() => b1SetWeek(2));
    await p.locator('.swaphint button', {hasText:'At home: every home pick'}).click(); await p.waitForTimeout(100);
    ok('"every home pick" swaps the machine and cable work', (await names()) === 'Paused squat|Close-grip bench|Kettlebell row|Nordic hamstring curl|Single-leg calf raise|Plate lateral raise');
    ok('swapped cards say so, with what they replace and how', (await text(p, `${card('b1_2_A-row-your-a-day-row')} .chip`)) === 'SWAPPED'
      && (await text(p, `${card('b1_2_A-row-your-a-day-row')} .ex-prog`)).startsWith(`In place of ${rowName}. One arm at a time, chest down on the bench`));
    ok("and the day reminds you about the rack's safeties", (await text(p, '#tab-today .card')).includes("set the rack's safeties") && (await text(p, '.swaphint button')) === 'Back to the plan');
    ok('barbell lifts keep their loads (squat 310)', (await sug(p, 2, 'A-paused-squat')) === 310);
    let h = await hs(2, 'A-row-your-a-day-row');
    ok('kettlebell row starts on the 80 lb bell', h.w === 80 && h.note === 'start: 80 lb kettlebell', JSON.stringify(h));
    ok('calf raise starts on the 50, lateral raise on 10 lb plates', (await hs(2, 'A-calf-raise')).w === 50 && (await hs(2, 'A-lateral-raise')).w === 10);
    ok('Nordic curl is bodyweight, with no added-weight column', (await hs(2, 'A-seated-hamstring-curl')).w === 'BW' && (await text(p, `${card('b1_2_A-seated-hamstring-curl')} thead`)).toLowerCase().startsWith('weight'));
    for(let i = 0; i < 3; i++){
      await fill(p, 'b1_2_A-row-your-a-day-row', i, 'r', 10); await fill(p, 'b1_2_A-row-your-a-day-row', i, 'p', 7);
      await fill(p, 'b1_2_A-calf-raise', i, 'r', 10); await fill(p, 'b1_2_A-calf-raise', i, 'p', 7.5);
      await fill(p, 'b1_2_A-lateral-raise', i, 'r', [10,10,9][i]); await fill(p, 'b1_2_A-lateral-raise', i, 'p', 9);
      await fill(p, 'b1_2_A-seated-hamstring-curl', i, 'r', 8); await fill(p, 'b1_2_A-seated-hamstring-curl', i, 'p', 8);
    }
    await p.waitForTimeout(350);
    ok('reps typed under a ghosted bell keep its weight (80)', (await p.evaluate(() => STATE.logs['b1_2_A-row-your-a-day-row'].sets.map(s => s.w).join())) === '80,80,80');
    ok('a bodyweight set keeps no weight', (await p.evaluate(() => STATE.logs['b1_2_A-seated-hamstring-curl'].sets.every(s => s.w == null))));
    ok('swapped exercises count toward the day (4/6)', (await text(p, '#dayFrac')) === '4/6 logged');

    await p.evaluate(() => { b1SetWeek(3); b1HomeDay(true); });
    h = await hs(3, 'A-row-your-a-day-row');
    ok('week 3: the row was 10s on the heaviest bell -> slower lowering', h.w === 80 && h.note === 'every set hit 10 in wk 2 — slow the lowering to 3 s', JSON.stringify(h));
    h = await hs(3, 'A-calf-raise');
    ok('calf raise: 10s on the 50 -> the 80 lb bell', h.w === 80 && h.note === 'every set hit 10 in wk 2 — the 80 lb bell', JSON.stringify(h));
    h = await hs(3, 'A-lateral-raise');
    ok('lateral raise: a set short of 10 -> same plates, add reps', h.w === 10 && h.note === 'same as wk 2 — add reps (top 10)', JSON.stringify(h));
    ok('Nordic curl: 8s -> add reps', (await hs(3, 'A-seated-hamstring-curl')).note === 'same as wk 2 — add reps (top 10)');
    ok("the card shows week 2's kettlebell sets", (await text(p, `${card('b1_3_A-row-your-a-day-row')} .lastwk`)).toLowerCase().startsWith('wk 2 80 × 10, 10, 10'));
    await pick('b1_3_A-row-your-a-day-row', '');
    ok('one card back to the plan leaves the others swapped', (await names()) === `Paused squat|Close-grip bench|${rowName}|Nordic hamstring curl|Single-leg calf raise|Plate lateral raise`);
    h = await hs(3, 'A-row-your-a-day-row');
    ok("the planned row skips week 2's swapped session: it follows week 1 (180)", h.w === 180 && h.note.startsWith('wk 1: 170 × 12, 12, 11'), JSON.stringify(h));
    ok('and its card shows week 1, not week 2', (await text(p, `${card('b1_3_A-row-your-a-day-row')} .lastwk`)).toLowerCase().startsWith('wk 1 170'));
    await p.evaluate(() => b1HomeDay(false));
    ok('lateral raise as planned: 30 from week 1', (await hs(3, 'A-lateral-raise')).w === 30);

    await p.evaluate(() => { b1SetWeek(2); b1SetDay('D'); });
    await pick('b1_2_D-lateral-raise', 'Plate lateral raise');
    h = await hs(2, 'D-lateral-raise');
    ok("Thursday's plate lateral raise follows Monday's", h.w === 10 && h.note === 'same as Day A — add reps (top 10)', JSON.stringify(h));
    ok("Thursday's quad accessory offers the sissy squat as its home pick", (await menu('b1_2_D-quad-accessory-your-d-day').locator('option').allTextContents()).includes('Sissy squat · home pick'));
    for(let i = 0; i < 3; i++){ await fill(p, 'b1_2_D-lateral-raise', i, 'r', 10); await fill(p, 'b1_2_D-lateral-raise', i, 'p', 7); }
    await p.waitForTimeout(100);
    ok("a later day doesn't feed an earlier one: Monday still starts on 10 lb plates", (await hs(2, 'A-lateral-raise')).note === 'start: 10 lb plates');

    await p.evaluate(() => b1SetDay('A'));
    await pick('b1_2_A-row-your-a-day-row', '');
    ok('putting a logged card back to the plan says what it does, with Undo', (await text(p, '#undoToast')).startsWith(`Logged sets now count as ${rowName}`));
    await p.locator('#undoToast button').click(); await p.waitForTimeout(100);
    ok('Undo puts the kettlebell row back', (await p.evaluate(() => b1Swap(2, b1Row(2, 'A-row-your-a-day-row')))) === 'Kettlebell row' && (await names()).includes('Kettlebell row'));
    await p.waitForTimeout(350); await p.reload(); await p.waitForTimeout(150);
    await p.evaluate(() => { b1SetWeek(2); b1SetDay('A'); });
    ok('swaps stay after a reload', (await names()).includes('Kettlebell row') && (await menu('b1_2_A-row-your-a-day-row').inputValue()) === 'Kettlebell row');

    // Romanian deadlifts in place of hip thrusts
    await p.evaluate(() => b1SetDay('B'));
    const press = await menu('b1_2_B-low-incline-bench-15').locator('option').allTextContents();
    ok('a menu never offers the planned exercise under another name', press[0] === 'Low incline bench (15°) · planned' && !press.slice(1).some(o => o.startsWith('Low incline bench')), press.join(' / '));
    const ht3 = await hs(3, 'B-hip-thrust');
    await pick('b1_2_B-hip-thrust', 'Romanian deadlift');
    ok('hip thrust -> Romanian deadlift, in place', (await names()).split('|')[3] === 'Romanian deadlift' && (await text(p, `${card('b1_2_B-hip-thrust')} .ex-prog`)).startsWith('In place of Hip thrust. Hinge until the hamstrings stop you'));
    ok('never done: it asks for a weight at the RPE', (await text(p, `${card('b1_2_B-hip-thrust')} .suggest`)).startsWith('Pick a weight that lands in the range at RPE'));
    for(let i = 0; i < 3; i++){ await fill(p, 'b1_2_B-hip-thrust', i, 'w', 185); await fill(p, 'b1_2_B-hip-thrust', i, 'r', 10); await fill(p, 'b1_2_B-hip-thrust', i, 'p', 7); }
    await p.waitForTimeout(100);
    await p.evaluate(() => b1SetDay('C'));
    await pick('b1_2_C-hip-thrust', 'Romanian deadlift');
    h = await hs(2, 'C-hip-thrust');
    ok("Friday's RDL moves on from Tuesday's (185 × 10 at RPE 7)", h.w > 185 && h.note.includes('Day B'), JSON.stringify(h));
    ok("the hip thrust's own progression skips the RDL session", JSON.stringify(await hs(3, 'B-hip-thrust')) === JSON.stringify(ht3), JSON.stringify(ht3));

    // a main lift swapped: no warm-up or e1RM, and the squat's e1RM ignores it
    await p.evaluate(() => b1SetDay('A'));
    const E3 = await p.evaluate(() => b1LiftE1rm('sq', 'A', 3).E);
    await pick('b1_2_A-paused-squat', 'Front squat');
    ok('the front squat asks for a weight, with no warm-up', (await text(p, `${card('b1_2_A-paused-squat')} .suggest`)).startsWith('Pick a weight') && !(await text(p, card('b1_2_A-paused-squat'))).toLowerCase().includes('warm-up'));
    for(let i = 0; i < 4; i++){ await fill(p, 'b1_2_A-paused-squat', i, 'w', 225); await fill(p, 'b1_2_A-paused-squat', i, 'r', 8); await fill(p, 'b1_2_A-paused-squat', i, 'p', 7); }
    await p.waitForTimeout(100);
    ok("the squat's e1RM for week 3 ignores the front squat", (await p.evaluate(() => b1LiftE1rm('sq', 'A', 3).E)) === E3);
    ok('no e1RM on the swapped card', !(await text(p, card('b1_2_A-paused-squat'))).includes('e1RM'));
    await p.evaluate(() => { BS().swaps['5_A-paused-squat'] = BS().swaps['6_A-paused-squat'] = 'Front squat'; STATE.logs['b1_5_A-paused-squat'] = {sets:[1,2,3,4].map(() => ({w:245, r:6, p:8})), n:4}; });
    h = await hs(6, 'A-paused-squat');
    ok("the lighter week drops a swapped main lift as the plan does (245 × 0.70/0.79 -> 215)", h.w === 215 && h.note === "lighter week · 89% of wk 5's 245", JSON.stringify(h));
    await p.evaluate(() => { BS().swaps['5_A-calf-raise'] = BS().swaps['6_A-calf-raise'] = 'Single-leg calf raise'; STATE.logs['b1_5_A-calf-raise'] = {sets:[1,2,3].map(() => ({w:80, r:10, p:8})), n:3}; });
    h = await hs(6, 'A-calf-raise');
    ok("and holds an accessory's weight (week 5's bell)", h.w === 80 && h.note === "lighter week · wk 5's weight", JSON.stringify(h));
    await p.evaluate(() => jumpTo('settings'));
    const st = (await p.locator('#tab-settings').textContent()).replace(/\s+/g, ' ');
    ok('Settings lists the home swaps', st.includes('At your home gym') && st.includes('Kettlebell row. One arm at a time') && !st.includes('Barbell Bulgarian split squat'));
    await p.context().close();

    // a block 1 Home day from before the menus becomes swaps; block 2 starts from it
    p = await open('2027-01-25', {program:'b1', logs:{'b1_5_A-row-your-a-day-row': S(80, [10,10,10], 7.5), 'b1_4_A-row-your-a-day-row': S(175, [10,10,10], 8)},
      b1:{startDate:'2026-12-14', e1rm:{}, e1rmFrom:{}, trainDays:[1,2,4,5], dayOrder:['A','B','D','C'], week:6, day:'C', home:{'5_A':true}}});
    ok('block 2 opens', (await p.locator('#headerTitle').textContent()) === 'Jan–Mar Block');
    ok("block 1's Home day became its rows' home picks", (await p.evaluate(() => JSON.stringify([STATE.b1.swaps['5_A-row-your-a-day-row'], STATE.b1.swaps['5_A-lateral-raise'], 'home' in STATE.b1]))) === '["Kettlebell row","Plate lateral raise",false]');
    let g2 = await hs(1, 'A-row-your-a-day-row');
    ok("block 2's planned row skips block 1's swapped week 5: week 4's 175 × 10 at RPE 8, moved to 8–10 at RPE 8–9 (180)", g2.w === 180 && g2.note === 'from block 1 wk 4, moved to 8–10 reps', JSON.stringify(g2));
    await p.evaluate(() => b1HomeDay(true));
    g2 = await hs(1, 'A-row-your-a-day-row');
    ok("its kettlebell row follows block 1's", g2.w === 80 && g2.note === 'every set hit 10 in block 1 wk 5 — slow the lowering to 3 s', JSON.stringify(g2));
    ok('with its sets on the card', (await text(p, card('b2_1_A-row-your-a-day-row') + ' .lastwk')).toLowerCase().startsWith('blk 1 · wk 5 80'));
    await p.evaluate(() => { STATE.logs['b2_1_B-romanian-deadlift'] = {sets:[1,2,3].map(() => ({w:185, r:10, p:7})), n:3}; b1SetSwap(1, 'C-hip-thrust', 'Romanian deadlift'); });
    g2 = await hs(1, 'C-hip-thrust');
    ok("Friday's RDL in place of hip thrusts follows Tuesday's planned RDL", g2.w > 185 && g2.note.includes('Day B'), JSON.stringify(g2));
    await p.evaluate(() => { b1SetDay('D'); b1HomeDay(true); });
    ok('the barbell split squat, never done, asks for a weight', (await hs(1, 'D-bulgarian-split-squat')) === null
      && (await text(p, card('b2_1_D-bulgarian-split-squat') + ' .suggest')).startsWith('Pick a weight that lands in the range at RPE 8–9'));
    await p.context().close();
  }

  ok('no script errors', errs.length === 0, errs.join(' | '));
  await browser.close();
  server.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  if(fail){ console.log('\nFailures:\n  ' + fails.join('\n  ')); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
