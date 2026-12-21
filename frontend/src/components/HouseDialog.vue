<script setup>
// The frame every pop-up shares: shade, buttons, and an error that keeps it open
import { onMounted, ref } from 'vue'

const props = defineProps({
  labelId: { type: String, required: true }, // id of the heading inside
  submitLabel: { type: String, required: true },
  savingLabel: { type: String, default: 'Saving' },
  ready: { type: Boolean, default: true },
  saving: Boolean,
  danger: Boolean,
  narrow: Boolean,
  error: { type: String, default: '' },
})
const emit = defineEmits(['submit', 'close'])

const form = ref(null)
onMounted(() => form.value.focus()) // so Escape works before anything is tapped

function submit() {
  if (props.ready && !props.saving) emit('submit')
}
// Closing while saving would hide whether it worked
function close() {
  if (!props.saving) emit('close')
}
</script>

<template>
  <div class="shade" @click.self="close" @keydown.esc="close">
    <form ref="form" class="dialog" :class="{ narrow }" tabindex="-1" role="dialog" aria-modal="true" :aria-labelledby="labelId" @submit.prevent="submit">
      <slot />
      <div class="foot">
        <slot name="foot" />
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <div class="buttons">
          <button type="button" class="btn" :disabled="saving" @click="close">Cancel</button>
          <button type="submit" class="btn btn-primary" :class="{ danger }" :disabled="!ready || saving">{{ saving ? savingLabel : submitLabel }}</button>
        </div>
      </div>
    </form>
  </div>
</template>

<style scoped>
.shade { position: fixed; inset: 0; z-index: 10; background: rgba(22, 29, 25, 0.55); display: flex; justify-content: center; align-items: flex-start; padding-top: calc(24 * var(--u)); overflow-y: auto; }
.house .dialog { width: calc(880 * var(--u)); padding: calc(24 * var(--u)) calc(30 * var(--u)) calc(26 * var(--u)); border-radius: calc(28 * var(--u)); outline: 0; background: var(--ground); display: flex; flex-direction: column; gap: calc(16 * var(--u)); }
.house .dialog.narrow { width: calc(620 * var(--u)); }
.foot { min-height: calc(62 * var(--u)); display: flex; flex-wrap: wrap; align-items: center; gap: calc(14 * var(--u)); }
.error { order: 1; width: 100%; margin: 0; text-align: right; font-size: calc(20 * var(--t)); color: var(--alert); }
.buttons { margin-left: auto; display: flex; gap: calc(6 * var(--u)); }
.house .danger:not(:disabled) { background: var(--alert); color: #fff; }
</style>
