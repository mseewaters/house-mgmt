// src/services/familyOverdue.js
// Overdue counts for the clock screen, keyed by clock family id

import { clockFamily } from '../config/clockFamily.js'

const normalize = (name) => name?.trim().toLowerCase()

/**
 * Members are matched by name because their ids differ between dev and production.
 * @param {Object[]} familyMembers - from the API
 * @param {Object[]} tasks - today's daily tasks
 * @param {(task: Object) => boolean} isOverdue - the app's overdue rule
 * @returns {Record<string, number>} e.g. { bob: 2, marjorie: 0, ... }
 */
export function countOverdueByFamily(familyMembers, tasks, isOverdue) {
  const counts = Object.fromEntries(clockFamily.map(({ id }) => [id, 0]))
  const clockIds = new Map(clockFamily.map(({ id, name }) => [normalize(name), id]))
  const byMemberId = new Map(familyMembers.map((m) => [m.member_id, clockIds.get(normalize(m.name))]))

  for (const task of tasks) {
    const id = byMemberId.get(task.assigned_to)
    if (id && isOverdue(task)) counts[id]++
  }
  return counts
}
