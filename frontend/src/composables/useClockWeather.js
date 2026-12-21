import { computed } from 'vue'
import { usePolling } from './usePolling.js'
import { toClockWeather } from '../services/clockWeather.js'
import { useHouseStore } from '../stores/house.js'

const REFRESH_MINUTES = 10 // the backend fetches every 30, so this keeps the extra delay short

/**
 * Live weather and sun times for the clock screen. The store keeps the last reading when a
 * request fails.
 * @param {import('vue').Ref<Date>} now - from useNow
 */
export function useClockWeather(now) {
  const store = useHouseStore()

  const failed = usePolling(now, REFRESH_MINUTES, async () => {
    await store.loadWeather()
    return !store.errors.weather
  })
  const weather = computed(() => toClockWeather(store.weather, now.value))
  const sunTimes = computed(() => store.weather?.sun)
  return { weather, sunTimes, failed }
}
