# House app refresh

Two jobs in house-mgmt, for the kitchen Fire 10 tablet:

1. **Task logic:** find and fix a bug in how uncompleted tasks are handled, and support tasks that repeat every few weeks or months, one-time tasks, and House tasks that belong to no one person.
2. **New look:** replace the main app's UI to match the house colors and the new clock.

The family lost its blackboard in the renovation, so those jobs are moving into this app. They include things like flea treatments and dog baths. Expect more tasks per person than today's two or three.

## What is in this folder

| File | Use |
|---|---|
| `mockups/activities-busy-day.png` | Main target. The extra tasks are examples. |
| `mockups/activities-today.png` | The same screen with only a few tasks |
| `mockups/add-task.png` | Add task form |
| `mockups/admin-*.png` | Both Admin tabs |
| `assets/ActivitiesScreen.vue` | Whole Activities screen. Start here. |
| `assets/*.vue` | The parts it uses |
| `assets/house-theme.css` | Colors, sizes, shared buttons, and the Admin tab and table styles |

The components take props and emit events. They do no fetching and use no store. They were built with Vue 3 and Vite and checked in Chrome at 1280 x 752, 1280 x 800 and 1920 x 1200. They have not run on a Fire tablet or inside this repo.

`FamilyIcon.vue` and `WeatherIcon.vue` are the same files as in the clock handoff. If they are already in the repo, use those and do not add copies.

## How to work

- Read `Best-practices.md` first and follow the existing project structure.
- Strict TDD: failing test, minimal code, refactor.
- One step at a time. End each step by saying how to verify it, then wait for Marjorie.
- Modify the existing code. It does not have to keep the old layout.
- If the repo contradicts this document, say so before working around it.
- The clock is live in production and reads the same tasks. Do not break it.

---

# Part 1: Task logic

## Step 1: Review the task logic. No code changes.

Marjorie reports a bug in how non-completed items are dealt with. She has not described the symptoms in detail, so **do not guess**. Ask her what she sees, then trace the code.

Report back, with file paths:

1. **How it works today.** From a recurring task being defined, to the daily Lambda generating it, to it being completed or not, to the next day. Include the DynamoDB keys.
2. **What happens to a task nobody completes**, at each point: when its time of day passes, at midnight, on the next daily run, and a week later.
3. **The bug:** the cause, and a failing test that reproduces it.
4. **How "overdue" is decided**, and whether the kitchen app and the clock use the same code.
5. **What the model cannot do** out of the needs in Step 2.
6. **Your recommended fix**, with any data migration, and at least one alternative.

Places worth checking. These are suspects, not findings:

- UTC versus local dates. Timestamps are UTC, so after 7 or 8 PM in New Jersey the UTC date is already tomorrow.
- The daily Lambda running twice, or being retried, and creating duplicates.
- The daily Lambda missing a day.
- Uncompleted tasks being overwritten, deleted, duplicated, or left behind where no query finds them.
- Old uncompleted tasks still counting as overdue.
- Completion stored on the recurring definition instead of on that day's task.

**Stop here and wait for Marjorie to choose an approach.**

## Step 2: Agree the rules

This is a proposal to react to. Improve it based on what Step 1 finds. Marjorie has approved the design but **not these rules**, so confirm them with her before building.

Keep two things separate: the **definition** ("Bath, Layla, every 6 weeks") and the **occurrence** (the one due on a given date).

| Kind | If it is not done | Next one |
|---|---|---|
| **Daily** (pills, dinner) | Overdue once its time of day passes. At the end of the day it is recorded as missed and leaves the screen. | A fresh one the next day |
| **Weekly, monthly, or every N days, weeks or months** (flea treatment, bath) | Stays on the screen as overdue, with a note such as "3 days late", until it is done. Never more than one open at a time. | See question 1 |
| **Once** (buy light bulbs) | Stays until it is done | None |

**Safety:** a missed pill must never carry over to the next day beside that day's pill. It could look like two doses are due.

Ask Marjorie:

1. For longer repeats, does the next date count from **when it was done** or from **the original schedule**? Suggested: from when it was done, which suits baths. Flea treatment may need a fixed date, so consider a per-task choice.
2. Should longer repeats appear only on the due date, or a few days early? Suggested: on the due date.
3. When does a day end? Suggested: midnight local time.
4. Do House tasks with no due date ever become overdue? Suggested: no. Repeating House tasks do.
5. Should overdue House tasks appear on the clock? Suggested: not in this version.

## Step 3: Build the task logic

Fix the bug first, as its own change, starting from the failing test in Step 1. Then add the new abilities:

- Repeat rules: once, or every N days, weeks or months. Existing daily tasks keep working.
- `anytime` as a time of day, beside morning, afternoon and evening
- House as an owner
- An endpoint to create tasks, validated with Pydantic, that accepts several people at once and makes a separate task for each
- "Days late" calculated on the server

Tests to include, adjusted to the agreed rules:

