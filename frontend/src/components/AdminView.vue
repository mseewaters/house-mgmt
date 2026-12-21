<template>
  <div class="admin">
    <nav class="subtabs" aria-label="Admin">
      <button type="button" :aria-current="tab === 'members' ? 'page' : undefined" @click="tab = 'members'">Family members</button>
      <button type="button" :aria-current="tab === 'tasks' ? 'page' : undefined" @click="tab = 'tasks'">Recurring tasks</button>
      <button v-if="tab === 'members'" type="button" class="btn btn-primary" @click="openMember()">Add member</button>
      <button v-else type="button" class="btn btn-primary" @click="openAdd">Add task</button>
    </nav>
    <p v-if="notice" class="notice" role="status">{{ notice }}</p>

    <div v-if="tab === 'members'" class="table-wrap">
      <table class="table members">
        <thead>
          <tr><th>Name</th><th>Type</th><th>Pet type</th><th>Status</th><th><span class="sr-only">Actions</span></th></tr>
        </thead>
        <tbody>
          <tr v-for="{ raw, ...m } in members" :key="m.id" :class="{ inactive: raw.status !== 'Active' }">
            <th scope="row"><span class="who"><FamilyIcon :kind="m.icon" class="face pic" :data-member="m.color" />{{ m.name }}</span></th>
            <td>{{ raw.member_type }}</td>
            <td>{{ petTypes[raw.pet_type] ?? '–' }}</td>
            <td>{{ raw.status }}</td>
            <td>
              <div class="actions">
                <button type="button" class="btn-small btn-soft" @click="openMember({ ...raw, person_icon: raw.member_type === 'Person' ? m.icon : null })">Edit</button>
                <button type="button" class="btn-small btn-danger" @click="askDeleteMember(raw)">Delete</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-else class="table-wrap">
      <table v-if="tasks.length" class="table tasks">
        <thead>
          <tr><th>Task</th><th>For</th><th>Time of day</th><th>Repeats</th><th>Category</th><th>Status</th><th><span class="sr-only">Actions</span></th></tr>
        </thead>
        <tbody>
          <tr v-for="task in tasks" :key="task.task_id" :class="{ inactive: task.status !== 'Active' }">
            <th scope="row">{{ task.task_name }}</th>
            <td>
              <span class="who">
                <HouseIcon v-if="task.assigned_to === 'house'" class="pic" />
                <FamilyIcon v-else-if="owner(task)" :kind="owner(task).icon" class="face pic" :data-member="owner(task).color" />
                {{ ownerName(task) }}
              </span>
            </td>
            <td>{{ periodLabel(task) }}</td>
            <td>{{ describeRepeat(task) }}</td>
            <td>{{ task.category }}</td>
            <td>{{ task.status }}</td>
            <td>
              <div class="actions">
                <button type="button" class="btn-small btn-soft" @click="openEdit(task)">Edit</button>
                <button type="button" class="btn-small btn-danger" @click="askDeleteTask(task)">Delete</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <p v-else-if="loaded && !notice" class="empty">No tasks yet</p>
    </div>

    <AddTaskDialog v-if="taskDialog" :members="activeMembers" v-bind="taskDialog" @save="saveTask" @close="closeTask" />
    <MemberDialog v-if="memberDialog" v-bind="memberDialog" @save="saveMember" @close="memberDialog = null" />
    <ConfirmDialog v-if="confirmDialog" v-bind="confirmDialog" @confirm="confirmDelete" @close="confirmDialog = null" />
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import AddTaskDialog from './AddTaskDialog.vue'
import ConfirmDialog from './ConfirmDialog.vue'
import FamilyIcon from './FamilyIcon.vue'
import HouseIcon from './HouseIcon.vue'
import MemberDialog from './MemberDialog.vue'
import { useTaskDialog } from '../composables/useTaskDialog.js'
import { toMembers } from '../services/activities.js'
import { describeError } from '../services/apiError.js'
import { describeRepeat, periodLabel, sortTasks } from '../services/taskForm.js'
import { useHouseStore } from '../stores/house.js'

