// src/services/timingService.js
// When a task is late, and what to call it

export class TimingService {
  /**
   * Whether a task is overdue. The server decides when that is (overdue_at), so every
   * screen agrees, including on chores left from an earlier day.
   * @param {Object} task - Daily task object
   * @param {Date} [now]
   * @returns {boolean} - True if task is overdue
   */
  isTaskOverdue(task, now = new Date()) {
    return task.status !== 'Completed' && now >= new Date(task.overdue_at)
  }

  /**
   * Get overdue message for display
   * @param {Object} task - Daily task object
   * @returns {string} - Overdue display message
   */
  getOverdueMessage(task) {
    const days = task.days_late
    return days ? `${days} ${days === 1 ? 'day' : 'days'} late` : 'Overdue'
  }
}

// Export singleton instance
export const timingService = new TimingService()