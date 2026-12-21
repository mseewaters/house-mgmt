import { describe, it, expect } from 'vitest'
import { countOverdueByFamily } from '../familyOverdue.js'

const members = [
  { member_id: 'u-sadie', name: 'Sadie' },
  { member_id: 'u-bob', name: 'Bob' },
  { member_id: 'u-bob-2', name: ' bob ' },
  { member_id: 'u-guest', name: 'Guest' },
]
const task = (assigned_to, late = true) => ({ assigned_to, late })
const count = (tasks, m = members) => countOverdueByFamily(m, tasks, (t) => t.late)

describe('countOverdueByFamily', () => {
  it('maps app member ids to clock ids by name and counts only overdue tasks', () => {
    expect(count([task('u-sadie'), task('u-bob'), task('u-bob'), task('u-bob', false)])).toEqual({
      bob: 2, marjorie: 0, layla: 0, lucy: 0, sadie: 1,
    })
  })

  it('adds up duplicate records with the same name', () => {
    expect(count([task('u-bob'), task('u-bob-2')]).bob).toBe(2)
  })

  it('ignores tasks for anyone who is not on the clock', () => {
    const none = { bob: 0, marjorie: 0, layla: 0, lucy: 0, sadie: 0 }
    expect(count([task('u-guest'), task('unknown')])).toEqual(none)
    expect(count([], [])).toEqual(none)
  })
})
