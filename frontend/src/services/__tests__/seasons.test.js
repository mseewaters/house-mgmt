import { describe, expect, it } from 'vitest'
import { countdownText, resolveSeason, seasons } from '../seasons.js'

const day = (y, m, d, h = 12) => new Date(y, m - 1, d, h)
const xmas = seasons.find((s) => s.id === 'christmas')
const newYear = [{ id: 'ny', dates: { from: '12-28', to: '01-02' }, countdown: { to: '01-01', one: '1 day', other: '{n} days', onTheDay: 'Happy New Year!' } }]

describe('resolveSeason', () => {
  it('starts on December 1', () => {
    expect(resolveSeason(day(2026, 11, 30), 'auto')).toBeNull()
    expect(resolveSeason(day(2026, 12, 1), 'auto')?.id).toBe('christmas')
  })
  it('ends after December 26', () => {
    expect(resolveSeason(day(2026, 12, 26, 23), 'auto')?.id).toBe('christmas')
    expect(resolveSeason(day(2026, 12, 27, 0), 'auto')).toBeNull()
  })
  it('follows the app setting by default', () => {
    expect(resolveSeason(day(2026, 12, 21))?.id).toBe('christmas')
  })
  it('can be forced or turned off', () => {
    expect(resolveSeason(day(2026, 7, 4), 'christmas')?.id).toBe('christmas')
    expect(resolveSeason(day(2026, 12, 21), 'off')).toBeNull()
    expect(resolveSeason(day(2026, 12, 21), 'no-such-season')).toBeNull()
  })
  it('handles ranges that cross New Year', () => {
    expect(resolveSeason(day(2026, 12, 30), 'auto', newYear)?.id).toBe('ny')
    expect(resolveSeason(day(2027, 1, 2), 'auto', newYear)?.id).toBe('ny')
    expect(resolveSeason(day(2027, 1, 3), 'auto', newYear)).toBeNull()
  })
})

describe('countdownText', () => {
  it('counts sleeps', () => {
    expect(countdownText(day(2026, 12, 1), xmas)).toBe('24 sleeps until Christmas')
    expect(countdownText(day(2026, 12, 21), xmas)).toBe('4 sleeps until Christmas')
  })
  it('uses the singular the night before', () => {
    expect(countdownText(day(2026, 12, 24), xmas)).toBe('1 sleep until Christmas')
  })
  it('greets on the day, then stops', () => {
    expect(countdownText(day(2026, 12, 25), xmas)).toBe('Merry Christmas!')
    expect(countdownText(day(2026, 12, 26), xmas)).toBe('')
  })
  it('uses the local date late at night', () => {
    expect(countdownText(day(2026, 12, 21, 23), xmas)).toBe('4 sleeps until Christmas')
  })
  it('counts into the next year', () => {
    expect(countdownText(day(2026, 12, 30), newYear[0])).toBe('2 days')
  })
  it('is empty with no season', () => {
    expect(countdownText(day(2026, 12, 21), null)).toBe('')
  })
})
