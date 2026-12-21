<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import FamilyIcon from './FamilyIcon.vue'
import HouseDialog from './HouseDialog.vue'
import HouseIcon from './HouseIcon.vue'
import { fromDateString, ordinal, toDateString } from '../services/dates.js'
import { SUGGESTED_KEEP_DAYS } from '../services/taskForm.js'

const props = defineProps({
  members: { type: Array, required: true },
  saving: Boolean,
  submitLabel: { type: String, default: 'Add task' }, // 'Save' when editing
  error: { type: String, default: '' },
  details: Boolean, // also choose how long to keep it, and its category
  editing: Boolean, // one person only, and its status can change
  initial: { type: Object, default: () => ({}) }, // prefill, also used for editing
})
// save payload: { title, assignees: ['layla', 'lucy'] or ['house'], period, repeat: { unit, every }, startDate }
// With details, also: { keepDays, category }. When editing, also: { status }.
// startDate is 'YYYY-MM-DD', or null when there is nothing to choose or no date was chosen
// repeat.unit: 'once' | 'day' | 'week' | 'month'
const emit = defineEmits(['save', 'close'])

const form = reactive({ title: '', assignees: [], period: 'anytime', repeat: 'once', every: 6, unit: 'week', date: '', keepDays: null, category: 'Other', status: 'Active', ...props.initial })
const input = ref(null)
onMounted(() => input.value?.focus())

