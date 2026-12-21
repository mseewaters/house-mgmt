<script setup>
import { computed, ref } from 'vue'
import FamilyIcon from './FamilyIcon.vue'
import TaskButton from './TaskButton.vue'

const props = defineProps({
  member: { type: Object, required: true }, // { id, name, icon: 'man' | 'woman' | 'dog' | 'cat', color: 'bob' }
  // [{ id, title, status, period: 'anytime' | 'morning' | 'afternoon' | 'evening', note? }]
  tasks: { type: Array, default: () => [] },
  many: Boolean, // true with six or more members
})
defineEmits(['toggle'])

const showDone = ref(false)
const periods = [['anytime', 'Any time'], ['morning', 'Morning'], ['afternoon', 'Afternoon'], ['evening', 'Evening']]
const overdue = computed(() => props.tasks.filter((t) => t.status === 'overdue'))
const done = computed(() => props.tasks.filter((t) => t.status === 'done'))
const groups = computed(() => {
  const open = props.tasks.filter((t) => t.status === 'open')
  return [
    { label: 'Overdue', late: true, tasks: overdue.value },
    ...periods.map(([id, label]) => ({ label, tasks: open.filter((t) => t.period === id) })),
  ].filter((g) => g.tasks.length)
})
</script>

<template>
  <section class="column" :class="{ many }">
    <header>
      <div class="avatar">
        <FamilyIcon :kind="member.icon" class="face" :data-member="member.color" />
        <span v-if="overdue.length" class="badge">{{ overdue.length > 9 ? '9+' : overdue.length }}<span class="sr-only"> overdue</span></span>
      </div>
      <h2>{{ member.name }}</h2>
    </header>
    <div class="list">
      <template v-for="g in groups" :key="g.label">
        <h3 :class="{ late: g.late }">{{ g.label }}</h3>
        <TaskButton v-for="t in g.tasks" :key="t.id" :task="t" @toggle="$emit('toggle', $event)" />
      </template>
      <template v-if="done.length">
        <button type="button" class="summary" :aria-expanded="showDone" @click="showDone = !showDone">
          <svg viewBox="0 0 38 38" aria-hidden="true"><path d="M11.5 19.5l5.5 5.5 10-11.5" /></svg>{{ done.length }} done
        </button>
        <template v-if="showDone"><TaskButton v-for="t in done" :key="t.id" :task="t" @toggle="$emit('toggle', $event)" /></template>
      </template>
    </div>
  </section>
</template>

<style scoped>
.column { display: flex; flex-direction: column; gap: calc(10 * var(--u)); min-height: 0; min-width: 0; }
header { flex: none; display: flex; align-items: center; gap: calc(8 * var(--u)); }
.avatar { position: relative; flex: none; width: calc(68 * var(--u)); height: calc(68 * var(--u)); }
.badge { position: absolute; top: calc(-7 * var(--u)); right: calc(-8 * var(--u)); min-width: calc(34 * var(--u)); height: calc(34 * var(--u)); border: calc(3 * var(--u)) solid var(--ground); border-radius: calc(17 * var(--u)); background: var(--alert); color: #fff; display: flex; align-items: center; justify-content: center; font-size: calc(19 * var(--t)); line-height: 1; font-weight: 600; }
h2 { margin: 0; min-width: 0; overflow: hidden; text-overflow: ellipsis; font-size: calc(24 * var(--t)); line-height: 1.2; font-weight: 600; }
.list { flex: 1; min-height: 0; overflow-y: auto; scrollbar-width: none; display: flex; flex-direction: column; gap: calc(6 * var(--u)); }
h3 { flex: none; margin: 0; padding: calc(5 * var(--u)) 0 calc(1 * var(--u)) calc(4 * var(--u)); font-size: calc(18 * var(--t)); line-height: 1; font-weight: 500; color: var(--muted); }
h3.late { color: var(--alert); }
.house .summary { flex: none; height: calc(48 * var(--u)); padding: 0 calc(10 * var(--u)); display: flex; align-items: center; gap: calc(9 * var(--u)); font-size: calc(20 * var(--t)); line-height: 1; color: var(--muted); }
.summary svg { width: calc(30 * var(--u)); height: calc(30 * var(--u)); fill: none; stroke: var(--sage); stroke-width: 4; stroke-linecap: round; stroke-linejoin: round; }
/* Six or more members: name goes under the face */
.many header { flex-direction: column; gap: calc(4 * var(--u)); }
.many h2 { max-width: 100%; }
</style>
