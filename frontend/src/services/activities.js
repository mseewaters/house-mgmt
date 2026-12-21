// src/services/activities.js
// Turns API data into what the Activities screen shows

import { clockFamily } from '../config/clockFamily.js'
import { formatClock } from './clockFormat.js'
import { toClockWeather, weatherIcon } from './clockWeather.js'
import { timingService } from './timingService.js'

const PERIODS = ['anytime', 'morning', 'afternoon', 'evening']
const STATUSES = ['overdue', 'open', 'done']
const FORECAST_MAX_AGE_MS = 12 * 60 * 60 * 1000 // older than this, the days no longer line up

const clockEntry = (name) => clockFamily.find((entry) => entry.name.toLowerCase() === name.trim().toLowerCase())

/**
 * Active members, in the clock's order. Anyone not on the clock follows, oldest first.
 * @param {Object[]} familyMembers - from the API
 * @param {{includeInactive?: boolean}} [options]
 * @returns {{id: string, name: string, icon: string, color: string | undefined}[]}
 */
export function toMembers(familyMembers, { includeInactive = false } = {}) {
  const order = (member) => {
    const index = clockFamily.indexOf(clockEntry(member.name))
    return index < 0 ? clockFamily.length : index
  }
  return familyMembers
    .filter((member) => includeInactive || member.status === 'Active')
    .sort((a, b) => order(a) - order(b) || (a.created_at ?? '').localeCompare(b.created_at ?? ''))
    .map((member) => ({
      id: member.member_id,
      name: member.name,
      icon: memberIcon(member),
      color: clockEntry(member.name)?.id,
    }))
}

function memberIcon(member) {
  if (member.member_type === 'Pet') return member.pet_type === 'cat' ? 'cat' : 'dog'
  // Until a picture is chosen in Admin, use the one on the clock
  return member.person_icon ?? clockEntry(member.name)?.kind ?? 'man'
}

/**
 * Tasks grouped by who they belong to: a member id, or 'house'.
 * Overdue first, then open, then done. Within those, latest first, then by time of day and name.
 * @param {Object[]} dailyTasks - from the API
 * @param {Date} now
 */
export function toTasksByOwner(dailyTasks, now) {
  const rows = dailyTasks
    .filter((task) => ['Pending', 'Overdue', 'Completed'].includes(task.status))
    .map((task) => ({ owner: task.assigned_to, daysLate: task.days_late ?? 0, view: toTask(task, now) }))
    .sort(
      (a, b) =>
        STATUSES.indexOf(a.view.status) - STATUSES.indexOf(b.view.status) ||
        b.daysLate - a.daysLate ||
        PERIODS.indexOf(a.view.period) - PERIODS.indexOf(b.view.period) ||
        a.view.title.localeCompare(b.view.title),
    )

  const byOwner = {}
  for (const { owner, view } of rows) (byOwner[owner] ??= []).push(view)
  return byOwner
}

function toTask(task, now) {
  const isLate = timingService.isTaskOverdue(task, now)
  const period = task.due_time?.toLowerCase()
  return {
    id: task.task_id,
    title: task.task_name,
    period: PERIODS.includes(period) ? period : 'anytime',
    status: task.status === 'Completed' ? 'done' : isLate ? 'overdue' : 'open',
    note: isLate && task.days_late ? timingService.getOverdueMessage(task) : '',
  }
}

/**
 * Everything WeatherPanel needs. The icons and descriptions are the clock's.
 * @param {Object | null} payload - from GET /api/weather
 * @param {Date} now
 */
export function toPanel(payload, now) {
  const updatedAt = new Date(payload?.updated_at)
  const isRecent = now - updatedAt <= FORECAST_MAX_AGE_MS
  return {
    ...formatClock(now),
    weather: toClockWeather(payload, now),
    forecast: isRecent
      ? (payload.forecast ?? []).slice(0, 5).map(({ day, icon, high, low }) => ({ day: day.slice(0, 3), icon: weatherIcon(icon), high, low }))
      : [],
    updatedText: isRecent ? `Updated ${formatClock(updatedAt).timeText}` : '',
  }
}