const periods = [['anytime', 'Any time'], ['morning', 'Morning'], ['afternoon', 'Afternoon'], ['evening', 'Evening']]
const repeats = [['once', 'Once'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['custom', 'Every...']]
const units = [['day', 'days'], ['week', 'weeks'], ['month', 'months']]

// Repeats count from their first date, so they always have one. For Once it is optional.
const today = toDateString()
const startDate = computed(() => form.date || (form.repeat === 'once' ? '' : today))
const earliest = props.initial.date && props.initial.date < today ? props.initial.date : today
const hint = computed(() => {
  const date = startDate.value && fromDateString(startDate.value)
  if (form.repeat === 'once' && !date) return form.period === 'anytime' ? "Stays until it's done" : 'Due today'
  if (form.repeat === 'weekly') return `Every ${date.toLocaleDateString('en-US', { weekday: 'long' })}`
  if (form.repeat === 'monthly') {
    if (date.getDate() === 31) return 'On the last day'
    return `On the ${ordinal(date.getDate())}${date.getDate() > 28 ? ', or the last day' : ''}`
  }
  return ''
})

const keepDays = computed({
  get: () => (form.repeat in SUGGESTED_KEEP_DAYS ? (form.keepDays ?? SUGGESTED_KEEP_DAYS[form.repeat]) : null),
  set: (days) => { form.keepDays = days },
})
// Includes the task's own value, in case it is not one of the usual ones
const keepOptions = computed(() => [...new Set([0, 1, 2, 3, 5, 7, 14, keepDays.value])].sort((a, b) => a - b))
const keepLabel = (days) => (days === 0 ? 'That day only' : days === 1 ? '1 day' : `${days} days`)
const categories = ['Medication', 'Feeding', 'Health', 'Hygiene', 'Cleaning', 'Other']

function setRepeat(id) {
  if (id !== form.repeat) form.keepDays = null // back to what suits the new choice
  form.repeat = id
}

function pick(id) {
  if (props.editing) form.assignees = [id]
  else if (id === 'house') form.assignees = form.assignees.includes('house') ? [] : ['house']
  else {
    const rest = form.assignees.filter((a) => a !== 'house' && a !== id)
    form.assignees = form.assignees.includes(id) ? rest : [...rest, id]
  }
}
const ready = computed(() => Boolean(form.title.trim() && form.assignees.length))
function save() {
  const repeat = {
    once: { unit: 'once', every: 0 },
    daily: { unit: 'day', every: 1 },
    weekly: { unit: 'week', every: 1 },
    monthly: { unit: 'month', every: 1 },
    custom: { unit: form.unit, every: form.every },
  }[form.repeat]
  const payload = {
    title: form.title.trim(),
    assignees: [...form.assignees],
    period: form.period,
    repeat,
    startDate: (form.repeat !== 'daily' && startDate.value) || null,
  }
  if (props.details) Object.assign(payload, { keepDays: keepDays.value, category: form.category })
  if (props.editing) payload.status = form.status
  emit('save', payload)
}
</script>

<template>
  <HouseDialog label-id="add-task-label" :submit-label="submitLabel" :ready="ready" :saving="saving" :error="error" @submit="save" @close="$emit('close')">
    <label id="add-task-label" class="heading" for="add-task-title">What needs doing?</label>
    <input id="add-task-title" ref="input" class="big-input" v-model="form.title" maxlength="60" autocomplete="off" enterkeyhint="done" @keydown.enter.prevent="input.blur()" />

    <div class="faces" role="group" aria-label="Who is it for?">
      <button v-for="m in members" :key="m.id" type="button" :aria-pressed="form.assignees.includes(m.id)" @click="pick(m.id)">
        <FamilyIcon :kind="m.icon" class="face pic" :data-member="m.color" />{{ m.name }}
      </button>
      <button type="button" :aria-pressed="form.assignees.includes('house')" @click="pick('house')">
        <span class="pic house-pic"><HouseIcon /></span>House
      </button>
    </div>

    <div class="seg four" role="group" aria-label="Time of day">
      <button v-for="[id, label] in periods" :key="id" type="button" :aria-pressed="form.period === id" @click="form.period = id">{{ label }}</button>
    </div>
    <div class="seg five" role="group" aria-label="How often">
      <button v-for="[id, label] in repeats" :key="id" type="button" :aria-pressed="form.repeat === id" @click="setRepeat(id)">{{ label }}</button>
    </div>

    <div v-if="details" class="details">
      <template v-if="keepDays !== null">
        <label for="task-keep">Keep for</label>
        <select id="task-keep" v-model="keepDays">
          <option v-for="days in keepOptions" :key="days" :value="days">{{ keepLabel(days) }}</option>
        </select>
      </template>
      <label for="task-category">Category</label>
      <select id="task-category" v-model="form.category">
        <option v-for="category in categories" :key="category">{{ category }}</option>
      </select>
      <template v-if="editing">
        <label for="task-status">Status</label>
        <select id="task-status" v-model="form.status"><option>Active</option><option>Inactive</option></select>
      </template>
    </div>

    <template #foot>
      <div v-if="form.repeat === 'custom'" class="custom">
        <span>Every</span>
        <button type="button" class="step" aria-label="Fewer" :disabled="form.every <= 1" @click="form.every--">&minus;</button>
        <output>{{ form.every }}</output>
        <button type="button" class="step" aria-label="More" :disabled="form.every >= 52" @click="form.every++">+</button>
        <div class="seg units" role="group" aria-label="Unit">
          <button v-for="[id, label] in units" :key="id" type="button" :aria-pressed="form.unit === id" @click="form.unit = id">{{ label }}</button>
        </div>
      </div>
      <div v-if="form.repeat !== 'daily'" class="when">
        <label for="add-task-date">{{ form.repeat === 'once' ? 'Due' : 'First one' }}</label>
        <input id="add-task-date" type="date" :value="startDate" :min="earliest" :required="form.repeat !== 'once'" @input="form.date = $event.target.value" />
        <span class="hint">{{ hint }}</span>
      </div>
    </template>
  </HouseDialog>
</template>

<style scoped>
.faces { display: grid; grid-template-columns: repeat(auto-fit, minmax(calc(110 * var(--u)), 1fr)); gap: calc(8 * var(--u)); }
.house .faces button { height: calc(122 * var(--u)); padding: 0; border: calc(3 * var(--u)) solid transparent; border-radius: calc(20 * var(--u)); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: calc(8 * var(--u)); font-size: calc(21 * var(--t)); line-height: 1; }
.house .faces button[aria-pressed='true'] { border-color: var(--sage); background: var(--surface); }
.pic { width: calc(66 * var(--u)); height: calc(66 * var(--u)); }
.house-pic { display: grid; place-items: center; border-radius: 50%; background: var(--sage-house); }
.house-pic svg { width: 62%; height: 62%; }
.four { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.five { grid-template-columns: repeat(5, minmax(0, 1fr)); }
.units { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.custom { display: flex; align-items: center; gap: calc(9 * var(--u)); font-size: calc(23 * var(--t)); }
.house .step { width: calc(52 * var(--u)); height: calc(52 * var(--u)); padding: 0; border-radius: 50%; background: var(--sage-soft); font-size: calc(30 * var(--t)); line-height: 1; }
.house .step:disabled { opacity: 0.4; }
output { min-width: calc(34 * var(--u)); text-align: center; font-size: calc(28 * var(--t)); font-weight: 600; }
.when { display: flex; align-items: center; gap: calc(12 * var(--u)); font-size: calc(23 * var(--t)); }
.house .when input { width: calc(206 * var(--u)); height: calc(52 * var(--u)); padding: 0 calc(14 * var(--u)); border: calc(2 * var(--u)) solid var(--ring); border-radius: calc(13 * var(--u)); background: var(--surface); font-size: calc(21 * var(--t)); }
.details { display: flex; align-items: center; gap: calc(12 * var(--u)); font-size: calc(21 * var(--t)); }
.house .details select { height: calc(52 * var(--u)); margin-right: calc(14 * var(--u)); padding: 0 calc(12 * var(--u)); border: calc(2 * var(--u)) solid var(--ring); border-radius: calc(13 * var(--u)); background: var(--surface); font: inherit; color: inherit; }
.hint { font-size: calc(20 * var(--t)); font-weight: 400; color: var(--muted); }
</style>
