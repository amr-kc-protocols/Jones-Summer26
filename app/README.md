# Hypertrophy II — Full Body

An installable PWA training log that holds three programs. Settings → Program switches between them, and each keeps its own logs, schedule, week, runs and completion ticks.

- **Hypertrophy II (10 weeks).** Barbell Medicine's Hypertrophy II, reorganized into a 4-day full-body A/B/C/D rotation.
- **Dec–Jan Block (6 weeks, Dec 14 – Jan 22).** From the "Training block Dec 14 – Jan 22" spreadsheet. It's the default program. Week 1 ran as written, a strength week; weeks 2–6 were rewritten for hypertrophy (below).
- **Jan–Mar Block (6 weeks, Jan 25 – Mar 5).** From the "Training block Jan 25 – Mar 5" spreadsheet: the hypertrophy block that follows it. The app moves on to it by itself on its first day (see below).

## The Dec–Jan block

The block runs on Mon A, Tue B, Thu D and Fri C, and both the days and which session falls on each can be changed in Settings.

From week 2 it is built for muscle: main lifts at 4–8 reps and RPE 7–9 in the same waves as the Jan–Mar block, compressed into five weeks (8s, 8s, 7s, 6s hardest, then a lighter week 6 with no singles); the Tuesday paused deadlift stays at RPE 6–7. Accessories run 8–10 reps at RPE 8–9, then 9 in weeks 4–5. Monday's bodyweight trunk work becomes a second seated hamstring curl, and hip thrusts run Tuesday and Friday, with set-up cues that keep the low back out of them. Reps top out at 8 on squat, bench and deadlift patterns and 10 elsewhere.

- **Main lifts** use the sheet's percentage of the lift's estimated max, rounded to 5 lb. The five starting maxes are in Settings and set week 1. After that, each lift on each day follows that day's session the week before: every set is read against what was planned, and the RPE chart turns RPE under the target or extra reps into a higher max, and RPE over the target or missed reps into a lower one. Within half a point of the RPE range with every rep done is on target, and so is every rep done with no RPE. One session moves the max at most 5%. The card says why (for example "wk 1 went better than planned · sheet 310"), and Settings shows the max each lift's next session will use. Typing a new max restarts that lift from it in the current week.
- **Weighted pull-ups** follow the sheet's added weight, held 5 lb back after a session short on reps or 1+ RPE over, and moved 5 lb up after one 1+ RPE under.
- **Accessories marked "↑ if earned"** suggest next week's weight from reps and RPE: every set at the top of the range adds 5 lb, or 10 lb from 100 lb up when every set was 1+ RPE under the target; at the top of the range but 1+ RPE over is the same weight; the first set, or two sets, under the range drops about 5%; anything else keeps the weight and adds reps. Hypertrophy II's rep-range work uses the same rule, with its "RPE can go up to" ceiling. "Wk 5 load" reuses week 5's weight. When the rep range changes from one week to the next (week 1's 8–12 and 12–20 to week 2's 8–10), the last logged sets are moved across instead, as "Last block" rows are (see the Jan–Mar block): 170 × 12 becomes 185 for 8–10. Rows the sheet calls "your A-day row", "your C-day curl" and so on use the Hypertrophy II exercise picks.
- **"Set this wk"** (week 1 of the lateral raises, lat pulldown and overhead triceps extension) has no planned weight: pick one that lands in the range. Later weeks build from what you log. Thursday's lateral raise starts from Monday's weight when Thursday has nothing of its own.
- **Logging:** an empty weight cell shows the weight it will take, from the set above or else the suggestion. Typing reps or RPE under it keeps that weight, so a set logged without typing the weight still counts. Sets logged that way before this existed are read at the weight they showed.
- **The first set of a main lift** shows the sheet's rule: 1+ RPE under target, add 5–10 lb (5 on presses); 1+ over, drop about 5%.
- **Christmas and New Year's Day** fall on Fridays. On the day, the app says to move Day C to the weekend. On the Saturday or Sunday it opens Day C, unless it's already logged.
- **Week 6** is lighter, with no singles. The Stats tab shows the max each lift's logged sessions leave it at, which is where the Jan–Mar block starts.
- **How to run it** and **Why it's built this way** are in Settings, word for word from the sheet, with its study citations and journals.
- **Runs** are logged per program. The block sets no weekly minutes target, so the Run and Done tabs show minutes logged.

Logs from before the block load unchanged. Block logs are stored under `b1_`-prefixed keys beside them.

## The Jan–Mar block

Block 2 is built for muscle: main lifts at 4–8 reps and RPE 7–9, accessories at 8–10 reps (6–8 on the RDL and Bulgarian split squat) at RPE 8–9, rising to 9 in weeks 3–5, which also add a set to lateral raises, calf raises, leg extensions, split squats and Friday's hip thrust. Hip thrusts run Tuesday and Friday on top of the RDL and deadlift. Week 6 is lighter. Reps top out at 8 on squat, bench and deadlift patterns and 10 everywhere else. It uses the same days, and everything in the Dec–Jan section above (progression from reps and RPE, Fill, ghosted weights, the first-set hint) works the same way.

