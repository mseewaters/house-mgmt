# Christmas on the clock

Add seasonal decorations to the live clock screen, starting with Christmas. **Goal: live on the living room tablet before December 24.**

Build it so later seasons are new config entries plus art, with no layout changes.

## What it looks like

See `mockups/christmas-day.png`, `christmas-night.png` and `christmas-all-caught-up.png`.

- A pine garland with bows, ornaments and lights across the top of the left side. Night uses a version with glowing bulbs.
- A Santa hat sitting on top of every face, pets too. Overdue badges draw above the hat, so they always show.
- A countdown under the date: "4 sleeps until Christmas", then "1 sleep until Christmas", then "Merry Christmas!" on the 25th, then nothing
- Light snow and a holly sprig in the weather panel
- Daytime weather panel turns pine green (`#3a5a47`). Night keeps the walnut panel.
- Countdown color: cranberry `#a12236` by day, gold `#e2be6a` at night

**Rules**
- The layout, sizes and the claret overdue badge never change.
- If the "Can't update tasks" or "Can't update weather" notice is showing, hide the countdown so the notice can take its spot.

## Files

| File | Use |
|---|---|
| `assets/seasons/seasons.js` | Season config, `resolveSeason()` and `countdownText()`. Pure functions. |
| `assets/seasons/seasons.test.js` | Tests for both functions (Vitest; adapt to the project's runner) |
| `assets/seasons/christmas/*.svg` | Garland (day and night), Santa hat, holly, snow |
| `assets/ClockScreen.vue` | Reference only: the original clock handoff component with seasons added. Look for `season` and the `/* Seasons */` CSS block. |

**The live clock has changed since the original handoff.** It now has walnut night colors and light sage weather labels. Add seasons to the **live** component and do not replace it with this reference file.

## Steps

Strict TDD, one step at a time. Stop after each step and wait for Marjorie.

1. **Logic.** Add `seasons.js` and its tests. All the tests should pass as provided.
2. **Clock.** Pass `season` and `countdown` into the clock screen, worked out from the tablet's local date. Recheck them when the date changes, using the same tick as the clock.
   - Add the decoration layer from the reference component: border image, `68px` top padding on the left side while a season is active, the countdown line, the hats, and the panel snow and holly.
   - Sizes are in design pixels and scale with `--u`, the same as the rest of the clock.
   - Decorations are `<img>` with empty `alt` and `pointer-events: none`.
3. **Check.** Compare with the mockups in day and night, with some overdue, with none overdue, and with a notice showing. Nothing may overlap.
4. **Deploy** and check it on the living room tablet.

## The setting

In `seasons.js`, `seasonSetting` is:
- `'auto'` (the default): follows the dates
- `'off'`: no decorations
- a season id, such as `'christmas'`: always shows that season. Useful for testing in July.

Move it into the existing app config if the project has one. Do not build a settings screen yet.

## Questions for Marjorie, but don't wait on them for the deadline

- Christmas runs December 1 to 31 and the countdown stops after the 25th. Should decorations stay through New Year's Day?
- Should the kitchen app get the hats too, once its redesign is built?

## Adding a season later

Add an entry to `seasons` with `dates`, an optional `countdown`, `colors`, and `art` for the four slots: border, corner, background and hat. Any slot can be left out. For a range that crosses New Year, write it as `from: '12-28', to: '01-02'`. This already works.
