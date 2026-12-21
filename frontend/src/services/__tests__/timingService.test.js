import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { timingService } from '../timingService.js'

const noon = new Date(2026, 11, 21, 12)
const pills = {
  task_name: 'Pills', due_time: 'Morning', status: 'Pending', overdue_at: noon.toISOString(), days_late: 0,
}
const at = (h, m = 0) => vi.setSystemTime(new Date(2026, 11, 21, h, m))

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('timingService', () => {
  it('marks a task overdue at the time the server set, on a page that stays open', () => {
    at(11, 59)
    expect(timingService.isTaskOverdue(pills)).toBe(false)
    expect(timingService.isTaskDueNow(pills)).toBe(true)
    at(12)
    expect(timingService.isTaskOverdue(pills)).toBe(true)
    expect(timingService.isTaskDueNow(pills)).toBe(false)
  })

  it('keeps a chore from an earlier day overdue in the morning', () => {
    at(8)
    const litter = { ...pills, overdue_at: new Date(2026, 11, 19, 12).toISOString(), days_late: 2 }
    expect(timingService.isTaskOverdue(litter)).toBe(true)
    expect(timingService.getOverdueMessage(litter)).toBe('2 days late')
  })

  it('never calls a finished task overdue', () => {
    at(15)
    expect(timingService.isTaskOverdue({ ...pills, status: 'Completed' })).toBe(false)
  })

  it.each([[0, 'Overdue'], [1, '1 day late'], [7, '7 days late']])('%i days late says "%s"', (days_late, text) => {
    expect(timingService.getOverdueMessage({ ...pills, days_late })).toBe(text)
  })
})
