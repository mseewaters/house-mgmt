// Seasonal decorations for the clock. Pure data and pure functions: no Vue, no timers.
import christmasGarlandDay from '../assets/seasons/christmas/garland-day.svg'
import christmasGarlandNight from '../assets/seasons/christmas/garland-night.svg'
import christmasHat from '../assets/seasons/christmas/santa-hat.svg'
import christmasHolly from '../assets/seasons/christmas/holly.svg'
import christmasSnow from '../assets/seasons/christmas/snow.svg'
import newYearFireworksDay from '../assets/seasons/newyear/fireworks-day.svg'
import newYearFireworksNight from '../assets/seasons/newyear/fireworks-night.svg'
import newYearFireworksPanel from '../assets/seasons/newyear/fireworks-panel.svg'
import newYearHat from '../assets/seasons/newyear/party-hat.svg'
import newYearChampagne from '../assets/seasons/newyear/champagne.svg'
import newYearConfetti from '../assets/seasons/newyear/confetti.svg'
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
      background: christmasSnow, // falls slowly
      hat: christmasHat,
    },
    // design pixels, relative to the face and the weather panel's top right corner
    hatFit: { top: -44, left: 18, width: 84, rotate: -8 },
    cornerFit: { top: 22, right: 22, width: 100 },
  },
  {
    id: 'newyear',
    dates: { from: '12-27', to: '01-02' },
    countdown: {
      to: '01-01',
      one: '1 day until {year}',
      other: '{n} days until {year}',
      onTheDay: 'Happy New Year!',
    },
    colors: {
      day: { panel: '#24324a', accent: '#24324a' },
      night: { accent: '#e2be6a' },
    },
    art: {
      border: { day: newYearFireworksDay, night: newYearFireworksNight },
      corner: newYearChampagne,
      background: newYearConfetti,
      sky: newYearFireworksPanel, // animated, plays in the weather panel
      hat: newYearHat,
    },
    hatFit: { top: -36, left: 28, width: 64, rotate: -10 },
    cornerFit: { top: 10, right: 14, width: 132 },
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
  return (n === 1 ? c.one : c.other).replace('{n}', n).replace('{year}', target.getFullYear())
}
