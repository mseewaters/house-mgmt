<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import FamilyIcon from './FamilyIcon.vue'
import HouseIcon from './HouseIcon.vue'

const props = defineProps({
  members: { type: Array, required: true },
  saving: Boolean,
  submitLabel: { type: String, default: 'Add task' }, // 'Save' when editing
  error: { type: String, default: '' },
  initial: { type: Object, default: () => ({}) }, // prefill, also used for editing
})
// save payload: { title, assignees: ['layla', 'lucy'] or ['house'], period, repeat: { unit, every } }
// repeat.unit: 'once' | 'day' | 'week' | 'month'
const emit = defineEmits(['save', 'close'])

const form = reactive({ title: '', assignees: [], period: 'anytime', repeat: 'once', every: 6, unit: 'week', ...props.initial })
const input = ref(null)
onMounted(() => input.value?.focus())

const periods = [['anytime', 'Any time'], ['morning', 'Morning'], ['afternoon', 'Afternoon'], ['evening', 'Evening']]
const repeats = [['once', 'Once'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['custom', 'Every...']]
const units = [['day', 'days'], ['week', 'weeks'], ['month', 'months']]

function pick(id) {
  if (id === 'house') form.assignees = form.assignees.includes('house') ? [] : ['house']
  else {
    const rest = form.assignees.filter((a) => a !== 'house' && a !== id)
    form.assignees = form.assignees.includes(id) ? rest : [...rest, id]
  }
}
const ready = computed(() => form.title.trim() && form.assignees.length && !props.saving)
function save() {
  if (!ready.value) return
  const repeat = {
    once: { unit: 'once', every: 0 },
    daily: { unit: 'day', every: 1 },
    weekly: { unit: 'week', every: 1 },
    monthly: { unit: 'month', every: 1 },
    custom: { unit: form.unit, every: form.every },
  }[form.repeat]
  emit('save', { title: form.title.trim(), assignees: [...form.assignees], period: form.period, repeat })
}
</script>

<template>
  <div class="shade" @click.self="$emit('close')" @keydown.esc="$emit('close')">
    <form class="dialog" role="dialog" aria-modal="true" aria-labelledby="add-task-label" @submit.prevent="save">
      <label id="add-task-label" for="add-task-title">What needs doing?</label>
      <input id="add-task-title" ref="input" v-model="form.title" maxlength="60" autocomplete="off" enterkeyhint="done" />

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
        <button v-for="[id, label] in repeats" :key="id" type="button" :aria-pressed="form.repeat === id" @click="form.repeat = id">{{ label }}</button>
      </div>

      <div class="foot">
        <div v-if="form.repeat === 'custom'" class="custom">
          <span>Every</span>
          <button type="button" class="step" aria-label="Fewer" :disabled="form.every <= 1" @click="form.every--">&minus;</button>
          <output>{{ form.every }}</output>
          <button type="button" class="step" aria-label="More" :disabled="form.every >= 52" @click="form.every++">+</button>
          <div class="seg units" role="group" aria-label="Unit">
            <button v-for="[id, label] in units" :key="id" type="button" :aria-pressed="form.unit === id" @click="form.unit = id">{{ label }}</button>
          </div>
        </div>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <div class="buttons">
          <button type="button" class="btn" @click="$emit('close')">Cancel</button>
          <button type="submit" class="btn btn-primary" :disabled="!ready">{{ saving ? 'Saving' : submitLabel }}</button>
        </div>
      </div>
    </form>
  </div>
</template>

<style scoped>
.shade { position: fixed; inset: 0; z-index: 10; background: rgba(22, 29, 25, 0.55); display: flex; justify-content: center; align-items: flex-start; padding-top: calc(24 * var(--u)); overflow-y: auto; }
.dialog { width: calc(880 * var(--u)); padding: calc(24 * var(--u)) calc(30 * var(--u)) calc(26 * var(--u)); border-radius: calc(28 * var(--u)); background: var(--ground); display: flex; flex-direction: column; gap: calc(16 * var(--u)); }
label { font-size: calc(30 * var(--t)); line-height: 1; font-weight: 600; }
.house input { width: 100%; height: calc(66 * var(--u)); padding: 0 calc(20 * var(--u)); border: calc(2.5 * var(--u)) solid var(--sage); border-radius: calc(16 * var(--u)); background: var(--surface); font-size: calc(28 * var(--t)); }
.faces { display: grid; grid-template-columns: repeat(auto-fit, minmax(calc(110 * var(--u)), 1fr)); gap: calc(8 * var(--u)); }
.house .faces button { height: calc(122 * var(--u)); padding: 0; border: calc(3 * var(--u)) solid transparent; border-radius: calc(20 * var(--u)); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: calc(8 * var(--u)); font-size: calc(21 * var(--t)); line-height: 1; }
.house .faces button[aria-pressed='true'] { border-color: var(--sage); background: var(--surface); }
.pic { width: calc(66 * var(--u)); height: calc(66 * var(--u)); }
.house-pic { display: grid; place-items: center; border-radius: 50%; background: var(--sage-house); }
.house-pic svg { width: 62%; height: 62%; }
.seg { display: grid; gap: calc(5 * var(--u)); padding: calc(5 * var(--u)); border-radius: calc(17 * var(--u)); background: var(--sage-soft); }
.four { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.five { grid-template-columns: repeat(5, minmax(0, 1fr)); }
.units { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.house .seg button { height: calc(52 * var(--u)); padding: 0 calc(12 * var(--u)); border-radius: calc(12 * var(--u)); font-size: calc(21 * var(--t)); color: #4c5a50; }
.house .seg button[aria-pressed='true'] { background: var(--sage-deep); color: var(--on-dark); }
.foot { min-height: calc(62 * var(--u)); display: flex; flex-wrap: wrap; align-items: center; gap: calc(14 * var(--u)); }
.custom { display: flex; align-items: center; gap: calc(9 * var(--u)); font-size: calc(23 * var(--t)); }
.house .step { width: calc(52 * var(--u)); height: calc(52 * var(--u)); padding: 0; border-radius: 50%; background: var(--sage-soft); font-size: calc(30 * var(--t)); line-height: 1; }
.house .step:disabled { opacity: 0.4; }
output { min-width: calc(34 * var(--u)); text-align: center; font-size: calc(28 * var(--t)); font-weight: 600; }
.error { order: 1; width: 100%; margin: 0; text-align: right; font-size: calc(20 * var(--t)); color: var(--alert); }
.buttons { margin-left: auto; display: flex; gap: calc(6 * var(--u)); }
</style>
