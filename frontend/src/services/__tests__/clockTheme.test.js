import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { resolveTheme } from '../clockTheme.js'
import { clockThemeConfig } from '../../config/clockTheme.js'

const at = (h, m, s = 0) => new Date(2026, 11, 21, h, m, s)
const unix = (date) => date.getTime() / 1000
const fixed = { mode: 'fixed', dayStart: '06:00', nightStart: '18:00' }
let warn

beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

describe('resolveTheme, fixed mode', () => {
  it.each([
    [5, 59, 'night'],
    [6, 0, 'day'],
    [17, 59, 'day'],
    [18, 0, 'night'],
    [0, 0, 'night'],
  ])('at %i:%i is %s', (h, m, expected) => {
    expect(resolveTheme(at(h, m), fixed)).toBe(expected)
    expect(warn).not.toHaveBeenCalled()
  })

  it.each([
    [at(7, 29, 59), 'night'],
    [at(7, 30), 'day'],
    [at(21, 14, 59), 'day'],
    [at(21, 15), 'night'],
  ])('custom times switch exactly on time: %s', (now, expected) => {
    expect(resolveTheme(now, { mode: 'fixed', dayStart: '07:30', nightStart: '21:15' })).toBe(expected)
  })

  it('ships following the sun, with 06:00 and 18:00 as the backup', () => {
    expect(clockThemeConfig).toEqual({ ...fixed, mode: 'sun' })
  })
})

describe('resolveTheme, sun mode', () => {
  const sun = { ...fixed, mode: 'sun' }
  const sunTimes = { sunrise: unix(at(7, 18)), sunset: unix(at(16, 34)) }

  it.each([
    [at(7, 17, 59), 'night'],
    [at(7, 18), 'day'],
    [at(16, 33, 59), 'day'],
    [at(16, 34), 'night'],
  ])('uses sunrise and sunset: %s', (now, expected) => {
    expect(resolveTheme(now, sun, sunTimes)).toBe(expected)
  })

  it('still works the next day if sun times stopped updating', () => {
    const tomorrow = (h, m) => new Date(2026, 11, 22, h, m)
    expect(resolveTheme(tomorrow(0, 5), sun, sunTimes)).toBe('night')
    expect(resolveTheme(tomorrow(12, 0), sun, sunTimes)).toBe('day')
    expect(resolveTheme(tomorrow(17, 0), sun, sunTimes)).toBe('night')
  })

  it.each([[undefined], [null], [{}], [{ sunrise: sunTimes.sunrise }], [{ sunrise: null, sunset: null }]])(
    'uses the fixed times when sun times are %j',
    (missing) => {
      expect(resolveTheme(at(6, 0), sun, missing)).toBe('day')
      expect(resolveTheme(at(17, 59), sun, missing)).toBe('day')
      expect(resolveTheme(at(18, 0), sun, missing)).toBe('night')
    },
  )
})

describe('resolveTheme, bad settings', () => {
  it.each([
    ['25:00', '18:00'],
    ['06:00', '18:60'],
    ['6am', '18:00'],
    [undefined, '20:00'],
    ['18:00', '06:00'],
    ['12:00', '12:00'],
  ])('dayStart %s and nightStart %s warns and uses 06:00 and 18:00', (dayStart, nightStart) => {
    const config = { mode: 'fixed', dayStart, nightStart }
    expect(resolveTheme(at(5, 59), config)).toBe('night')
    expect(resolveTheme(at(6, 0), config)).toBe('day')
    expect(resolveTheme(at(17, 59), config)).toBe('day')
    expect(resolveTheme(at(18, 0), config)).toBe('night')
    expect(warn).toHaveBeenCalled()
  })
})
