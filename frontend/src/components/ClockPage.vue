<template>
  <ClockScreen
    v-bind="clockText"
    :theme="theme"
    :members="members"
    :weather="weather"
    :notice="notice"
    :season="season"
    :countdown="countdown"
  />
</template>

<script setup>
// Feeds live data to ClockScreen
import { computed } from 'vue'
import ClockScreen from './ClockScreen.vue'
import { useClockWeather } from '../composables/useClockWeather.js'
import { useFamilyOverdue } from '../composables/useFamilyOverdue.js'
import { useNow } from '../composables/useNow.js'
import { clockThemeConfig } from '../config/clockTheme.js'
import { formatClock } from '../services/clockFormat.js'
import { resolveTheme } from '../services/clockTheme.js'
import { countdownText, resolveSeason } from '../services/seasons.js'

const now = useNow()
const { members, failed: tasksFailed } = useFamilyOverdue(now)
const { weather, sunTimes, failed: weatherFailed } = useClockWeather(now)

const clockText = computed(() => formatClock(now.value))
const theme = computed(() => resolveTheme(now.value, clockThemeConfig, sunTimes.value))
// Re-read on every minute tick, so the decorations change over at local midnight
const season = computed(() => resolveSeason(now.value))
const countdown = computed(() => countdownText(now.value, season.value))
const notice = computed(() => {
  const failed = [tasksFailed.value && 'tasks', weatherFailed.value && 'weather'].filter(Boolean)
  return failed.length ? `Can't update ${failed.join(' or ')}` : ''
})
</script>
