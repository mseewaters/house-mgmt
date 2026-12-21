import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { timingService } from '../timingService.js'

const morning = { task_name: 'Pills', due_time: 'Morning', status: 'Pending' }
const at = (h, m = 0) => vi.setSystemTime(new Date(2026, 11, 21, h, m))

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('timingService on a page that stays open', () => {
  it('marks a morning task overdue once noon passes', () => {
    at(11, 59)
    expect(timingService.isTaskOverdue(morning)).toBe(false)
    expect(timingService.isTaskDueNow(morning)).toBe(true)
    at(12)
    expect(timingService.isTaskOverdue(morning)).toBe(true)
    expect(timingService.isTaskDueNow(morning)).toBe(false)
  })

  it('follows the minutes for tasks due at a specific time', () => {
    const task = { task_name: 'Walk', due_time: '9:00 AM', status: 'Pending' }
    at(10, 0)
    expect(timingService.isTaskOverdue(task)).toBe(false)
    at(10, 1)
    expect(timingService.isTaskOverdue(task)).toBe(true)
  })
})
