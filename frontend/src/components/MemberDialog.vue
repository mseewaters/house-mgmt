<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import FamilyIcon from './FamilyIcon.vue'
import HouseDialog from './HouseDialog.vue'

const props = defineProps({
  initial: { type: Object, default: null }, // the member being edited, with person_icon filled in
  saving: Boolean,
  error: { type: String, default: '' },
})
// save payload: { name, member_type, pet_type or person_icon, status }
const emit = defineEmits(['save', 'close'])

const form = reactive({ name: '', member_type: 'Person', pet_type: null, person_icon: null, status: 'Active', ...props.initial })
const input = ref(null)
onMounted(() => { if (!props.initial) input.value.focus() })

const pictures = [['man', 'Man'], ['woman', 'Woman']]
const pets = [['dog', 'Dog'], ['cat', 'Cat'], ['other', 'Other']]
const kindField = computed(() => (form.member_type === 'Pet' ? 'pet_type' : 'person_icon'))
const ready = computed(() => Boolean(form.name.trim() && form[kindField.value]))

function save() {
  const { member_type, status } = form
  emit('save', { name: form.name.trim(), member_type, [kindField.value]: form[kindField.value], status })
}
</script>

<template>
  <HouseDialog label-id="member-title" :submit-label="initial ? 'Save' : 'Add member'" narrow :ready="ready" :saving="saving" :error="error" @submit="save" @close="$emit('close')">
    <label id="member-title" class="heading" for="member-name">Name</label>
    <input id="member-name" ref="input" v-model="form.name" class="big-input" maxlength="15" autocomplete="off" enterkeyhint="done" @keydown.enter.prevent="input.blur()" />

    <div class="seg" role="group" aria-label="Type">
      <button v-for="type in ['Person', 'Pet']" :key="type" type="button" :aria-pressed="form.member_type === type" @click="form.member_type = type">{{ type }}</button>
    </div>
    <div v-if="form.member_type === 'Person'" class="seg tall" role="group" aria-label="Picture">
      <button v-for="[id, label] in pictures" :key="id" type="button" :aria-pressed="form.person_icon === id" @click="form.person_icon = id">
        <FamilyIcon :kind="id" class="face pic" />{{ label }}
      </button>
    </div>
    <div v-else class="seg" role="group" aria-label="Pet type">
      <button v-for="[id, label] in pets" :key="id" type="button" :aria-pressed="form.pet_type === id" @click="form.pet_type = id">{{ label }}</button>
    </div>
    <div class="seg" role="group" aria-label="Status">
      <button v-for="status in ['Active', 'Inactive']" :key="status" type="button" :aria-pressed="form.status === status" @click="form.status = status">{{ status }}</button>
    </div>
  </HouseDialog>
</template>

<style scoped>
.house .tall button { height: calc(76 * var(--u)); display: flex; align-items: center; justify-content: center; gap: calc(12 * var(--u)); }
.pic { width: calc(56 * var(--u)); height: calc(56 * var(--u)); }
</style>
