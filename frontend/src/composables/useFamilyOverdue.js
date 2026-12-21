import { computed, ref, watch } from 'vue'
import { clockFamily } from '../config/clockFamily.js'
import { countOverdueByFamily } from '../services/familyOverdue.js'
import { timingService } from '../services/timingService.js'
import { useHouseStore } from '../stores/house.js'

const REFRESH_MINUTES = 5

const minuteOf = (date) => Math.floor(date.getTime() / 60000)

/**
 * Overdue counts for the clock screen.
 * Refreshes every 5 minutes, or every minute after a failure. While requests fail,
 * the last known counts stay, so a failure never looks like "all caught up".
 * @param {import('vue').Ref<Date>} now - from useNow
 */
export function useFamilyOverdue(now) {
  const store = useHouseStore()
  const counts = ref({})
  const failed = ref(false)
  let lastRefresh

  function updateCounts() {
    if (failed.value) return
    counts.value = countOverdueByFamily(store.familyMembers, store.dailyTasks, (task) =>
      timingService.isTaskOverdue(task),
    )
  }

  async function refresh() {
    lastRefresh = minuteOf(now.value)
    await Promise.all([store.loadFamilyMembers(), store.loadDailyTasks()])
    failed.value = Boolean(store.errors.family || store.errors.tasks)
    updateCounts()
  }

  refresh()
  watch(now, () => {
    // A task can become overdue between refreshes, for example at noon
    if (failed.value || minuteOf(now.value) - lastRefresh >= REFRESH_MINUTES) refresh()
    else updateCounts()
  })

  const members = computed(() =>
    clockFamily.map((member) => ({ ...member, overdueCount: counts.value[member.id] ?? 0 })),
  )
  return { members, failed }
}