- **It starts the Monday after block 1's week 6** (Jan 25), and moves with block 1's start date until it has one of its own. On that day the app switches to it once and says so, with Undo; Settings → Program goes back at any time, and the app doesn't switch again. Before then, block 1's "All 6 weeks complete" line links to it. The first time it opens, it takes block 1's lifting days.
- **Main-lift maxes start where block 1 left them:** the max its logged sessions ended on, averaged over the days it was trained, else a number typed for it in block 1, else the sheet. Settings says which, and week 1's cards say "e1RM from block 1". Typing a number overrides it, for block 2 only.
- **"Last block"** rows start from block 1's last logged week of the same exercise (the same day first; week 6 only if nothing else was logged). "Your quad pick" follows block 1's D-day quad slot, and the lat pulldown block 1's "Lat pulldown (or chest-supported row)". The sets at the working weight become reps to failure (reps + 10 − RPE), and Epley's formula moves the weight to block 2's 8–10 reps at RPE 8–9: 175 × 12, 12, 11 at RPE 8–9 becomes 185, and 30 × 20 at RPE 9 becomes 35. Past 10 reps that's only an estimate, so the change is held to −20%/+30%; the double progression corrects it from week 2. The card shows block 1's sets ("blk 1 · wk 5"). With nothing logged, block 1's planned weight is moved the same way, and a row block 1 never gave a weight asks you to pick one.
- **Block 2 logs** are stored under `b2_` keys, and its runs and Done ticks are its own.

## At your home gym

Both blocks have home options for a barbell, squat rack, incline bench, pull-up bar, and 50 and 80 lb kettlebells. Each sheet's week tabs have an "At home" column (block 1 from week 2), and its Setup tab an "At your home gym" section with the rules and each exercise's how-to. The app shows the same text under Settings.

- **The switch:** a day's card has Gym | Home. Home swaps the machine and cable work for the home exercise, with the same sets, reps and RPE: kettlebell row for the rows, chin-up for the lat pulldown, Nordic curl for the hamstring curl, single-leg calf raise, plate lateral raise and reverse fly, barbell curl, kettlebell overhead triceps extension, hanging knee raise, sissy squat for the quad accessory and leg extension, and a barbell Bulgarian split squat for the dumbbell one. The barbell lifts, hip thrusts and weighted pull-ups stay the same, loads included. The card under the switch reminds you to set the rack's safeties.
- **Progression:** a home exercise moves on from the last time it was done at home (earlier days this week, then earlier weeks, then block 1's home sessions), never from the gym version, and the gym version skips home sessions. Barbell exercises step by weight like any accessory. Kettlebells step from the 50 to the 80 lb bell, then to a harder rep (a slower lowering, a pause). Plates add 2.5 lb a hand. Bodyweight work adds reps, then 5 lb in a backpack (chin-ups), a 10 lb plate (sissy squats) or a harder version. The lighter week holds the weight. `HOME_KIT` in `index.html` holds each exercise's bells, start and next step.
- **Logs:** a home session's sets go under the same keys as the gym's, so they count toward the day and the Done tab. Switching a logged day between Gym and Home says what it does and offers Undo.

## Tests

```sh
node app/test.mjs      # no dependencies
node app/test-ui.mjs   # needs Playwright and its Chromium
```

`test.mjs` checks each block baked into `index.html` against its spreadsheet: `block-fixture.json` and `block2-fixture.json` hold every cell of the two sheets as they state them, load formulas included. It evaluates each formula as Excel would and compares the result with the app's load. It also checks the sets × reps, RPE, notes, home swap and set count of every row (149 and 156), the maxes, the Setup sheets' text (the home section included), that every home exercise has its how-to and a way to move on in `HOME_KIT`, that no main lift swaps at home, and the rep caps (block 1 from week 2, all of block 2).

`test-ui.mjs` drives the page in headless Chromium on fixed dates. It covers loads, Fill, the first-set hint, progression from reps and RPE (main lifts, pull-ups, accessories and Hypertrophy II rep ranges, including the 5% cap and a max typed in Settings), weights kept from the ghosted cell, 16 px fields, last week's sets, the day counter, holiday moves, week 1's rep ranges moved to week 2's, the lighter week 6 and the maxes it hands on, the Done tab, and a Hypertrophy II save from before the block. For block 2 it covers the switch on Jan 25 and Undo, maxes from where block 1's sessions left each lift, "Last block" weights moved to the new rep range (by exercise, slot and block 1's name), separate logs and Done ticks, week 2 progression, Settings, a fresh install, nothing logged in block 1, and a later block 1 start date pushing block 2 back. At home it covers the switch and its Undo, the swapped cards, home starts, bell, plate and bodyweight steps, gym progression skipping home sessions, same-week order, the lighter week, Settings, and block 2 starting from block 1's home sessions. It serves the page from a local HTTP server, as GitHub Pages does, with the service worker blocked.
