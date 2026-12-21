import { computed, ref } from 'vue'
import { usePolling } from './usePolling.js'
import { clockFamily } from '../config/clockFamily.js'
import { countOverdueByFamily } from '../services/familyOverdue.js'
import { timingService } from '../services/timingService.js'
import { useHouseStore } from '../stores/house.js'

const REFRESH_MINUTES = 5

/**
 * Overdue counts for the clock screen. While requests fail, the last known counts stay,
 * so a failure never looks like "all caught up".
 * @param {import('vue').Ref<Date>} now - from useNow
 */
export function useFamilyOverdue(now) {
  const store = useHouseStore()
  const counts = ref({})

  async function load() {
    await Promise.all([store.loadFamilyMembers(), store.loadDailyTasks()])
    return !store.errors.family && !store.errors.tasks
  }

  // Also runs between loads, because a task can become overdue then, for example at noon
  function updateCounts() {
    counts.value = countOverdueByFamily(store.familyMembers, store.dailyTasks, (task) =>
      timingService.isTaskOverdue(task),
    )
  }

  const failed = usePolling(now, REFRESH_MINUTES, load, updateCounts)
  const members = computed(() =>
    clockFamily.map((member) => ({ ...member, overdueCount: counts.value[member.id] ?? 0 })),
  )
  return { members, failed }
}