| Case | Expected |
|---|---|
| Daily task missed yesterday | One open today, not two. Yesterday is recorded as missed. |
| Bath due Friday, now Monday | One open, overdue, "3 days late" |
| That bath is done on Monday | No longer shown as open. Next date follows question 1. |
| Monthly, starting January 31 | Runs on the last day of shorter months, then returns to the 31st |
| Daily Lambda runs twice | No duplicates |
| Daily Lambda misses a day | The next run recovers |
| 9 PM Eastern | Still counts as today, not tomorrow |
| Clocks change in March and November | No missing or doubled day |
| Marked done, then undone | Returns to its earlier state, with no extra next occurrence |
| Same task tapped on two tablets | One completion |
| Recurring task edited or deleted | History is kept, and future ones change |
| "Bath" for Layla and Lucy | Two separate tasks. Finishing one leaves the other. |
| Clock and kitchen, same moment | Same overdue count for each person |

If data must be migrated, make it repeatable, add a dry run, and back up the table first. Ask before running anything against production.

---

# Part 2: New look

## Step 4: Activities screen

Add the assets and render `ActivitiesScreen` with fixed data, then connect the store. The `Outfit` font was bundled with the clock (`@fontsource-variable/outfit`). Add it if it is missing.

**Data shape**

```js
members: [{ id: 'layla', name: 'Layla', icon: 'dog' }]
// icon: 'man' | 'woman' | 'dog' | 'cat'

tasksByMember: { layla: [{ id, title, period, status, note }] }
// period: 'anytime' | 'morning' | 'afternoon' | 'evening'
// status: 'open' | 'overdue' | 'done'
// note:   optional, e.g. '3 days late'
```

**Members**
- Order: Bob, Marjorie, Layla, Lucy, Sadie, the same as the clock. Show active members only.
- Pets can use the existing pet type for their icon. People have no such field, so add one. Do not work it out from the name.
- Icon colors depend on the ids `bob`, `marjorie`, `layla`, `lucy` and `sadie`. Map the app's own ids to these. Anyone else gets a default color.
- With six or more members the name moves under the face. This is built in.

**Behavior**
- Overdue tasks come first, then any time, morning, afternoon and evening.
- Done tasks collapse to "2 done". Tap to open the list, and tap a task to undo it.
- Columns scroll separately. About seven one-line tasks fit before scrolling.
- Show a tap right away. If the save fails, put it back and set `notice` to `Can't update tasks`.
- If loading fails, keep the last known tasks and show the same notice. Never show an empty list as if everything were done.
- House strip: overdue first, then open, then done today. It scrolls sideways.

**Weather panel:** reuse the clock's icon and description mapping. Do not write a second one.

Tests: grouping and order, badge count, collapse and undo, failed save, failed load, no tasks, six members.

Verify: compare with `mockups/activities-busy-day.png` and `activities-today.png`.

## Step 5: Add task form

`AddTaskDialog.vue` is finished. Connect it to the endpoint from Step 3. It emits:

```js
{ title: 'Bath', assignees: ['layla', 'lucy'], period: 'anytime', repeat: { unit: 'week', every: 6 } }
// House task:    assignees: ['house']
// One-time task: repeat: { unit: 'once', every: 0 }
```

- House cannot be combined with people. This is built in.
- While saving, pass `saving: true`. If it fails, keep the form open with its text and pass `error`.
- New tasks appear without a reload.
- If the agreed rules need a start date or a "count from" choice, add it in the same style. The form does not have one yet.
- On the tablet, check that the on-screen keyboard does not trap the person. The lower half must be reachable after the keyboard closes.

Verify: add a one-time House task, and a bath every 6 weeks for both dogs.

## Step 6: Admin

Restyle Family members and Recurring tasks with the classes in `house-theme.css`: `.subtabs`, `.table-wrap`, `.table`, `.who`, `.actions`, `.btn`, `.btn-small`, `.btn-soft`, `.btn-danger`.

- Keep the existing columns and features. The Recurring tasks mockup was drawn without seeing the real tab, so where they differ, **the real tab wins**.
- Add a column for how often each task repeats, and allow editing it.
- Use the same form for adding and editing tasks. For editing, pass the task as `initial` and set `submitLabel` to `Save`.
- Restyle the member form and any pop-ups to match.
- Ask before deleting, and say what will be deleted.

## Step 7: Meals

Colors, font and tabs only. Do not change its layout or behavior.

## Step 8: Try it on the tablet

1. Remove the old layout and any code only it used.
2. Deploy, then open it on the kitchen Fire 10.
3. Check for clipping, scrolling, easy tapping and the keyboard.
4. If the text is the wrong size, change `--type-scale` in `house-theme.css`. Try 0.95 or 1.05.
5. Complete a task and check that the living room clock updates.

## Done when

- [ ] The uncompleted-task bug has a test that failed before the fix and passes now
- [ ] Marjorie has approved the rules in Step 2
- [ ] A missed daily task never doubles up
- [ ] A bath can be set for every 6 weeks and stays visible until it is done
- [ ] The kitchen and the clock always agree on overdue counts
- [ ] Activities and Admin match the mockups, and Meals has the new colors
- [ ] All existing and new tests pass
- [ ] The old bright red and dark slate are gone

## Later, not now

- An Upcoming tab for future tasks and events
- A night theme for the kitchen tablet. Colors are already variables, so it can follow the clock's approach.
