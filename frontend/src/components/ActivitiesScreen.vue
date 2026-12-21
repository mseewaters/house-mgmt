<script setup>
// Presentational only: no fetching, no timers, no store access.
import AddTaskDialog from './AddTaskDialog.vue'
import AppTabs from './AppTabs.vue'
import HouseStrip from './HouseStrip.vue'
import MemberColumn from './MemberColumn.vue'
import WeatherPanel from './WeatherPanel.vue'
import '../assets/house-theme.css'

defineProps({
  panel: { type: Object, required: true }, // all WeatherPanel props
  members: { type: Array, required: true }, // active members, same order as the clock
  tasksByMember: { type: Object, required: true }, // { bob: [...], layla: [...] }
  houseTasks: { type: Array, default: () => [] },
  notice: { type: String, default: '' }, // "Can't update tasks"
  dialog: { type: Object, default: null }, // null = closed, else { saving, error, initial }
})
defineEmits(['toggle', 'go', 'open-add', 'close-add', 'save'])
</script>

<template>
  <div class="house screen">
    <WeatherPanel v-bind="panel" />
    <main>
      <div class="top">
        <AppTabs current="activities" @go="$emit('go', $event)" />
        <button type="button" class="add" @click="$emit('open-add')"><span aria-hidden="true">+</span>Add task</button>
      </div>
      <p v-if="notice" class="notice" role="status">{{ notice }}</p>
      <div class="columns" :style="{ '--count': members.length }">
        <MemberColumn v-for="m in members" :key="m.id" :member="m" :tasks="tasksByMember[m.id]" :many="members.length > 5" @toggle="$emit('toggle', $event)" />
      </div>
      <HouseStrip :tasks="houseTasks" @toggle="$emit('toggle', $event)" />
    </main>
    <AddTaskDialog v-if="dialog" :members="members" v-bind="dialog" @save="$emit('save', $event)" @close="$emit('close-add')" />
  </div>
</template>

<style scoped>
.screen { display: flex; width: 100vw; height: 100vh; overflow: hidden; }
main { flex: 988 1 0; min-width: 0; padding: calc(20 * var(--u)) calc(22 * var(--u)); display: flex; flex-direction: column; gap: calc(18 * var(--u)); }
.top { flex: none; display: flex; gap: calc(14 * var(--u)); }
.house .add { width: calc(178 * var(--u)); padding: 0; border-radius: calc(17 * var(--u)); background: var(--ink); color: var(--on-dark); font-size: calc(24 * var(--t)); display: flex; align-items: center; justify-content: center; gap: calc(10 * var(--u)); }
.add span { font-size: 1.4em; line-height: 1; }
.notice { flex: none; margin: 0; font-size: calc(20 * var(--t)); line-height: 1; color: var(--alert); }
.columns { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(var(--count), minmax(0, 1fr)); gap: calc(12 * var(--u)); padding-top: calc(4 * var(--u)); }
</style>
