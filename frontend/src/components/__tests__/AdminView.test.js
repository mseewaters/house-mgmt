import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import AdminView from '../AdminView.vue'
import { apiService } from '../../services/api.js'

vi.mock('../../services/api.js', () => ({
  apiService: Object.fromEntries(
    ['getFamilyMembers', 'getDailyTasks', 'getRecurringTasks', 'createTasks', 'updateTask', 'deleteRecurringTask',
      'createFamilyMember', 'updateFamilyMember', 'deleteFamilyMember'].map((name) => [name, vi.fn()]),
  ),
}))

const task = (task_id, extra) => ({
  task_id, task_name: task_id, assigned_to: 'l', frequency: 'Weekly', due: 'Monday', time_of_day: 'Anytime', every: null, unit: null,
  start_date: '2026-12-21', keep_days: 3, category: 'Cleaning', status: 'Active', ...extra,
})
const member = (member_id, name, extra) => ({ member_id, name, member_type: 'Person', pet_type: null, person_icon: null, status: 'Active', ...extra })
const refused = (detail) => Object.assign(new Error('x'), { response: { data: { detail } } })

let wrapper
const button = (text, root = wrapper) => root.findAll('button').find((b) => b.text() === text)
const row = (text) => wrapper.findAll('tbody tr').find((r) => r.text().includes(text))
const cells = (r) => r.findAll('th, td').map((c) => c.text())
const dialog = () => wrapper.find('[role="dialog"]')
const click = async (text, root) => { await button(text, root).trigger('click'); await flushPromises() }
const submit = async () => { await dialog().trigger('submit'); await flushPromises() }

async function open(tab = 'Recurring tasks') {
  wrapper = mount(AdminView, { global: { plugins: [createPinia()] } })
  await flushPromises()
  await click(tab)
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 21, 12))
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
  Object.values(apiService).forEach((fn) => fn.mockReset().mockResolvedValue([]))
  apiService.getFamilyMembers.mockResolvedValue([
    member('l', 'Layla', { member_type: 'Pet', pet_type: 'dog' }), member('b', 'Bob'), member('o', 'Old', { status: 'Inactive' }),
  ])
  apiService.getRecurringTasks.mockResolvedValue([
    task('Bulbs', { assigned_to: 'house', frequency: 'Once', due: 'No date', start_date: null, keep_days: null }),
    task('Bath', { frequency: 'Every', every: 6, unit: 'week', due: '2026-12-21', keep_days: 7, category: 'Hygiene' }),
    task('Pills', { assigned_to: 'b', frequency: 'Daily', due: 'Morning', time_of_day: null, start_date: null, keep_days: 0, category: 'Medication' }),
  ])
})
afterEach(() => { wrapper.unmount(); vi.restoreAllMocks(); vi.useRealTimers() })

