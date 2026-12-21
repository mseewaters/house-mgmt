<script setup>
defineProps({ current: { type: String, required: true } }) // 'activities' | 'meals' | 'admin'
defineEmits(['go'])
const tabs = [['activities', 'Activities'], ['meals', 'Meals'], ['admin', 'Admin']]
</script>

<template>
  <nav class="tabs">
    <button v-for="[id, label] in tabs" :key="id" type="button" :aria-current="current === id ? 'page' : undefined" @click="$emit('go', id)">{{ label }}</button>
  </nav>
</template>

<style scoped>
.tabs { flex: 1; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: calc(6 * var(--u)); padding: calc(5 * var(--u)); border-radius: calc(17 * var(--u)); background: var(--sage-soft); font-size: calc(24 * var(--t)); line-height: 1; }
.tabs button { height: calc(52 * var(--u)); border-radius: calc(12 * var(--u)); color: #4c5a50; }
.tabs button[aria-current='page'] { background: var(--sage-deep); color: var(--on-dark); }
</style>
