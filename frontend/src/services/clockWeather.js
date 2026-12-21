// src/services/clockWeather.js
// Turns the weather API payload into what the clock screen shows

const MAX_AGE_MS = 2 * 60 * 60 * 1000 // the panel says "now", so older readings are hidden

const ICONS = { '04': 'cloud', '09': 'rain', 10: 'rain', 11: 'storm', 13: 'snow', 50: 'mist' }

// OpenWeather condition ids: [first, last, text]
const CONDITIONS = [
  [200, 232, 'Storms'],
  [300, 321, 'Drizzle'],
  [500, 500, 'Light rain'],
  [501, 501, 'Rain'],
  [502, 504, 'Heavy rain'],
  [511, 511, 'Freezing rain'],
  [520, 531, 'Showers'],
  [600, 600, 'Light snow'],
  [601, 601, 'Snow'],
  [602, 602, 'Heavy snow'],
  [611, 616, 'Sleet'],
  [620, 622, 'Snow'],
  [701, 701, 'Mist'],
  [711, 711, 'Smoke'],
  [721, 721, 'Haze'],
  [731, 731, 'Dust'],
  [741, 741, 'Fog'],
  [751, 761, 'Dust'],
  [762, 762, 'Ash'],
  [771, 771, 'Squalls'],
  [781, 781, 'Tornado'],
  [800, 800, 'Clear'],
  [801, 801, 'Few clouds'],
  [802, 802, 'Partly cloudy'],
  [803, 804, 'Cloudy'],
]

/** @param {string} code - OpenWeather icon code such as '10d'. Its d or n picks sun or moon. */
export function weatherIcon(code = '') {
  const kind = code.slice(0, 2)
  const isNight = code.endsWith('n')
  if (kind === '01') return isNight ? 'moon' : 'sun'
  if (kind === '02' || kind === '03') return isNight ? 'partly-night' : 'partly-day'
  return ICONS[kind] ?? 'cloud'
}

/** @param {number} id - OpenWeather condition id. Unknown ids give an empty string. */
export function describeCondition(id) {
  return CONDITIONS.find(([first, last]) => id >= first && id <= last)?.[2] ?? ''
}

/**
 * @param {Object | null} payload - from GET /api/weather, which already rounds the numbers
 * @param {Date} now
 * @returns {Object | null} ClockScreen's weather prop, or null if missing or over 2 hours old
 */
export function toClockWeather(payload, now) {
  const live = payload?.now
  const age = now - new Date(payload?.updated_at)
  if (!live || !(age <= MAX_AGE_MS)) return null
  return {
    icon: weatherIcon(live.icon),
    temp: live.temperature,
    condition: describeCondition(live.condition_id),
    high: payload.today?.high,
    low: payload.today?.low,
    humidity: live.humidity,
    wind: live.wind_speed,
  }
}
