import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import HomePage from '../HomePage.vue'
import { apiService } from '../../services/api.js'

vi.mock('../../services/api.js', () => ({
  apiService: Object.fromEntries(
    ['getFamilyMembers', 'getDailyTasks', 'getWeather', 'completeTask', 'getRecurringTasks',
      'createRecurringTask', 'updateRecurringTask', 'deleteRecurringTask', 'deleteFamilyMember'].map((name) => [name, vi.fn()]),
  ),
}))

const MINUTE = 60 * 1000
const advance = (ms) => vi.advanceTimersByTimeAsync(ms)
const pill = (date, overrides = {}) => ({
  task_id: `pill-${date}`, task_name: 'Morning pills', assigned_to: 'b', due_time: 'Morning', status: 'Pending',
  date, overdue_at: `${date}T17:00:00Z`, days_late: 0, ...overrides,
})

let wrapper
async function open() {
  wrapper = mount(HomePage, { global: { plugins: [createPinia()] } })
  await flushPromises()
}
const button = (text) => wrapper.findAll('button').find((b) => b.text() === text)

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 11, 20, 21))
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
  Object.values(apiService).forEach((fn) => fn.mockReset().mockResolvedValue({}))
  apiService.getFamilyMembers.mockResolvedValue([{ member_id: 'b', name: 'Bob', member_type: 'Person', status: 'Active' }])
  apiService.getWeather.mockResolvedValue({ current: {}, today: {}, forecast: [] })
  apiService.getDailyTasks.mockImplementation(async (date) => [pill(date)])
  apiService.getRecurringTasks.mockResolvedValue([])
})
afterEach(() => {
  wrapper.unmount()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('HomePage left open', () => {
  it('completes today\'s pill in the morning, not yesterday\'s', async () => {
    await open()
    await advance(11 * 60 * MINUTE)
    await wrapper.find('.task-item').trigger('click')
    await flushPromises()
    expect(apiService.completeTask).toHaveBeenCalledWith('pill-2026-12-21')
  })

  it('drops yesterday\'s list as soon as the day changes', async () => {
    vi.setSystemTime(new Date(2026, 11, 20, 23, 59, 30))
    apiService.getDailyTasks.mockImplementation(async (date) => (date === '2026-12-20' ? [pill(date)] : []))
    await open()
    expect(wrapper.findAll('.task-item')).toHaveLength(1)
    await advance(MINUTE)
    expect(wrapper.findAll('.task-item')).toHaveLength(0)
  })

  it('refreshes every 5 minutes and keeps the list if that fails', async () => {
    await open()
    apiService.getDailyTasks.mockRejectedValue(new Error('Network Error'))
    await advance(5 * MINUTE)
    expect(apiService.getDailyTasks).toHaveBeenCalledTimes(2)
    expect(wrapper.findAll('.task-item')).toHaveLength(1)
  })

  it('lists any time tasks before the morning, but after late ones', async () => {
    apiService.getDailyTasks.mockResolvedValue([
      pill('2026-12-21', { task_id: '1', task_name: 'Pills' }),
      pill('2026-12-21', { task_id: '2', task_name: 'Vacuum', due_time: 'Anytime' }),
      pill('2026-12-19', { task_id: '3', task_name: 'Litter', due_time: 'Evening' }),
    ])
    await open()
    expect(wrapper.findAll('.task-item').map((t) => t.text().match(/Pills|Vacuum|Litter/)[0])).toEqual(['Litter', 'Vacuum', 'Pills'])
  })

  it('says how late a carried-over chore is', async () => {
    apiService.getDailyTasks.mockResolvedValue([pill('2026-12-18', { task_name: 'Litter', days_late: 2 })])
    await open()
    expect(wrapper.find('.task-status').text()).toBe('2 days late')
  })
})

describe('Admin task form', () => {
  const field = (label) =>
    wrapper.findAll('.form-group').find((g) => g.find('label').text() === label)

  async function openForm() {
    await open()
    await button('Admin').trigger('click')
    await flushPromises()
    await button('Recurring Tasks').trigger('click')
    await button('+ Add Task').trigger('click')
  }

  it.each([['Weekly', 'Saturday', 3], ['Monthly', '1st', 7]])(
    'suggests how long to keep a %s task, and shows the new task without a reload',
    async (frequency, due, days) => {
      await openForm()
      await field('Task Name').find('input').setValue('Clean litter box')
      await field('Assigned To').find('select').setValue('b')
      await field('Frequency').find('select').setValue(frequency)
      await field('Due').find('select').setValue(due)
      await field('Category').find('select').setValue('Cleaning')
      expect(field('Overdue When')).toBeUndefined()
      expect(Number(field('Keep for').find('select').element.value)).toBe(days)
      await field('Keep for').find('select').setValue(5)

      apiService.getDailyTasks.mockClear()
      await wrapper.find('form').trigger('submit')
      await flushPromises()
      expect(apiService.createRecurringTask).toHaveBeenCalledWith(
        expect.objectContaining({ frequency, due, keep_days: 5 }))
      expect(apiService.getDailyTasks).toHaveBeenCalledTimes(1)
    },
  )

  it.each([
    ['a message', { detail: 'Task name is taken' }, 'Task name is taken'],
    ['a field problem', { detail: [{ loc: ['body', 'overdue_when'], msg: 'Field required' }] }, 'overdue when: Field required'],
    ['no details', undefined, 'Check the connection'],
  ])('keeps the form open and says why saving failed: %s', async (_, data, text) => {
    await openForm()
    await field('Task Name').find('input').setValue('Bath')
    apiService.createRecurringTask.mockRejectedValue(Object.assign(new Error('x'), { response: data && { data } }))
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('[role="alert"]').text()).toContain(text)
    expect(field('Task Name').find('input').element.value).toBe('Bath')

    await button('Cancel').trigger('click')
    await button('+ Add Task').trigger('click')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('says why a member could not be deleted', async () => {
    await open()
    await button('Admin').trigger('click')
    await flushPromises()
    apiService.deleteFamilyMember.mockRejectedValue(
      Object.assign(new Error('x'), { response: { data: { detail: 'Cannot delete family member with 2 associated tasks' } } }))
    await button('Delete').trigger('click')
    await wrapper.find('.delete-modal .delete-btn').trigger('click')
    await flushPromises()
    expect(wrapper.find('.delete-modal [role="alert"]').text()).toContain('2 associated tasks')
  })

  it('has nothing to choose for daily tasks', async () => {
    await openForm()
    await field('Frequency').find('select').setValue('Daily')
    expect(field('Keep for').find('select').exists()).toBe(false)
    expect(field('Keep for').text()).toContain('end of the day')
  })
})
