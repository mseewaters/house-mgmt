<script setup>
// Original artwork. Colors come from CSS variables in clock-theme.css:
// --wx-cloud, --wx-shade, --wx-rain, --wx-sun, --wx-moon
import { computed } from 'vue'

const props = defineProps({
  name: {
    type: String,
    required: true,
    validator: (v) =>
      ['sun', 'moon', 'partly-day', 'partly-night', 'cloud', 'rain', 'storm', 'snow', 'mist'].includes(v),
  },
})

const hasCloud = computed(() => !['sun', 'moon'].includes(props.name))
const rays = [0, 45, 90, 135, 180, 225, 270, 315]
</script>

<template>
  <svg class="weather-icon" viewBox="0 0 356 258" aria-hidden="true">
    <g v-if="name === 'sun'">
      <circle class="sun" cx="178" cy="129" r="62" />
      <path v-for="a in rays" :key="a" class="ray" d="M178 45V20" :transform="`rotate(${a} 178 129)`" />
    </g>

    <path v-if="name === 'moon'" class="moon" d="M214 32A100 100 0 1 0 272 176A84 84 0 0 1 214 32z" />

    <g v-if="name === 'partly-day'">
      <circle class="sun" cx="258" cy="76" r="50" />
      <path v-for="a in [0, 45, 90, 315]" :key="a" class="ray" d="M258 13V-6" :transform="`rotate(${a} 258 76)`" />
    </g>

    <path v-if="name === 'partly-night'" class="moon" d="M262 6A66 66 0 1 0 326 104A58 58 0 0 1 262 6z" />

    <g v-if="hasCloud" :transform="name.startsWith('partly') ? 'translate(0 62)' : undefined">
      <path class="cloud" d="M92 176c-42 0-74-28-74-64 0-34 27-60 61-62C92 20 124 2 160 2c44 0 80 27 90 66 4-1 9-1 14-1 41 0 72 24 72 55 0 32-30 54-70 54z" />
      <path class="shade" d="M92 176c-42 0-74-28-74-64 0-7 1-13 3-19 12 28 42 45 80 45h160c32 0 60-10 74-30 1 5 1 9 1 14 0 32-30 54-70 54z" />
    </g>

    <path v-if="name === 'rain'" class="rain" d="M100 204l-10 26M156 212l-14 36M212 204l-10 26M268 212l-14 36" />

    <g v-if="name === 'storm'">
      <path class="rain" d="M96 204l-10 26M272 204l-10 26" />
      <path class="bolt" d="M192 150l-42 58h28l-14 46 50-62h-30l22-42z" />
    </g>

    <g v-if="name === 'snow'" class="flake">
      <circle cx="96" cy="212" r="10" /><circle cx="150" cy="236" r="10" />
      <circle cx="204" cy="212" r="10" /><circle cx="258" cy="236" r="10" />
    </g>

    <path v-if="name === 'mist'" class="mist" d="M60 206h170M262 206h36M96 240h40M168 240h130" />
  </svg>
</template>

<style scoped>
.weather-icon { display: block; width: 100%; height: 100%; overflow: visible; }
.cloud { fill: var(--wx-cloud); }
.shade { fill: var(--wx-shade); }
.sun, .bolt { fill: var(--wx-sun); }
.moon { fill: var(--wx-moon); }
.flake { fill: var(--wx-cloud); }
.ray { fill: none; stroke: var(--wx-sun); stroke-width: 13; stroke-linecap: round; }
.rain { fill: none; stroke: var(--wx-rain); stroke-width: 13; stroke-linecap: round; }
.mist { fill: none; stroke: var(--wx-shade); stroke-width: 13; stroke-linecap: round; }
</style>
