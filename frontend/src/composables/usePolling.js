import { ref, watch } from 'vue'

const minuteOf = (date) => Math.floor(date.getTime() / 60000)
const isSameDay = (a, b) => a.toDateString() === b.toDateString()

/**
 * Loads now, then every `minutes`, when the day changes, or every minute after a failure.
 * Driven by the clock, so it also catches up as soon as the tablet wakes.
 * @param {import('vue').Ref<Date>} now - from useNow
 * @param {number} minutes
 * @param {() => Promise<boolean>} load - resolves to true if it worked
 * @param {() => void} [update] - runs after a successful load, and each minute until the next one
 * @returns {import('vue').Ref<boolean>} true while the latest finished load has failed
 */
export function usePolling(now, minutes, load, update = () => {}) {
  const failed = ref(false)
  let lastLoad

  async function refresh() {
    lastLoad = now.value
    failed.value = !(await load())
    if (!failed.value) update()
  }

  refresh()
  watch(now, () => {
    const isDue = minuteOf(now.value) - minuteOf(lastLoad) >= minutes || !isSameDay(now.value, lastLoad)
    if (failed.value || isDue) refresh()
    else update()
  })
  return failed
}
