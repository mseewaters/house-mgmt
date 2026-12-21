// src/services/taskForm.js
// Between saved tasks (recurring task definitions) and the task form and list in Admin

import { fromDateString, ordinal, toDateString } from './dates.js'

const PERIODS = { anytime: 'Any time', morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening' }
const REPEATS = { Once: 'once', Daily: 'daily', Weekly: 'weekly', Monthly: 'monthly', Every: 'custom' }
const weekday = (date) => date.toLocaleDateString('en-US', { weekday: 'long' })

/** Days an unfinished task stays on the screen, unless something else is chosen. The server uses the same. */
export const SUGGESTED_KEEP_DAYS = { weekly: 3, monthly: 7, custom: 7 }

function periodOf(task) {
  const period = (task.frequency === 'Daily' ? task.due : task.time_of_day)?.toLowerCase()
  return period in PERIODS ? period : 'anytime'
}
export const periodLabel = (task) => PERIODS[periodOf(task)]

/** AddTaskDialog's starting values for editing a saved task */
export function toTaskForm(task, now = new Date()) {
  return {
    title: task.task_name,
    assignees: [task.assigned_to],
    period: periodOf(task),
    repeat: REPEATS[task.frequency],
    every: task.every ?? 6,
    unit: task.unit ?? 'week',
    date: firstDate(task, now),
    keepDays: task.keep_days,
    category: task.category,
    status: task.status,
  }
}

/**
 * The date the form should show. Older weekly and monthly tasks have none, so this finds the
 * last date they were due. A later date would take a late chore off the screen when saved.
 */
function firstDate(task, now) {
  const matches = {
    Weekly: (date) => weekday(date) === task.due,
    Monthly: (date) => date.getDate() === parseInt(task.due, 10),
  }[task.frequency]
  if (!matches) return task.frequency === 'Daily' ? '' : (task.start_date ?? '')
  if (task.start_date && matches(fromDateString(task.start_date))) return task.start_date

  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  for (let i = 0; i < 62; i++) { // any two months in a row include a 31st
    if (matches(date)) return toDateString(date)
    date.setDate(date.getDate() - 1)
  }
  return ''
}

/** e.g. 'Every 6 weeks' */
export function describeRepeat(task) {
  if (task.frequency === 'Weekly') return `${task.due}s`
  if (task.frequency === 'Monthly') return `Monthly, ${ordinal(parseInt(task.due, 10))}`
  if (task.frequency === 'Every') return `Every ${task.every} ${task.unit}s`
  if (task.frequency === 'Once' && task.start_date) {
    return `Once, ${fromDateString(task.start_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
  }
  return task.frequency
}

/** By person in the given order, then House. Daily tasks first, by time of day, then the rest by name. */
export function sortTasks(tasks, members) {
  const person = (task) => {
    const index = members.findIndex((member) => member.id === task.assigned_to)
    return index < 0 ? members.length : index
  }
  const time = (task) => (task.frequency === 'Daily' ? Object.keys(PERIODS).indexOf(periodOf(task)) : 9)
  return [...tasks].sort((a, b) => person(a) - person(b) || time(a) - time(b) || a.task_name.localeCompare(b.task_name))
}
