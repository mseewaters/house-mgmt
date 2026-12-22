<script setup>
// Presentational only: no fetching, no timers, no store access.
import FamilyIcon from './FamilyIcon.vue'
import WeatherIcon from './WeatherIcon.vue'
import '../assets/clock-theme.css'

defineProps({
  theme: { type: String, default: 'day' }, // 'day' | 'night'
  dayName: { type: String, required: true }, // 'Monday'
  timeText: { type: String, required: true }, // '12:06 PM'
  dateText: { type: String, required: true }, // '21 December'
  // [{ id: 'bob', name: 'Bob', kind: 'man', overdueCount: 2 }], always all five, fixed order
  members: { type: Array, required: true },
  // { icon, temp, condition, high, low, humidity, wind }, numbers already rounded, or null
  weather: { type: Object, default: null },
  place: { type: String, default: 'Cranbury' },
  notice: { type: String, default: '' }, // e.g. "Can't update tasks"
})

const show = (value, unit = '') => (value == null ? '--' : `${value}${unit}`)
</script>

<template>
  <div class="clock" :data-clock-theme="theme">
    <main class="left">
      <div class="when">
        <div class="day">{{ dayName }}</div>
        <h1 class="time">{{ timeText }}</h1>
        <div class="date">{{ dateText }}</div>
      </div>

      <div v-if="notice" class="notice" role="status">{{ notice }}</div>

      <ul class="family">
        <li
          v-for="m in members"
          :key="m.id"
          class="member"
          :class="{ overdue: m.overdueCount > 0 }"
          :data-member="m.id"
        >
          <div class="avatar">
            <FamilyIcon :kind="m.kind" />
            <span v-if="m.overdueCount > 0" class="badge">{{ m.overdueCount > 9 ? '9+' : m.overdueCount }}<span class="sr-only"> overdue</span></span>
          </div>
          <div class="name">{{ m.name }}</div>
        </li>
      </ul>
    </main>

    <aside class="weather">
      <h2 class="place">{{ place }} now</h2>
      <div class="wx-icon"><WeatherIcon v-if="weather" :name="weather.icon" /></div>
      <div class="now">
        <div class="temp">{{ show(weather?.temp, '°') }}</div>
        <div class="condition">{{ weather?.condition ?? 'No weather' }}</div>
      </div>
      <dl class="stats">
        <div><dt>High</dt><dd>{{ show(weather?.high, '°') }}</dd></div>
        <div><dt>Low</dt><dd>{{ show(weather?.low, '°') }}</dd></div>
        <div><dt>Humidity</dt><dd>{{ show(weather?.humidity, '%') }}</dd></div>
        <div><dt>Wind</dt><dd>{{ show(weather?.wind, ' mph') }}</dd></div>
      </dl>
    </aside>
  </div>
</template>

<style scoped>
.clock, .clock * { box-sizing: border-box; }
.clock { display: flex; width: 100vw; height: 100vh; overflow: hidden; background: var(--ground); color: var(--ink); font-weight: 500; }
h1, h2, ul, dl, dd { margin: 0; padding: 0; }

.left { flex: 840 1 0; min-width: 0; padding: calc(44 * var(--u)) calc(40 * var(--u)) calc(44 * var(--u)) calc(52 * var(--u)); display: flex; flex-direction: column; justify-content: space-between; }
.when { display: flex; flex-direction: column; gap: calc(10 * var(--u)); white-space: nowrap; }
.day { font-size: var(--fs-day); line-height: 1; letter-spacing: -0.01em; }
.time { font-size: var(--fs-hero); line-height: 1; font-weight: 600; letter-spacing: -0.022em; color: var(--time); margin-left: calc(-7 * var(--u)); }
.date { font-size: var(--fs-date); line-height: 1.05; letter-spacing: -0.017em; }
.notice { font-size: var(--fs-label); line-height: 1.1; }

.family { list-style: none; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); margin-left: calc(-12 * var(--u)); }
.member { display: flex; flex-direction: column; align-items: center; gap: calc(10 * var(--u)); --icon-bg: var(--calm-bg); --icon-face: var(--calm-face); --icon-hair: var(--calm-hair); --icon-eye: var(--calm-eye); }
.member.overdue { --icon-bg: var(--member-bg); --icon-face: var(--overdue-face); --icon-hair: var(--member-hair); --icon-eye: var(--member-hair); }
.avatar { position: relative; width: calc(120 * var(--u)); height: calc(120 * var(--u)); }
.badge { position: absolute; top: calc(-12 * var(--u)); right: calc(-14 * var(--u)); min-width: calc(56 * var(--u)); height: calc(56 * var(--u)); padding: 0 calc(6 * var(--u)); border: calc(5 * var(--u)) solid var(--ground); border-radius: calc(28 * var(--u)); background: var(--alert); color: #fff; display: flex; align-items: center; justify-content: center; font-size: var(--fs-badge); font-weight: 600; line-height: 1; }
.name { font-size: var(--fs-name); line-height: 1.1; color: var(--calm-name); }
.member.overdue .name { color: var(--ink); }

.weather { flex: 440 1 0; min-width: 0; padding: calc(36 * var(--u)) calc(40 * var(--u)) calc(44 * var(--u)) calc(40 * var(--u)); display: flex; flex-direction: column; justify-content: space-between; background: var(--panel); color: var(--panel-ink); }
.place { font-size: var(--fs-place); line-height: 1; font-weight: 500; }
.wx-icon { align-self: center; width: calc(214 * var(--u)); height: calc(155 * var(--u)); }
.now { display: flex; flex-direction: column; gap: calc(4 * var(--u)); text-align: center; white-space: nowrap; }
.temp { font-size: var(--fs-hero); line-height: 0.92; font-weight: 600; letter-spacing: -0.022em; }
.condition { font-size: var(--fs-condition); line-height: 1.05; }
.stats { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: calc(14 * var(--u)) calc(20 * var(--u)); line-height: 1.1; white-space: nowrap; }
.stats dt { font-size: var(--fs-label); font-weight: 400; color: var(--panel-label); }
.stats dd { font-size: var(--fs-stat); }

.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>
