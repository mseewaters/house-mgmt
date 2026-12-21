// src/services/dates.js
// Calendar dates as YYYY-MM-DD in the tablet's local time. toISOString would give the UTC date.

export function toDateString(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

/** @param {string} text - YYYY-MM-DD */
export function fromDateString(text) {
  const [year, month, day] = text.split('-').map(Number)
  return new Date(year, month - 1, day)
}

/** 1 -> '1st' */
export function ordinal(day) {
  const suffix = day >= 11 && day <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][day % 10] ?? 'th')
  return `${day}${suffix}`
}
