<template>
  <ActivitiesScreen
    v-if="tab === 'activities'"
    :panel="panel"
    :members="members"
    :tasks-by-member="tasksByMember"
    :house-tasks="houseTasks"
    :notice="notice"
    @toggle="toggle"
    @go="store.setActiveTab"
    :dialog="dialog"
    @open-add="openAdd"
    @close-add="closeAdd"
    @save="saveTask"
  />
  <div v-else class="house screen">
    <WeatherPanel v-bind="panel" />
    <main>
      <div class="top"><AppTabs :current="tab" @go="store.setActiveTab" /></div>
      <div class="content">
        <component :is="tabComponents[tab]" />
      </div>
    </main>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import ActivitiesScreen from './ActivitiesScreen.vue'
import AdminView from './AdminView.vue'
import AppTabs from './AppTabs.vue'
import MealsView from './MealsView.vue'
import WeatherPanel from './WeatherPanel.vue'
import { useActivities } from '../composables/useActivities.js'
import { useClockWeather } from '../composables/useClockWeather.js'
import { useNow } from '../composables/useNow.js'
import { useTaskDialog } from '../composables/useTaskDialog.js'
import { toPanel } from '../services/activities.js'
import { useHouseStore } from '../stores/house.js'

const tabComponents = { meals: MealsView, admin: AdminView }

// This page stays open for days, so everything here refreshes itself
const store = useHouseStore()
const now = useNow()
const { members, tasksByMember, houseTasks, notice, toggle } = useActivities(now)
const { dialog, openAdd, close: closeAdd, save: saveTask } = useTaskDialog()
useClockWeather(now)

const tab = computed(() => (store.activeTab in tabComponents ? store.activeTab : 'activities'))
const panel = computed(() => toPanel(store.weather, now.value))
</script>

<style scoped>
.screen { display: flex; width: 100vw; height: 100vh; overflow: hidden; }
main { flex: 988 1 0; min-width: 0; padding: calc(20 * var(--u)) calc(22 * var(--u)); display: flex; flex-direction: column; gap: calc(18 * var(--u)); }
.top { flex: none; display: flex; }
.content { flex: 1; min-height: 0; overflow: hidden; display: flex; flex-direction: column; }
</style>
