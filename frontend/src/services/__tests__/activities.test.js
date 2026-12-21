import { describe, it, expect } from 'vitest'
import { toMembers, toTasksByOwner, toPanel } from '../activities.js'

const member = (name, extra = {}) => ({ member_id: `id-${name}`, name, member_type: 'Person', status: 'Active', ...extra })
const pet = (name, pet_type) => member(name, { member_type: 'Pet', pet_type })

describe('toMembers', () => {
  it('uses the clock\'s order and colors, then anyone else in the order they were added', () => {
    const list = toMembers([
      member('Zoe', { created_at: '2026-02-01' }), pet('Sadie', 'cat'), member('Al', { created_at: '2026-03-01' }),
      pet('Lucy', 'dog'), member('Marjorie'), pet('Layla', 'dog'), member('Bob'),
    ])
    expect(list.map((m) => m.name)).toEqual(['Bob', 'Marjorie', 'Layla', 'Lucy', 'Sadie', 'Zoe', 'Al'])
    expect(list.map((m) => m.color)).toEqual(['bob', 'marjorie', 'layla', 'lucy', 'sadie', undefined, undefined])
    expect(list[0].id).toBe('id-Bob')
  })

  it('leaves out inactive members', () => {
    expect(toMembers([member('Bob', { status: 'Inactive' })])).toEqual([])
  })

  it('takes pet icons from the pet type, and people\'s from their setting', () => {
    const icon = (m) => toMembers([m])[0].icon
    expect(icon(pet('Rex', 'dog'))).toBe('dog')
    expect(icon(pet('Tom', 'cat'))).toBe('cat')
    expect(icon(member('Zoe', { person_icon: 'woman' }))).toBe('woman')
    expect(icon(member('Marjorie', { person_icon: null }))).toBe('woman') // not set yet: same as the clock
    expect(icon(member('Marjorie', { person_icon: 'man' }))).toBe('man')
  })

  it('always gives an icon that can be drawn', () => {
    for (const m of [pet('Goldie', 'other'), member('Al')]) {
      expect(['man', 'woman', 'dog', 'cat']).toContain(toMembers([m])[0].icon)
    }
  })

  it('keeps two members with the same name apart', () => {
    const ids = toMembers([member('Bob', { member_id: '1' }), member('Bob', { member_id: '2' })]).map((m) => m.id)
    expect(ids).toEqual(['1', '2'])
  })
})

describe('toTasksByOwner', () => {
  const now = new Date('2026-12-21T18:00:00Z')
  const task = (task_name, extra = {}) => ({
    task_id: task_name, task_name, assigned_to: 'bob', due_time: 'Evening', status: 'Pending', days_late: 0,
    overdue_at: '2026-12-22T04:00:00Z', ...extra,
  })
  const late = { overdue_at: '2026-12-21T17:00:00Z' }

  it('describes each task the way the screen needs it', () => {
    const { bob } = toTasksByOwner([
      task('Pills', { due_time: 'Morning', ...late }),
      task('Bath', { due_time: 'Anytime', days_late: 3, ...late }),
      task('Lock up'),
      task('Vitamins', { status: 'Completed', completed_at: '2026-12-21T15:00:00Z', ...late }),
    ], now)
    expect(bob).toEqual([
      { id: 'Bath', title: 'Bath', period: 'anytime', status: 'overdue', note: '3 days late' },
      { id: 'Pills', title: 'Pills', period: 'morning', status: 'overdue', note: '' },
      { id: 'Lock up', title: 'Lock up', period: 'evening', status: 'open', note: '' },
      { id: 'Vitamins', title: 'Vitamins', period: 'evening', status: 'done', note: '' },
    ])
  })

  it('orders by lateness, then time of day, then name, whatever order the server sends', () => {
    const tasks = [
      task('d', { due_time: 'Evening' }), task('c', { due_time: 'Morning' }), task('b', { due_time: 'Morning' }),
      task('a', { due_time: 'Anytime' }), task('late 1', { days_late: 1, ...late }), task('late 4', { days_late: 4, ...late }),
    ]
    const titles = (list) => toTasksByOwner(list, now).bob.map((t) => t.title)
    expect(titles(tasks)).toEqual(['late 4', 'late 1', 'a', 'b', 'c', 'd'])
    expect(titles([...tasks].reverse())).toEqual(titles(tasks))
  })

  it('keeps House tasks separate', () => {
    expect(toTasksByOwner([task('Bulbs', { assigned_to: 'house' })], now).house).toHaveLength(1)
  })

  it('drops expired tasks', () => {
    expect(toTasksByOwner([task('Old', { status: 'Cleared', ...late })], now)).toEqual({})
  })
})

describe('toPanel', () => {
  const now = new Date(2026, 11, 21, 17, 20)
  const payload = {
    updated_at: new Date(2026, 11, 21, 17, 17).toISOString(),
    now: { temperature: 47, humidity: 46, wind_speed: 14, condition_id: 500, icon: '10n' },
    today: { high: 53, low: 34 },
    forecast: ['Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((day) => ({ day, high: 46, low: 24, icon: '04d' })),
  }

  it('shows the time, weather and five days', () => {
    const panel = toPanel(payload, now)
    expect(panel).toMatchObject({ timeText: '5:20 PM', dayName: 'Monday', dateText: '21 December', updatedText: 'Updated 5:17 PM' })
    expect(panel.weather).toMatchObject({ icon: 'rain', temp: 47, condition: 'Light rain' })
    expect(panel.forecast.map((d) => d.day)).toEqual(['Tue', 'Wed', 'Thu', 'Fri', 'Sat'])
    expect(panel.forecast[0]).toEqual({ day: 'Tue', icon: 'cloud', high: 46, low: 24 })
  })

  it('still shows the time without weather, and hides an out-of-date forecast', () => {
    expect(toPanel(null, now)).toMatchObject({ timeText: '5:20 PM', weather: null, forecast: [], updatedText: '' })
    expect(toPanel({ ...payload, updated_at: new Date(2026, 11, 20).toISOString() }, now)).toMatchObject({ weather: null, forecast: [] })
  })
})
