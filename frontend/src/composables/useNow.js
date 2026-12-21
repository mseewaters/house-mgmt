import { onMounted, onUnmounted, shallowRef } from 'vue'

const minuteOf = (date) => Math.floor(date.getTime() / 60000)

/**
 * The current local time, updated when the minute changes.
 * Every tick reads the real time, so it is right again within a second of the tablet waking.
 */
export function useNow() {
  const now = shallowRef(new Date())
  let timer

  onMounted(() => {
    timer = setInterval(() => {
      const current = new Date()
      if (minuteOf(current) !== minuteOf(now.value)) now.value = current
    }, 1000)
  })
  onUnmounted(() => clearInterval(timer))

  return now
}
