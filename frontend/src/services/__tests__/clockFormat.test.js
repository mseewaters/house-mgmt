import { describe, it, expect } from 'vitest'
import { formatClock } from '../clockFormat.js'

describe('formatClock', () => {
  it.each([
    [new Date(2026, 11, 21, 12, 6), 'Monday', '12:06 PM', '21 December'],
    [new Date(2026, 11, 21, 0, 0), 'Monday', '12:00 AM', '21 December'],
    [new Date(2026, 8, 1, 9, 5), 'Tuesday', '9:05 AM', '1 September'],
    [new Date(2027, 0, 3, 23, 59), 'Sunday', '11:59 PM', '3 January'],
  ])('formats %s', (date, dayName, timeText, dateText) => {
    expect(formatClock(date)).toEqual({ dayName, timeText, dateText })
  })
})
