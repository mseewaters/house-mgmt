import { describe, it, expect } from 'vitest'
import { describeRepeat, periodLabel, sortTasks, toTaskForm } from '../taskForm.js'

const now = new Date(2026, 11, 21, 22) // a Monday evening
const task = (extra) => ({
  task_name: 'T', assigned_to: 'b', frequency: 'Weekly', due: 'Monday', time_of_day: 'Anytime', every: null, unit: null,
  start_date: null, keep_days: 3, category: 'Other', status: 'Active', ...extra,
})

describe('toTaskForm', () => {
  it('fills the form from a saved task', () => {
    expect(toTaskForm(task({ frequency: 'Every', every: 6, unit: 'week', due: '2026-12-18', start_date: '2026-12-18', keep_days: 7, category: 'Hygiene' }), now)).toEqual({
      title: 'T', assignees: ['b'], period: 'anytime', repeat: 'custom', every: 6, unit: 'week', date: '2026-12-18',
      keepDays: 7, category: 'Hygiene', status: 'Active',
    })
    expect(toTaskForm(task({ frequency: 'Daily', due: 'Evening', time_of_day: null }), now)).toMatchObject({ repeat: 'daily', period: 'evening', date: '' })
    expect(toTaskForm(task({ frequency: 'Once', due: 'No date' }), now)).toMatchObject({ repeat: 'once', date: '' })
    expect(toTaskForm(task({ frequency: 'Once', due: '2026-12-24', start_date: '2026-12-24' }), now)).toMatchObject({ date: '2026-12-24' })
  })

  // The date must be the last time it was due, or saving would drop a late chore from the screen
  it.each([
    ['Weekly', 'Saturday', '2026-12-19'],
    ['Weekly', 'Monday', '2026-12-21'],
    ['Weekly', 'Tuesday', '2026-12-15'],
    ['Monthly', '1st', '2026-12-01'],
    ['Monthly', '22nd', '2026-11-22'],
    ['Monthly', '31st', '2026-10-31'], // November has no 31st
  ])('%s on %s without a start date uses its last date', (frequency, due, date) => {
    expect(toTaskForm(task({ frequency, due }), now).date).toBe(date)
  })

  it('keeps a start date only while it still matches the day', () => {
    expect(toTaskForm(task({ due: 'Monday', start_date: '2027-01-04' }), now).date).toBe('2027-01-04')
    expect(toTaskForm(task({ due: 'Saturday', start_date: '2027-01-04' }), now).date).toBe('2026-12-19')
  })
})

describe('describeRepeat', () => {
  it.each([
    [{ frequency: 'Daily', due: 'Morning' }, 'Daily'],
    [{ frequency: 'Weekly', due: 'Saturday' }, 'Saturdays'],
    [{ frequency: 'Monthly', due: '1st' }, 'Monthly, 1st'],
    [{ frequency: 'Every', every: 6, unit: 'week' }, 'Every 6 weeks'],
    [{ frequency: 'Once', start_date: null }, 'Once'],
    [{ frequency: 'Once', start_date: '2026-12-24' }, 'Once, Dec 24'],
  ])('%o', (extra, text) => expect(describeRepeat(task(extra))).toBe(text))
})

it('names the time of day', () => {
  expect(periodLabel(task({ frequency: 'Daily', due: 'Evening', time_of_day: null }))).toBe('Evening')
  expect(periodLabel(task())).toBe('Any time')
})

it('sorts by person, House last, then daily tasks by time of day, then the rest', () => {
  const list = [
    task({ task_name: 'Bulbs', assigned_to: 'house' }), task({ task_name: 'Vacuum', assigned_to: 'b' }),
    task({ task_name: 'Night', frequency: 'Daily', due: 'Evening' }), task({ task_name: 'Morn', frequency: 'Daily', due: 'Morning' }),
    task({ task_name: 'First', assigned_to: 'a' }),
  ]
  expect(sortTasks(list, [{ id: 'a' }, { id: 'b' }]).map((t) => t.task_name)).toEqual(['First', 'Morn', 'Night', 'Vacuum', 'Bulbs'])
})
