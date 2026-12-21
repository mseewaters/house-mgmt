<script setup>
// task: { id, title, status: 'open' | 'overdue' | 'done', note?: '3 days late' }
defineProps({ task: { type: Object, required: true }, nowrap: Boolean })
defineEmits(['toggle'])
</script>

<template>
  <button type="button" class="task" :class="[task.status, { nowrap }]" :aria-pressed="task.status === 'done'" @click="$emit('toggle', task)">
    <svg viewBox="0 0 38 38" aria-hidden="true">
      <circle cx="19" cy="19" r="17" />
      <path v-if="task.status === 'done'" d="M11.5 19.5l5.5 5.5 10-11.5" />
    </svg>
    <span class="text"><span class="title">{{ task.title }}</span><span v-if="task.note" class="note">{{ task.note }}</span></span>
  </button>
</template>

<style scoped>
.house .task { flex: none; min-height: calc(52 * var(--u)); padding: calc(6 * var(--u)) calc(8 * var(--u)) calc(6 * var(--u)) calc(10 * var(--u)); border-radius: calc(14 * var(--u)); display: flex; align-items: center; gap: calc(9 * var(--u)); text-align: left; font-size: calc(21 * var(--t)); line-height: 1.08; background: var(--surface); color: var(--ink); }
.text { min-width: 0; overflow-wrap: anywhere; }
.title, .note { display: block; }
.note { font-size: calc(17 * var(--t)); font-weight: 400; margin-top: calc(3 * var(--u)); }
svg { flex: none; width: calc(30 * var(--u)); height: calc(30 * var(--u)); fill: none; stroke: var(--ring); stroke-width: 3; }
.house .task.overdue { background: var(--alert); color: #fff; }
.overdue svg { stroke: #fff; }
.house .task.done { background: var(--done-bg); color: var(--muted); }
.done circle { fill: var(--sage); stroke: var(--sage); }
.done path { stroke: #fff; stroke-width: 4; stroke-linecap: round; stroke-linejoin: round; }
.house .task.nowrap { padding-right: calc(16 * var(--u)); white-space: nowrap; }
</style>
