# Hypertrophy II — Full Body

An installable PWA training log that holds two programs. Settings → Program switches between them, and each keeps its own logs, schedule, week, runs and completion ticks.

- **Hypertrophy II (10 weeks).** Barbell Medicine's Hypertrophy II, reorganized into a 4-day full-body A/B/C/D rotation.
- **Dec–Jan Block (6 weeks, Dec 14 – Jan 22).** From the "Training block Dec 14 – Jan 22" spreadsheet. It's the default program.

## The Dec–Jan block

The block runs on Mon A, Tue B, Thu D and Fri C, and both the days and which session falls on each can be changed in Settings.

- **Main lifts** use the sheet's percentage of the lift's estimated max, rounded to 5 lb. The five starting maxes are in Settings and set week 1. After that, each lift on each day follows that day's session the week before: every set is read against what was planned, and the RPE chart turns RPE under the target or extra reps into a higher max, and RPE over the target or missed reps into a lower one. Within half a point of the RPE range with every rep done is on target, and so is every rep done with no RPE. One session moves the max at most 5%. The card says why (for example "wk 1 went better than planned · sheet 350"), and Settings shows the max each lift's next session will use. Typing a new max restarts that lift from it in the current week.
- **Weighted pull-ups** follow the sheet's added weight, held 5 lb back after a session short on reps or 1+ RPE over, and moved 5 lb up after one 1+ RPE under.
- **Accessories marked "↑ if earned"** suggest next week's weight from reps and RPE: every set at the top of the range adds 5 lb, or 10 lb from 100 lb up when every set was 1+ RPE under the target; at the top of the range but 1+ RPE over is the same weight; the first set, or two sets, under the range drops about 5%; anything else keeps the weight and adds reps. Hypertrophy II's rep-range work uses the same rule, with its "RPE can go up to" ceiling. "Wk 5 load" reuses week 5's weight. Rows the sheet calls "your A-day row", "your C-day curl" and so on use the Hypertrophy II exercise picks.
- **"Set this wk"** (week 1 of the lateral raises, lat pulldown and overhead triceps extension) has no planned weight: pick one that lands in the range. Later weeks build from what you log. Thursday's lateral raise starts from Monday's weight when Thursday has nothing of its own.
- **Logging:** an empty weight cell shows the weight it will take, from the set above or else the suggestion. Typing reps or RPE under it keeps that weight, so a set logged without typing the weight still counts. Sets logged that way before this existed are read at the weight they showed.
- **The first set of a main lift** shows the sheet's rule: 1+ RPE under target, add 5–10 lb (5 on presses); 1+ over, drop about 5%.
- **Christmas and New Year's Day** fall on Fridays. On the day, the app says to move Day C to the weekend. On the Saturday or Sunday it opens Day C, unless it's already logged.
- **Week 6 singles** at RPE 8 give the next block's maxes (single ÷ 0.92), on the Stats tab.
- **How to run it** and **Why it's built this way** are in Settings, word for word from the sheet, with its four study citations.
- **Runs** are logged per program. The block sets no weekly minutes target, so the Run and Done tabs show minutes logged.

Logs from before the block load unchanged. Block logs are stored under `b1_`-prefixed keys beside them.

## Tests

```sh
node app/test.mjs      # no dependencies
node app/test-ui.mjs   # needs Playwright and its Chromium
```

`test.mjs` checks the block baked into `index.html` against `block-fixture.json`, which holds every cell of the spreadsheet as it states it, load formulas included. It evaluates each formula as Excel would and compares the result with the app's load. It also checks the sets × reps, RPE, notes and set count of all 152 rows, the five maxes, and the Setup sheet's text.

`test-ui.mjs` drives the page in headless Chromium on fixed dates. It covers loads, Fill, the first-set hint, progression from reps and RPE (main lifts, pull-ups, accessories and Hypertrophy II rep ranges, including the 5% cap and a max typed in Settings), weights kept from the ghosted cell, 16 px fields, last week's sets, the day counter, holiday moves, week 6 maxes, the Done tab, and a Hypertrophy II save from before the block.
