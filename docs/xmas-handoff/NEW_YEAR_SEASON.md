# New Year on the clock

The second season. It uses the same slots and code path as Christmas (`CHRISTMAS_SEASON.md`). **Goal: live before December 27.**

## Dates
- Christmas: December 1 to 26. It ends at midnight going into the 27th, matching what Marjorie already set.
- New Year: December 27 to January 2, which crosses the year boundary. `resolveSeason` already handles that.

## What it looks like

See the New Year page on the clock canvas: https://claude.ai/artifact/3aDTpyMuQGJtRPBmncrUUD

| Slot | New Year |
|---|---|
| Top border | Fireworks and confetti. The night version has soft glows. |
| Face | Navy-and-gold party hat |
| Panel corner | Two clinking champagne glasses |
| Panel background | Light confetti |
| Countdown | "3 days until 2027", then "1 day until 2027", then "Happy New Year!" on January 1, then nothing |
| Colors | Day: midnight navy panel `#24324a`, navy countdown. Night: walnut panel unchanged, gold countdown `#e2be6a`. |

## What changed in the files

- `seasons/newyear/*.svg`: the new art
- `seasons/seasons.js`:
  - Christmas now ends on `12-26`.
  - A `newyear` entry is added.
  - Countdown text supports `{year}`.
  - Each season has `hatFit` (where its hat sits on a face) and `cornerWidth`, because the hats and corner art come in different shapes and sizes.
- `seasons/seasons.test.js`: tests for the hand-over at midnight on the 27th, the January 2 end, and the year in the countdown
- `ClockScreen.vue` (reference): hat position and corner width now come from the season through CSS variables. Christmas's values are the fallbacks.

## Steps

1. Update `seasons.js` and its tests. All the tests should pass.
2. Make the hat position and corner width come from the season config, as in the reference component.
3. Check both seasons: set `seasonSetting` to `'christmas'`, then `'newyear'`, in day and night, with and without overdue badges.
4. Set it back to `'auto'` and deploy.
