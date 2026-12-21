import { computed, ref, watch } from 'vue'
import { usePolling } from './usePolling.js'
import { toMembers, toTasksByOwner } from '../services/activities.js'
import { useHouseStore } from '../stores/house.js'

const REFRESH_MINUTES = 5

/**
 * Members and tasks for the Activities screen. While requests fail, the last known tasks
 * stay and `notice` says so, so a failure never looks like "all caught up".
 * @param {import('vue').Ref<Date>} now - from useNow
 */
export function useActivities(now) {
  const store = useHouseStore()

  const loadFailed = usePolling(now, REFRESH_MINUTES, async () => {
    await Promise.all([store.loadFamilyMembers(), store.loadDailyTasks()])
    return !store.errors.family && !store.errors.tasks
  })

  const saveFailed = ref(false)
  watch(now, () => {
    if (!store.errors.tasks) saveFailed.value = false
  })

  async function toggle({ id }) {
    saveFailed.value = false
    try {
      await store.toggleTask(id)
    } catch {
      saveFailed.value = true
    }
  }

  const members = computed(() => toMembers(store.familyMembers))
  const tasksByMember = computed(() => toTasksByOwner(store.dailyTasks, now.value))
  const houseTasks = computed(() => tasksByMember.value.house ?? [])
  const notice = computed(() => (loadFailed.value || saveFailed.value ? "Can't update tasks" : ''))
  return { members, tasksByMember, houseTasks, notice, toggle }
}
