import { ref } from 'vue'
import { describeError } from '../services/apiError.js'
import { toTaskForm } from '../services/taskForm.js'
import { useHouseStore } from '../stores/house.js'

/** The task form, for adding and editing. `dialog` is null while closed, else AddTaskDialog's props. */
export function useTaskDialog({ details = false } = {}) {
  const store = useHouseStore()
  const dialog = ref(null)
  let editingId = null

  function openAdd() {
    editingId = null
    dialog.value = { details, saving: false, error: '' }
  }
  function openEdit(task) {
    editingId = task.task_id
    dialog.value = { details: true, editing: true, submitLabel: 'Save', initial: toTaskForm(task), saving: false, error: '' }
  }
  const close = () => { dialog.value = null }

  async function save({ startDate, keepDays, ...form }) {
    const body = { ...form, start_date: startDate }
    if (keepDays !== undefined) body.keep_days = keepDays
    dialog.value = { ...dialog.value, saving: true, error: '' }
    try {
      await (editingId ? store.updateTask(editingId, body) : store.createTasks(body))
      close()
    } catch (error) {
      // The form keeps what was typed
      dialog.value = { ...dialog.value, saving: false, error: describeError(error) }
    }
  }

  return { dialog, openAdd, openEdit, close, save }
}
