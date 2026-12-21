<script setup>
import HouseDialog from './HouseDialog.vue'

defineProps({
  title: { type: String, required: true },
  text: { type: String, required: true },
  saving: Boolean,
  error: { type: String, default: '' },
})
defineEmits(['confirm', 'close'])
</script>

<template>
  <HouseDialog label-id="confirm-title" submit-label="Delete" saving-label="Deleting" danger narrow :saving="saving" :error="error" @submit="$emit('confirm')" @close="$emit('close')">
    <h2 id="confirm-title">{{ title }}</h2>
    <p>{{ text }}</p>
  </HouseDialog>
</template>

<style scoped>
h2 { margin: 0; font-size: calc(30 * var(--t)); line-height: 1.15; font-weight: 600; overflow-wrap: anywhere; }
p { margin: 0; font-size: calc(23 * var(--t)); line-height: 1.35; font-weight: 400; }
</style>
