import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import ClockPage from '../ClockPage.vue'
import { apiService } from '../../services/api.js'

vi.mock('../../services/api.js', () => ({
  apiService: { getFamilyMembers: vi.fn(), getDailyTasks: vi.fn(), getWeather: vi.fn() },
}))

const MINUTE = 60 * 1000
const family = ['Sadie', 'Lucy', 'Bob', 'Layla', 'Marjorie'].map((name) => ({
  member_id: `uuid-${name}`,
  name,
}))
const dueHour = { Morning: 12, Afternoon: 18, Evening: 23 }
const task = (name, due_time, status = 'Pending', day = 21) => ({
  task_name: 'Task', assigned_to: `uuid-${name}`, due_time, status,
  overdue_at: new Date(2026, 11, day, dueHour[due_time]).toISOString(),
})
const unix = (h, m) => new Date(2026, 11, 21, h, m).getTime() / 1000
const weather = (overrides = {}) => ({
  current: { temperature: 53 },
  now: { temperature: 47, humidity: 34, wind_speed: 7, condition_id: 500, icon: '10d' },
  today: { high: 53, low: 34 },
  sun: null,
  updated_at: new Date().toISOString(),
  ...overrides,
})
const down = () => Promise.reject(new Error('Network Error'))
const setTime = (h, m = 0, s = 0) => vi.setSystemTime(new Date(2026, 11, 21, h, m, s))
const advance = (ms) => vi.advanceTimersByTimeAsync(ms)

let wrapper
async function open() {
  wrapper = mount(ClockPage)
  await flushPromises()
}
const badges = () =>
  Object.fromEntries(
    wrapper.findAll('.member').map((m) => {
      const badge = m.find('.badge')
      return [m.find('.name').text(), badge.exists() ? badge.element.firstChild.textContent : null]
    }),
  )
const notice = () => (wrapper.find('.notice').exists() ? wrapper.find('.notice').text() : '')
const nobody = { Bob: null, Marjorie: null, Layla: null, Lucy: null, Sadie: null }

