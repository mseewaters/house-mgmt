# Clock screen refresh

Redesign the clock screen in house-mgmt, the one that runs on the living room Fire 10 tablet. It is read from across the room.

**Before:** day, time, date, today's weather, five-day forecast, overdue tasks box.
**After:** day, time, date, weather right now, and one icon per family member with an overdue badge.

Do not change the kitchen screen or the separate forecast screen.

## What is in this folder

| File | Use |
|---|---|
| `mockups/*.png` | The approved look at 1280 x 800. The numbers in them are examples. |
| `mockups/weather-icons.png` | All nine weather icons, day and night |
| `assets/ClockScreen.vue` | Finished layout. Takes props only: no fetching, timers or store. |
| `assets/FamilyIcon.vue` | Man, woman, dog and cat icons, drawn as inline SVG |
| `assets/WeatherIcon.vue` | Weather icons, drawn as inline SVG |
| `assets/clock-theme.css` | Colors, type sizes, day and night themes |

The components were built with Vue 3 and Vite and checked in Chrome at 960 x 600, 1280 x 752, 1280 x 800 and 1920 x 1200. They have not been run on a Fire tablet or inside this repo. Move them to wherever this project keeps components and adjust the imports. Do not redraw the icons or fetch an icon library.

## How to work

- Read `Best-practices.md` first and follow the existing project structure.
- Strict TDD: failing test, minimal code, refactor.
- Do one step at a time. Stop at the end of each step, say how to verify it, and wait for Marjorie.
- If the repo contradicts this document, say so before working around it.

## Step 0: Look before changing anything

Report back on these, with file paths. Write no code yet.

1. Which component renders the clock screen, and what uses it?
2. Does the weather data the frontend receives include the **current** temperature? The old screen showed only the high and low.
3. How often is the weather cache refreshed, and does the data carry a timestamp?
4. Does the payload include the OpenWeather condition `id` and `icon` code?
5. Are `sunrise` and `sunset` saved? (Not needed yet. See "Later".)
6. How is "overdue" decided today, and how is a task linked to a family member?
7. What frontend test setup exists?

If current temperature, condition `id` or `icon` is missing, propose the smallest backend change, with pytest tests, as its own step before Step 4.

## Step 1: Add the visual pieces

- Add the four asset files.
- Bundle the font so the tablet does not depend on Google: `npm i @fontsource-variable/outfit`, then `import '@fontsource-variable/outfit'` in the app entry.
- Render `ClockScreen` with fixed sample data.

Tests:
- All five members always render, in this order: Bob, Marjorie, Layla, Lucy, Sadie
- A badge shows only when `overdueCount > 0`, and 10 or more shows `9+`
- `weather: null` shows `--` and "No weather" without errors

Verify: compare with `mockups/day-some-overdue.png` at 1280 x 800.

## Step 2: Time, date and day/night

**Clock**
- Format: `Monday`, `12:06 PM`, `21 December`. No year, no leading zero on the hour.
- Use the tablet's local time. Update when the minute changes, and clear the timer on unmount.
- Read the current time on every tick instead of adding to a counter, so it recovers after the tablet sleeps.

**Day/night**

Put all settings in one config file:

```js
export const clockThemeConfig = {
  mode: 'fixed',       // 'fixed' now, 'sun' later
  dayStart: '06:00',   // local time, 24 hour
  nightStart: '18:00',
}
```

Write the decision as a pure function, `resolveTheme(now, config, sunTimes)`, returning `'day'` or `'night'`. Components never compare times themselves.

| Case | Expected |
|---|---|
| fixed, 05:59 | night |
| fixed, 06:00 | day |
| fixed, 17:59 | day |
| fixed, 18:00 | night |
| fixed, 00:00 | night |
| fixed, custom 07:30 and 21:15 | switches at exactly those times |
| `sun` mode with times supplied | day from sunrise up to sunset, otherwise night |
| `sun` mode with times missing | uses the fixed times |
| invalid time, or `dayStart` not before `nightStart` | logs a warning and uses 06:00 and 18:00 |

