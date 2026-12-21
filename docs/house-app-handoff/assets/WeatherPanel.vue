<script setup>
import WeatherIcon from './WeatherIcon.vue'

defineProps({
  timeText: { type: String, required: true }, // '5:20 PM'
  dayName: { type: String, required: true }, // 'Monday'
  dateText: { type: String, required: true }, // '21 December'
  // { icon, temp, condition, high, low, humidity, wind }, numbers already rounded, or null
  weather: { type: Object, default: null },
  // [{ day: 'Tue', icon, high, low }], five entries
  forecast: { type: Array, default: () => [] },
  updatedText: { type: String, default: '' }, // 'Updated 5:17 PM'
})
const show = (v, unit = '') => (v == null ? '--' : `${v}${unit}`)
</script>

<template>
  <aside class="panel">
    <div>
      <div class="time">{{ timeText }}</div>
      <div class="date">{{ dayName }}<br />{{ dateText }}</div>
    </div>
    <div class="now">
      <div class="icon"><WeatherIcon v-if="weather" :name="weather.icon" /></div>
      <div class="temp">{{ show(weather?.temp, '°') }}</div>
      <div class="condition">{{ weather?.condition ?? 'No weather' }}</div>
      <div class="range"><span>High {{ show(weather?.high, '°') }}</span><span>Low {{ show(weather?.low, '°') }}</span></div>
      <div v-if="weather" class="extra">{{ show(weather.humidity, '%') }} humidity, {{ show(weather.wind) }} mph wind</div>
    </div>
    <div class="forecast">
      <div v-for="d in forecast" :key="d.day" class="row">
        <WeatherIcon :name="d.icon" class="small" />
        <span>{{ d.day }}</span>
        <span class="num">{{ show(d.high, '°') }}</span>
        <span class="num low">{{ show(d.low, '°') }}</span>
      </div>
      <div class="updated">{{ updatedText }}</div>
    </div>
  </aside>
</template>

<style scoped>
.panel { flex: none; width: 22.8125%; height: 100%; padding: calc(26 * var(--u)) calc(28 * var(--u)) calc(24 * var(--u)); display: flex; flex-direction: column; justify-content: space-between; background: var(--sage-deep); color: var(--on-dark); }
.time { font-size: calc(60 * var(--t)); line-height: 1; font-weight: 600; letter-spacing: -0.025em; white-space: nowrap; }
.date { font-size: calc(28 * var(--t)); line-height: 1.2; margin-top: calc(10 * var(--u)); }
.now { display: flex; flex-direction: column; align-items: center; text-align: center; white-space: nowrap; }
.icon { width: calc(138 * var(--u)); height: calc(100 * var(--u)); }
.temp { font-size: calc(92 * var(--t)); line-height: 1; font-weight: 600; letter-spacing: -0.022em; margin-top: calc(6 * var(--u)); }
.condition { font-size: calc(30 * var(--t)); line-height: 1.15; }
.range { display: flex; gap: calc(14 * var(--u)); font-size: calc(24 * var(--t)); line-height: 1.2; margin-top: calc(10 * var(--u)); }
.extra { font-size: calc(19 * var(--t)); line-height: 1.3; font-weight: 400; margin-top: calc(4 * var(--u)); }
.forecast { display: flex; flex-direction: column; gap: calc(9 * var(--u)); border-top: 1px solid #7c8f80; padding-top: calc(16 * var(--u)); }
.row { display: grid; grid-template-columns: calc(50 * var(--u)) 1fr calc(48 * var(--u)) calc(40 * var(--u)); align-items: center; font-size: calc(22 * var(--t)); line-height: 1.3; }
.small { width: calc(38 * var(--u)); height: calc(28 * var(--u)); }
.num { text-align: right; }
.low { font-weight: 400; color: #d3ddd1; }
.updated { font-size: calc(16 * var(--t)); line-height: 1.2; font-weight: 400; color: #e3e8dc; }
</style>
