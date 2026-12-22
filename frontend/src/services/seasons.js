// Seasonal decorations for the clock. Pure data and pure functions: no Vue, no timers.
import christmasGarlandDay from '../assets/seasons/christmas/garland-day.svg'
import christmasGarlandNight from '../assets/seasons/christmas/garland-night.svg'
import christmasHat from '../assets/seasons/christmas/santa-hat.svg'
import christmasHolly from '../assets/seasons/christmas/holly.svg'
import christmasSnow from '../assets/seasons/christmas/snow.svg'
import { seasonSetting } from '../config/clockSeason.js'

export const seasons = [
  {
    id: 'christmas',
    dates: { from: '12-01', to: '12-26' }, // MM-DD, local time, inclusive
    countdown: {
      to: '12-25',
      one: '1 sleep until Christmas',
      other: '{n} sleeps until Christmas',
      onTheDay: 'Merry Christmas!',
      // after the day: no line
    },
    colors: {
      day: { panel: '#3a5a47', accent: '#a12236' },
      night: { accent: '#e2be6a' }, // night keeps the walnut panel
    },
    art: {
      border: { day: christmasGarlandDay, night: christmasGarlandNight },
      corner: christmasHolly,
      background: christmasSnow,
      hat: christmasHat,
    },
  },
]

const mmdd = (d) => `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

function inRange(today, { from, to }) {
  // supports ranges that cross New Year, e.g. 12-20 to 01-02
  return from <= to ? today >= from && today <= to : today >= from || today <= to
}

/** Season active on this local date, or null. */
export function resolveSeason(date, setting = seasonSetting, list = seasons) {
  if (setting === 'off') return null
  if (setting !== 'auto') return list.find((s) => s.id === setting) ?? null
  const today = mmdd(date)
  return list.find((s) => inRange(today, s.dates)) ?? null
}

/** Countdown line for this local date, or '' when there is none. */
export function countdownText(date, season) {
  const c = season?.countdown
  if (!c) return ''
  const [m, d] = c.to.split('-').map(Number)
  let target = new Date(date.getFullYear(), m - 1, d)
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  // a target early in the year, seen from December, belongs to next year
  if (target < start && start.getMonth() === 11 && m === 1) target = new Date(date.getFullYear() + 1, m - 1, d)
  const n = Math.round((target - start) / 86400000) // local midnights, safe across DST
  if (n === 0) return c.onTheDay ?? ''
  if (n < 0) return ''
  return n === 1 ? c.one : c.other.replace('{n}', n)
}
