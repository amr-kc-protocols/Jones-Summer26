/* Drives index.html in headless Chromium on fixed dates and checks how the
   Dec–Jan block behaves: loads, progression, the first-set RPE hint, holiday
   moves, week 6 maxes, the Done tab, and that a Hypertrophy II save from
   before the block still loads with its data.

   Run with:  node app/test-ui.mjs      # needs Playwright and its Chromium

   test.mjs checks the block's numbers against the spreadsheet itself.     */

import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const PAGE = 'file://' + join(dirname(fileURLToPath(import.meta.url)), 'index.html');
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
    const ctx = await browser.newContext({viewport:{width:390, height:844}});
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
    [3, 'B-paused-deadlift-below-knee', 400], [4, 'C-low-incline-bench', 230], [5, 'C-deadlift-top-set', 450],
    [5, 'C-deadlift-back-offs', 420], [6, 'A-paused-squat-single', 405], [1, 'A-row-your-a-day-row', 170],
    [1, 'B-hip-thrust', 425], [1, 'D-weighted-pull-up', 40], [1, 'A-trunk-bodyweight', 'BW'],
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
  ok('every set at the top of the range earns +5 next week', (await sug(p, 2, 'A-row-your-a-day-row')) === 175);
  ok('short of the top keeps the weight', (await sug(p, 2, 'A-calf-raise')) === 400);
  ok('"Wk 5 load" carries the earned weight forward', (await sug(p, 6, 'A-row-your-a-day-row')) === 175);
  console.log('\nNew exercises with no set weight in week 1');
  const lat = 'b1_1_A-lateral-raise';
  ok('week 1 lateral raise has no planned load', (await sug(p, 1, 'A-lateral-raise')) === null);
  ok('and its card says so', (await text(p, '#tab-today .card:has([data-setswrap="b1_1_A-lateral-raise"]) .suggest')).startsWith('No set weight this week'));
  ok('its sets are 3 × 12–20', await p.locator(`table.sets[data-logkey="${lat}"] tbody tr`).count() === 3);
  for(let i = 0; i < 3; i++){ await fill(p, lat, i, 'w', 25); await fill(p, lat, i, 'r', 20); }
  await p.waitForTimeout(350);
  ok("Thursday's lateral raise starts from Monday's weight", (await sug(p, 1, 'D-lateral-raise')) === 25);
  ok('every set at 20 earns +5 in week 2', (await sug(p, 2, 'A-lateral-raise')) === 30);
  ok("week 2 Thursday, with week 1 Thursday unlogged, follows Monday's target", (await sug(p, 2, 'D-lateral-raise')) === 30);
  ok('an unlogged new exercise in week 2 says to log it once', (await sug(p, 2, 'B-lat-pulldown-or-chest-supported-row')) === null);
  ok('C-day triceps is the overhead cable extension', (await p.evaluate(() => b1Name(b1Row(1, 'C-overhead-cable-triceps-extension')))) === 'Overhead cable triceps extension');
  ok('the row uses the Hypertrophy II pick', (await p.evaluate(() => b1Name(b1Row(1, 'A-row-your-a-day-row')))) === 'Seated Row');
  await p.evaluate(() => b1SetWeek(2));
  ok("week 2's row card shows week 1's sets", (await text(p, '#tab-today .card:has([data-setswrap="b1_2_A-row-your-a-day-row"]) .lastwk')).toLowerCase().startsWith('wk 1 170 × 12, 12, 12'));
  ok('a bodyweight row shows reps only', (await p.locator('#tab-today .card:has([data-setswrap="b1_2_A-trunk-bodyweight"]) .lastwk').count()) === 0);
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
  const single = 'b1_6_A-paused-squat-single';
  await fill(p, single, 0, 'w', 405); await fill(p, single, 0, 'r', 1); await fill(p, single, 0, 'p', 8);
  await p.waitForTimeout(350);
  await p.evaluate(() => jumpTo('progress'));
  ok('a single at RPE 8 gives the next e1RM (÷ 0.92)', (await text(p, '#tab-progress .card:nth-child(2)')).includes('405 @ RPE 8 439'));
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

  ok('no script errors', errs.length === 0, errs.join(' | '));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  if(fail){ console.log('\nFailures:\n  ' + fails.join('\n  ')); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
