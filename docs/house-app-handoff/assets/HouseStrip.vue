<script setup>
import HouseIcon from './HouseIcon.vue'
import TaskButton from './TaskButton.vue'
defineProps({ tasks: { type: Array, default: () => [] } }) // overdue first, then open, then done today
defineEmits(['toggle'])
</script>

<template>
  <section class="strip">
    <HouseIcon class="icon" />
    <h2>House</h2>
    <div class="items">
      <TaskButton v-for="t in tasks" :key="t.id" :task="t" nowrap @toggle="$emit('toggle', $event)" />
      <p v-if="!tasks.length">Jobs anyone can do go here</p>
    </div>
  </section>
</template>

<style scoped>
.strip { flex: none; height: calc(84 * var(--u)); padding: 0 calc(14 * var(--u)) 0 calc(18 * var(--u)); border-radius: calc(20 * var(--u)); background: var(--sage-house); display: flex; align-items: center; gap: calc(12 * var(--u)); }
.icon { flex: none; width: calc(42 * var(--u)); height: calc(42 * var(--u)); }
h2 { flex: none; margin: 0 calc(6 * var(--u)) 0 0; font-size: calc(25 * var(--t)); line-height: 1; font-weight: 600; }
.items { flex: 1; min-width: 0; display: flex; align-items: center; gap: calc(8 * var(--u)); overflow-x: auto; scrollbar-width: none; }
p { margin: 0; font-size: calc(21 * var(--t)); font-weight: 400; color: #4c5a50; }
</style>