describe('Recurring tasks', () => {
  it('lists every task with who, when, how often, category and status', async () => {
    await open()
    expect(wrapper.findAll('tbody tr').map((r) => cells(r).slice(0, 6))).toEqual([
      ['Pills', 'Bob', 'Morning', 'Daily', 'Medication', 'Active'],
      ['Bath', 'Layla', 'Any time', 'Every 6 weeks', 'Hygiene', 'Active'],
      ['Bulbs', 'House', 'Any time', 'Once', 'Cleaning', 'Active'],
    ])
  })

  it('edits a House task with the Add task form', async () => {
    await open()
    await click('Edit', row('Bulbs'))
    expect(dialog().find('#add-task-title').element.value).toBe('Bulbs')
    expect(button('House', dialog()).attributes('aria-pressed')).toBe('true')
    await dialog().find('#add-task-title').setValue('Light bulbs')
    await click('Evening', dialog())
    await dialog().find('#task-status').setValue('Inactive')
    apiService.updateTask.mockResolvedValue(task('Bulbs', { task_name: 'Light bulbs', assigned_to: 'house' }))
    apiService.getDailyTasks.mockClear()
    expect(button('Save', dialog())).toBeTruthy()
    await submit()
    expect(apiService.updateTask).toHaveBeenCalledWith('Bulbs', {
      title: 'Light bulbs', assignees: ['house'], period: 'evening', repeat: { unit: 'once', every: 0 }, start_date: null,
      keep_days: null, category: 'Cleaning', status: 'Inactive',
    })
    expect(dialog().exists()).toBe(false)
    expect(row('Light bulbs')).toBeTruthy()
    expect(apiService.getDailyTasks).toHaveBeenCalledTimes(1)
  })

  it('saves an unchanged task exactly as it was', async () => {
    await open()
    await click('Edit', row('Bath'))
    apiService.updateTask.mockResolvedValue(task('Bath'))
    await submit()
    expect(apiService.updateTask).toHaveBeenCalledWith('Bath', {
      title: 'Bath', assignees: ['l'], period: 'anytime', repeat: { unit: 'week', every: 6 }, start_date: '2026-12-21',
      keep_days: 7, category: 'Hygiene', status: 'Active',
    })
  })

  it('moves a task to one other person, not to several', async () => {
    await open()
    await click('Edit', row('Bath'))
    await click('Bob', dialog())
    expect(button('Layla', dialog()).attributes('aria-pressed')).toBe('false')
    await click('Bob', dialog())
    expect(button('Bob', dialog()).attributes('aria-pressed')).toBe('true')
  })

  it('suggests how long to keep a task, and offers it only where it applies', async () => {
    await open()
    await click('Add task')
    const keep = () => dialog().find('#task-keep')
    expect(keep().exists()).toBe(false) // once: until done
    await click('Weekly', dialog())
    expect(keep().element.value).toBe('3')
    await click('Monthly', dialog())
    expect(keep().element.value).toBe('7')
    await click('Daily', dialog())
    expect(keep().exists()).toBe(false)
  })

  it('adds a task for several people', async () => {
    await open()
    await click('Add task')
    await dialog().find('#add-task-title').setValue('Brush')
    await click('Layla', dialog())
    await click('Bob', dialog())
    await click('Weekly', dialog())
    await dialog().find('#task-keep').setValue('5')
    await dialog().find('#task-category').setValue('Hygiene')
    expect(dialog().find('#task-status').exists()).toBe(false)
    apiService.createTasks.mockResolvedValue([task('n1', { task_name: 'Brush' }), task('n2', { task_name: 'Brush', assigned_to: 'b' })])
    await submit()
    expect(apiService.createTasks).toHaveBeenCalledWith(expect.objectContaining({ assignees: ['l', 'b'], keep_days: 5, category: 'Hygiene' }))
    expect(wrapper.findAll('tbody tr')).toHaveLength(5)
  })

  it('keeps the form open and says why saving failed', async () => {
    await open()
    await click('Edit', row('Bath'))
    await dialog().find('#add-task-title').setValue('Bath time')
    apiService.updateTask.mockRejectedValue(refused([{ loc: ['body', 'start_date'], msg: 'Not a date' }]))
    await submit()
    expect(dialog().find('[role="alert"]').text()).toBe('start date: Not a date')
    expect(dialog().find('#add-task-title').element.value).toBe('Bath time')
  })

  it('asks before deleting, saying what and for whom', async () => {
    await open()
    await click('Delete', row('Bath'))
    expect(apiService.deleteRecurringTask).not.toHaveBeenCalled()
    expect(dialog().text()).toContain('Delete “Bath” for Layla?')
    await click('Cancel', dialog())
    expect(dialog().exists()).toBe(false)
    await click('Delete', row('Bath'))
    await submit()
    expect(apiService.deleteRecurringTask).toHaveBeenCalledWith('Bath')
    expect(row('Bath')).toBeUndefined()
  })

  it('does not claim there are no tasks when they could not be loaded', async () => {
    apiService.getRecurringTasks.mockRejectedValue(new Error('Network Error'))
    await open()
    expect(wrapper.text()).toContain("Can't load tasks")
    expect(wrapper.text()).not.toContain('No tasks yet')
  })
})

describe('Family members', () => {
  it('lists everyone in the clock\'s order, inactive members too', async () => {
    await open('Family members')
    expect(wrapper.findAll('tbody tr').map((r) => cells(r).slice(0, 4))).toEqual([
      ['Bob', 'Person', '–', 'Active'], ['Layla', 'Pet', 'Dog', 'Active'], ['Old', 'Person', '–', 'Inactive'],
    ])
  })

  it('edits a person, starting from the picture they already show', async () => {
    await open('Family members')
    await click('Edit', row('Bob'))
    expect(button('Man', dialog()).attributes('aria-pressed')).toBe('true')
    await dialog().find('#member-name').setValue('Rob')
    await click('Woman', dialog())
    apiService.updateFamilyMember.mockResolvedValue(member('b', 'Rob'))
    await submit()
    expect(apiService.updateFamilyMember).toHaveBeenCalledWith('b', { name: 'Rob', member_type: 'Person', person_icon: 'woman', status: 'Active' })
    expect(row('Rob')).toBeTruthy()
  })

  it('adds a pet once it has a name and a kind', async () => {
    await open('Family members')
    await click('Add member')
    await dialog().find('#member-name').setValue('Rex')
    await click('Pet', dialog())
    expect(button('Woman', dialog())).toBeUndefined()
    await submit()
    expect(apiService.createFamilyMember).not.toHaveBeenCalled()
    await click('Cat', dialog())
    apiService.createFamilyMember.mockResolvedValue(member('x', 'Rex', { member_type: 'Pet', pet_type: 'cat' }))
    await submit()
    expect(apiService.createFamilyMember).toHaveBeenCalledWith({ name: 'Rex', member_type: 'Pet', pet_type: 'cat', status: 'Active' })
  })

  it('says why a member could not be deleted', async () => {
    await open('Family members')
    await click('Delete', row('Layla'))
    expect(dialog().text()).toContain('Delete Layla from the family?')
    apiService.deleteFamilyMember.mockRejectedValue(refused('Cannot delete family member with 2 associated tasks'))
    await submit()
    expect(dialog().find('[role="alert"]').text()).toContain('2 associated tasks')
  })
})