Verify: change `nightStart` to two minutes from now and watch it switch without a reload.

## Step 3: Family overdue counts

| id | name | kind |
|---|---|---|
| `bob` | Bob | man |
| `marjorie` | Marjorie | woman |
| `layla` | Layla | dog |
| `lucy` | Lucy | dog |
| `sadie` | Sadie | cat |

- Reuse the app's existing overdue rule. Do not write a second one.
- Map the app's own member ids to the ids above, because the icon colors depend on them.
- Positions never move. Caught up = faded, no badge. Overdue = full color plus a count.
- If one task is shared by several people, count it for each of them. Confirm this with Marjorie if the data has shared tasks.
- If a refresh fails, keep the last known counts and set `notice` to `Can't update tasks`. Never show everyone as caught up because a request failed.

Verify: make a task overdue for one person, then complete it.

## Step 4: Weather right now

Show the current temperature, short description, today's high and low, humidity and wind. Round to whole numbers. Fahrenheit and mph.

**Icon**, from the OpenWeather `icon` code. Its `d` or `n` suffix chooses sun or moon, not the screen theme.

| Code | Icon |
|---|---|
| 01d / 01n | `sun` / `moon` |
| 02d, 03d / 02n, 03n | `partly-day` / `partly-night` |
| 04 | `cloud` |
| 09, 10 | `rain` |
| 11 | `storm` |
| 13 | `snow` |
| 50 | `mist` |
| anything else | `cloud` |

**Description**, from the condition `id`. Do not show OpenWeather's own text, because phrases such as "Scattered clouds" do not fit at this size.

| id | Text |
|---|---|
| 200-232 | Storms |
| 300-321 | Drizzle |
| 500 | Light rain |
| 501 | Rain |
| 502-504 | Heavy rain |
| 511 | Freezing rain |
| 520-531 | Showers |
| 600 | Light snow |
| 601, 620-622 | Snow |
| 602 | Heavy snow |
| 611-616 | Sleet |
| 701 | Mist |
| 711 | Smoke |
| 721 | Haze |
| 741 | Fog |
| 731, 751, 761 | Dust |
| 762 | Ash |
| 771 | Squalls |
| 781 | Tornado |
| 800 | Clear |
| 801 | Few clouds |
| 802 | Partly cloudy |
| 803, 804 | Cloudy |
| anything else | leave blank |

- If a refresh fails, keep the last reading and set `notice` to `Can't update weather`.
- If the reading is more than 2 hours old, pass `weather: null`, because this panel says "now". If Step 0 shows the cache refreshes less often than hourly, raise that first.

Verify: compare with a weather app.

## Step 5: Try it on the tablet

1. Remove the old clock layout and any code only it used.
2. Deploy and open it on the living room Fire 10.
3. Check for clipping, especially if the browser shows a toolbar.
4. Read it from the couch, in daylight and at night.

**If the text is too big**, change one number in `clock-theme.css`:

```css
--type-scale: 1;   /* try 0.95, then 0.9 */
```

It scales all the text together and leaves icons and spacing alone. The time and temperature share `--fs-hero`, so they always match. Do not go above 1 without checking `10:00 AM`, `20 September` and `100°`, which already nearly fill their space.

## Done when

- [ ] The screen matches the mockups in day and night
- [ ] It switches at 6:00 AM and 6:00 PM without a reload, and both times are configurable
- [ ] Overdue counts match the kitchen tablet
- [ ] A failed refresh never looks like "all caught up"
- [ ] All existing and new tests pass
- [ ] Marjorie has approved the text size on the real tablet

## Later, not now

- **Sunrise and sunset:** OpenWeather's current weather response includes `sys.sunrise` and `sys.sunset` as UTC Unix seconds. Save them with the cached weather, pass them to `resolveTheme`, and set `mode: 'sun'`.
- A settings screen for the switch times.
