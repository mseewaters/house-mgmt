// src/services/clockTheme.js
// Decides whether the clock screen uses its day or night colors

const DEFAULT_DAY_START = 6 * 60
const DEFAULT_NIGHT_START = 18 * 60

// 'HH:MM' to minutes after midnight, or null if it is not a valid 24 hour time
function parseTime(text) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(text)
  return match ? Number(match[1]) * 60 + Number(match[2]) : null
}

function fixedTimes({ dayStart, nightStart }) {
  const day = parseTime(dayStart)
  const night = parseTime(nightStart)
  if (day === null || night === null || day >= night) {
    console.warn(`Clock theme: invalid times "${dayStart}" and "${nightStart}", using 06:00 and 18:00`)
    return [DEFAULT_DAY_START, DEFAULT_NIGHT_START]
  }
  return [day, night]
}

/**
 * @param {Date} now
 * @param {{mode: string, dayStart: string, nightStart: string}} config
 * @param {{sunrise: number, sunset: number}} [sunTimes] - UTC Unix seconds, as OpenWeather sends them
 * @returns {'day' | 'night'}
 */
export function resolveTheme(now, config, sunTimes) {
  const themeFor = (value, start, end) => (value >= start && value < end ? 'day' : 'night')

  if (config.mode === 'sun' && Number.isFinite(sunTimes?.sunrise) && Number.isFinite(sunTimes?.sunset)) {
    return themeFor(now.getTime() / 1000, sunTimes.sunrise, sunTimes.sunset)
  }
  return themeFor(now.getHours() * 60 + now.getMinutes(), ...fixedTimes(config))
}