const petTypes = { dog: 'Dog', cat: 'Cat', other: 'Other' }

const store = useHouseStore()
const tab = ref('members')

const loaded = ref(false)
const notice = ref('')
onMounted(async () => {
  await Promise.all([store.loadFamilyMembers(), store.loadRecurringTasks()])
  const failed = [store.errors.family && 'family members', store.errors.recurring && 'tasks'].filter(Boolean)
  notice.value = failed.length ? `Can't load ${failed.join(' or ')}` : ''
  loaded.value = true
})

const members = computed(() => {
  const byId = new Map(store.familyMembers.map((raw) => [raw.member_id, raw]))
  return toMembers(store.familyMembers, { includeInactive: true }).map((m) => ({ ...m, raw: byId.get(m.id) }))
})
const activeMembers = computed(() => toMembers(store.familyMembers))
const tasks = computed(() => sortTasks(store.recurringTasks, members.value))
const owner = (task) => members.value.find((m) => m.id === task.assigned_to)
const ownerName = (task) => (task.assigned_to === 'house' ? 'House' : (owner(task)?.name ?? 'Unknown'))

const { dialog: taskDialog, openAdd, openEdit, close: closeTask, save: saveTask } = useTaskDialog({ details: true })

// Saves behind an open pop-up. It closes if that works, and otherwise stays open and says why.
async function run(dialog, action) {
  dialog.value = { ...dialog.value, saving: true, error: '' }
  try {
    await action()
    dialog.value = null
  } catch (error) {
    dialog.value = { ...dialog.value, saving: false, error: describeError(error) }
  }
}

const memberDialog = ref(null)
const openMember = (initial = null) => { memberDialog.value = { initial } }
function saveMember(form) {
  const id = memberDialog.value.initial?.member_id
  run(memberDialog, () => (id ? store.updateFamilyMember(id, form) : store.createFamilyMember(form)))
}

const confirmDialog = ref(null)
let deleteTarget
function askDeleteMember(member) {
  deleteTarget = () => store.deleteFamilyMember(member.member_id)
  confirmDialog.value = {
    title: `Delete ${member.name} from the family?`,
    text: "This can't be undone. To hide someone for a while, edit them and choose Inactive.",
  }
}
function askDeleteTask(task) {
  deleteTarget = () => store.deleteRecurringTask(task.task_id)
  confirmDialog.value = {
    title: `Delete “${task.task_name}” for ${ownerName(task)}?`,
    text: "It leaves today's list and won't come back. This can't be undone.",
  }
}
const confirmDelete = () => run(confirmDialog, deleteTarget)
</script>

<style scoped>
.admin { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: calc(18 * var(--u)); }
.subtabs { flex: none; }
.notice, .empty { margin: 0; font-size: calc(20 * var(--t)); }
.notice { color: var(--alert); }
.empty { padding: calc(24 * var(--u)); color: var(--muted); }
.table.members { --row: 100; }
.members .pic { width: calc(68 * var(--u)); height: calc(68 * var(--u)); }
/* Two columns more than the mockup, so the text is smaller */
.house .tasks thead th { font-size: calc(18 * var(--t)); }
.house .tasks tbody th { font-size: calc(22 * var(--t)); line-height: 1.1; overflow-wrap: anywhere; }
.house .tasks tbody td { font-size: calc(19 * var(--t)); white-space: nowrap; }
.house .tasks .who { gap: calc(9 * var(--u)); }
.house .tasks .actions { gap: 0; }
.house .tasks .btn-small { padding: 0 calc(14 * var(--u)); font-size: calc(19 * var(--t)); }
.tasks .pic { width: calc(42 * var(--u)); height: calc(42 * var(--u)); }
.inactive > :not(:last-child) { opacity: 0.5; }
</style>
