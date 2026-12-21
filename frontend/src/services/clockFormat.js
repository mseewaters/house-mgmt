// src/services/clockFormat.js
// Text for the clock screen, in the tablet's local time

/**
 * @param {Date} date
 * @returns {{dayName: string, timeText: string, dateText: string}} e.g. 'Monday', '12:06 PM', '21 December'
 */
export function formatClock(date) {
  const hours = date.getHours()
  const minutes = String(date.getMinutes()).padStart(2, '0')
  const month = date.toLocaleDateString('en-US', { month: 'long' })
  return {
    dayName: date.toLocaleDateString('en-US', { weekday: 'long' }),
    timeText: `${hours % 12 || 12}:${minutes} ${hours < 12 ? 'AM' : 'PM'}`,
    dateText: `${date.getDate()} ${month}`,
  }
}
