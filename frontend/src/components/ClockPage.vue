<template>
  <ClockScreen
    v-bind="clockText"
    :theme="theme"
    :members="members"
    :weather="sampleClockProps.weather"
    :notice="tasksFailed ? 'Can\'t update tasks' : ''"
  />
</template>

<script setup>
// Feeds live data to ClockScreen. Weather is still sample data.
import { computed } from 'vue'
import ClockScreen from './ClockScreen.vue'
import { sampleClockProps } from './clockSampleData.js'
import { useFamilyOverdue } from '../composables/useFamilyOverdue.js'
import { useNow } from '../composables/useNow.js'
import { clockThemeConfig } from '../config/clockTheme.js'
import { formatClock } from '../services/clockFormat.js'
import { resolveTheme } from '../services/clockTheme.js'

const now = useNow()
const clockText = computed(() => formatClock(now.value))
const theme = computed(() => resolveTheme(now.value, clockThemeConfig))
const { members, failed: tasksFailed } = useFamilyOverdue(now)
</script>
