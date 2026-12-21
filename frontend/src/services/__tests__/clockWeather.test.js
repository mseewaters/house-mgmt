import { describe, it, expect } from 'vitest'
import { describeCondition, toClockWeather, weatherIcon } from '../clockWeather.js'

describe('weatherIcon', () => {
  it.each([
    ['01d', 'sun'], ['01n', 'moon'],
    ['02d', 'partly-day'], ['03d', 'partly-day'], ['02n', 'partly-night'], ['03n', 'partly-night'],
    ['04d', 'cloud'], ['04n', 'cloud'],
    ['09d', 'rain'], ['10n', 'rain'],
    ['11d', 'storm'], ['13n', 'snow'], ['50d', 'mist'],
    ['99d', 'cloud'], ['', 'cloud'], [undefined, 'cloud'],
  ])('%s is %s', (code, icon) => expect(weatherIcon(code)).toBe(icon))
})

describe('describeCondition', () => {
  it.each([
    [200, 'Storms'], [232, 'Storms'], [300, 'Drizzle'], [321, 'Drizzle'],
    [500, 'Light rain'], [501, 'Rain'], [502, 'Heavy rain'], [504, 'Heavy rain'],
    [511, 'Freezing rain'], [520, 'Showers'], [531, 'Showers'],
    [600, 'Light snow'], [601, 'Snow'], [602, 'Heavy snow'],
    [611, 'Sleet'], [616, 'Sleet'], [620, 'Snow'], [622, 'Snow'],
    [701, 'Mist'], [711, 'Smoke'], [721, 'Haze'], [731, 'Dust'], [741, 'Fog'],
    [751, 'Dust'], [761, 'Dust'], [762, 'Ash'], [771, 'Squalls'], [781, 'Tornado'],
    [800, 'Clear'], [801, 'Few clouds'], [802, 'Partly cloudy'], [803, 'Cloudy'], [804, 'Cloudy'],
    [199, ''], [233, ''], [505, ''], [603, ''], [805, ''], [undefined, ''],
  ])('%s is "%s"', (id, text) => expect(describeCondition(id)).toBe(text))
})

describe('toClockWeather', () => {
  const now = new Date('2026-12-21T18:00:00Z')
  const payload = {
    current: { temperature: 99, humidity: 99, wind_speed: 99 },
    now: { temperature: 0, humidity: 34, wind_speed: 7, condition_id: 800, icon: '01n' },
    today: { high: 53, low: -4 },
    updated_at: '2026-12-21T17:40:00+00:00',
  }

  it('uses live values with the day\'s high and low', () => {
    expect(toClockWeather(payload, now)).toEqual({
      icon: 'moon', temp: 0, condition: 'Clear', high: 53, low: -4, humidity: 34, wind: 7,
    })
  })

  it.each([
    ['exactly 2 hours old', '2026-12-21T16:00:00Z', false],
    ['just over 2 hours old', '2026-12-21T15:59:59Z', true],
    ['without a valid time', undefined, true],
  ])('a reading %s: null is %s', (_, updated_at, isNull) => {
    expect(toClockWeather({ ...payload, updated_at }, now) === null).toBe(isNull)
  })

  it.each([[null], [undefined], [{}], [{ ...payload, now: null }]])('is null without live data', (data) => {
    expect(toClockWeather(data, now)).toBeNull()
  })
})