beforeEach(() => {
  setActivePinia(createPinia())
  vi.useFakeTimers()
  setTime(13)
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
  apiService.getFamilyMembers.mockReset().mockResolvedValue(family)
  apiService.getDailyTasks.mockReset().mockResolvedValue([])
  apiService.getWeather.mockReset().mockImplementation(async () => weather())
})
afterEach(() => {
  wrapper.unmount()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('ClockPage time', () => {
  it('switches to night at 6 PM without remounting', async () => {
    setTime(17, 59, 58)
    await open()
    const root = wrapper.find('.clock')
    expect(root.attributes('data-clock-theme')).toBe('day')
    expect(wrapper.find('.time').text()).toBe('5:59 PM')
    await advance(2000)
    expect(root.attributes('data-clock-theme')).toBe('night')
    expect(wrapper.find('.time').text()).toBe('6:00 PM')
  })

  it('follows sunset from the weather data', async () => {
    setTime(16, 33, 58)
    apiService.getWeather.mockImplementation(async () =>
      weather({ sun: { sunrise: unix(7, 17), sunset: unix(16, 34) } }))
    await open()
    expect(wrapper.find('.clock').attributes('data-clock-theme')).toBe('day')
    await advance(2000)
    expect(wrapper.find('.clock').attributes('data-clock-theme')).toBe('night')
  })

  it('rolls the day and date over at midnight', async () => {
    setTime(23, 59, 59)
    await open()
    await advance(1000)
    expect(wrapper.find('.day').text()).toBe('Tuesday')
    expect(wrapper.find('.time').text()).toBe('12:00 AM')
    expect(wrapper.find('.date').text()).toBe('22 December')
  })
})

describe('ClockPage season', () => {
  const countdown = () => (wrapper.find('.countdown').exists() ? wrapper.find('.countdown').text() : '')

  it('counts down to Christmas from the local date', async () => {
    await open()
    expect(wrapper.find('.clock').classes()).toContain('seasonal')
    expect(countdown()).toBe('4 sleeps until Christmas')
  })

  it('updates the countdown at midnight', async () => {
    setTime(23, 59, 59)
    await open()
    await advance(1000)
    expect(countdown()).toBe('3 sleeps until Christmas')
  })

  it('hands over to New Year at midnight going into the 27th', async () => {
    vi.setSystemTime(new Date(2026, 11, 26, 23, 59, 59))
    await open()
    expect(countdown()).toBe('')
    await advance(1000)
    expect(wrapper.find('.season-sky').exists()).toBe(true)
    expect(countdown()).toBe('5 days until 2027')
  })

  it('takes the decorations down after January 2', async () => {
    vi.setSystemTime(new Date(2027, 0, 2, 23, 59, 59))
    await open()
    expect(wrapper.find('.clock').classes()).toContain('seasonal')
    await advance(1000)
    expect(wrapper.find('.clock').classes()).not.toContain('seasonal')
  })
})

describe('ClockPage overdue counts', () => {
  it('shows real counts in the fixed order', async () => {
    apiService.getDailyTasks.mockResolvedValue([
      task('Bob', 'Morning'), task('Bob', 'Morning'), task('Bob', 'Evening'),
      task('Marjorie', 'Morning', 'Completed'), task('Sadie', 'Morning'),
    ])
    await open()
    expect(badges()).toEqual({ ...nobody, Bob: '2', Sadie: '1' })
    expect(Object.keys(badges())).toEqual(['Bob', 'Marjorie', 'Layla', 'Lucy', 'Sadie'])
    expect(notice()).toBe('')
  })

  it('counts a chore left from an earlier day, even before noon', async () => {
    setTime(8)
    apiService.getDailyTasks.mockResolvedValue([task('Marjorie', 'Morning', 'Pending', 19), task('Bob', 'Morning')])
    await open()
    expect(badges()).toEqual({ ...nobody, Marjorie: '1' })
  })

  it('adds a badge when noon passes, without waiting for a refresh', async () => {
    setTime(11, 59, 58)
    apiService.getDailyTasks.mockResolvedValue([task('Layla', 'Morning')])
    await open()
    expect(badges()).toEqual(nobody)
    await advance(2000)
    expect(badges()).toEqual({ ...nobody, Layla: '1' })
    expect(apiService.getDailyTasks).toHaveBeenCalledTimes(1)
  })

  it('refreshes every 5 minutes and clears the badge once the task is done', async () => {
    apiService.getDailyTasks.mockResolvedValue([task('Bob', 'Morning')])
    await open()
    apiService.getDailyTasks.mockResolvedValue([task('Bob', 'Morning', 'Completed')])
    await advance(4 * MINUTE)
    expect(badges().Bob).toBe('1')
    await advance(MINUTE)
    expect(badges()).toEqual(nobody)
    expect(apiService.getDailyTasks).toHaveBeenCalledTimes(2)
  })

  it('stops refreshing after unmount', async () => {
    await open()
    wrapper.unmount()
    await advance(20 * MINUTE)
    expect(apiService.getDailyTasks).toHaveBeenCalledTimes(1)
  })
})

describe('ClockPage failed refreshes', () => {
  it.each(['getDailyTasks', 'getFamilyMembers'])(
    'keeps the last counts when %s fails, retries every minute, then recovers',
    async (method) => {
      apiService.getDailyTasks.mockResolvedValue([task('Bob', 'Morning')])
      await open()
      apiService[method].mockImplementation(down)
      await advance(5 * MINUTE)
      expect(badges()).toEqual({ ...nobody, Bob: '1' })
      expect(notice()).toBe("Can't update tasks")

      const calls = apiService[method].mock.calls.length
      await advance(MINUTE)
      expect(apiService[method]).toHaveBeenCalledTimes(calls + 1)
      expect(badges().Bob).toBe('1')

      apiService.getFamilyMembers.mockResolvedValue(family)
      apiService.getDailyTasks.mockResolvedValue([])
      await advance(MINUTE)
      expect(notice()).toBe('')
      expect(badges()).toEqual(nobody)
    },
  )

  it('keeps the evening counts past midnight while requests fail', async () => {
    setTime(23, 50)
    apiService.getDailyTasks.mockResolvedValue([task('Bob', 'Morning')])
    await open()
    apiService.getDailyTasks.mockImplementation(down)
    await advance(15 * MINUTE)
    expect(wrapper.find('.time').text()).toBe('12:05 AM')
    expect(badges().Bob).toBe('1')
    expect(notice()).toBe("Can't update tasks")
  })

  it('says so when the very first load fails', async () => {
    apiService.getDailyTasks.mockImplementation(down)
    await open()
    expect(notice()).toBe("Can't update tasks")
  })

  it('keeps the notice up while a retry is still running', async () => {
    apiService.getDailyTasks.mockImplementation(down)
    await open()
    apiService.getDailyTasks.mockImplementation(() => new Promise(() => {}))
    await advance(MINUTE)
    expect(notice()).toBe("Can't update tasks")
  })
})

describe('ClockPage weather', () => {
  const temp = () => wrapper.find('.temp').text()

  it('shows live conditions', async () => {
    await open()
    expect(temp()).toBe('47°')
    expect(wrapper.find('.condition').text()).toBe('Light rain')
    expect(wrapper.findAll('.stats dd').map((d) => d.text())).toEqual(['53°', '34°', '34%', '7 mph'])
  })

  it('refreshes every 10 minutes', async () => {
    await open()
    apiService.getWeather.mockImplementation(async () =>
      weather({ now: { ...weather().now, temperature: 44 } }))
    await advance(9 * MINUTE)
    expect(temp()).toBe('47°')
    await advance(MINUTE)
    expect(temp()).toBe('44°')
  })

  it('keeps the last reading for 2 hours while requests fail, then recovers', async () => {
    await open()
    apiService.getWeather.mockImplementation(down)
    await advance(10 * MINUTE)
    expect(temp()).toBe('47°')
    expect(notice()).toBe("Can't update weather")
    await advance(110 * MINUTE)
    expect(temp()).toBe('47°')
    await advance(MINUTE)
    expect(temp()).toBe('--')
    expect(wrapper.find('.condition').text()).toBe('No weather')
    apiService.getWeather.mockImplementation(async () => weather())
    await advance(MINUTE)
    expect(temp()).toBe('47°')
    expect(notice()).toBe('')
  })

  it('names both when tasks and weather fail', async () => {
    apiService.getWeather.mockImplementation(down)
    apiService.getDailyTasks.mockImplementation(down)
    await open()
    expect(notice()).toBe("Can't update tasks or weather")
  })
})
