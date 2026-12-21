import { ref, watch } from 'vue'

const minuteOf = (date) => Math.floor(date.getTime() / 60000)

/**
 * Loads now, then every `minutes`, or every minute after a failure.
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
    lastLoad = minuteOf(now.value)
    failed.value = !(await load())
    if (!failed.value) update()
  }

  refresh()
  watch(now, () => {
    if (failed.value || minuteOf(now.value) - lastLoad >= minutes) refresh()
    else update()
  })
  return failed
}
