import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import HomePage from '../HomePage.vue'
import { apiService } from '../../services/api.js'

vi.mock('../../services/api.js', () => ({
  apiService: Object.fromEntries(
    ['getFamilyMembers', 'getDailyTasks', 'getWeather', 'completeTask', 'undoTaskCompletion', 'getRecurringTasks',
      'createRecurringTask', 'updateRecurringTask', 'deleteRecurringTask', 'deleteFamilyMember', 'updateFamilyMember', 'getMeals'].map((name) => [name, vi.fn()]),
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
    await wrapper.find('.task').trigger('click')
    await flushPromises()
    expect(apiService.completeTask).toHaveBeenCalledWith('pill-2026-12-21')
  })

  it('drops yesterday\'s list as soon as the day changes', async () => {
    vi.setSystemTime(new Date(2026, 11, 20, 23, 59, 30))
    apiService.getDailyTasks.mockImplementation(async (date) => (date === '2026-12-20' ? [pill(date)] : []))
    await open()
    expect(wrapper.findAll('.task')).toHaveLength(1)
    await advance(MINUTE)
    expect(wrapper.findAll('.task')).toHaveLength(0)
  })

  it('refreshes every 5 minutes and keeps the list if that fails', async () => {
    await open()
    apiService.getDailyTasks.mockRejectedValue(new Error('Network Error'))
    await advance(5 * MINUTE)
    expect(apiService.getDailyTasks).toHaveBeenCalledTimes(2)
    expect(wrapper.findAll('.task')).toHaveLength(1)
  })

  it('lists any time tasks before the morning, but after late ones', async () => {
    apiService.getDailyTasks.mockResolvedValue([
      pill('2026-12-21', { task_id: '1', task_name: 'Pills' }),
      pill('2026-12-21', { task_id: '2', task_name: 'Vacuum', due_time: 'Anytime' }),
      pill('2026-12-19', { task_id: '3', task_name: 'Litter', due_time: 'Evening' }),
    ])
    await open()
    expect(wrapper.findAll('.task').map((t) => t.text().match(/Pills|Vacuum|Litter/)[0])).toEqual(['Litter', 'Vacuum', 'Pills'])
  })

  it('says how late a carried-over chore is', async () => {
    apiService.getDailyTasks.mockResolvedValue([pill('2026-12-18', { task_name: 'Litter', days_late: 2 })])
    await open()
    expect(wrapper.find('.note').text()).toBe('2 days late')
  })

  it('turns a task overdue at its time, without reloading', async () => {
    vi.setSystemTime(new Date('2026-12-20T16:59:30Z'))
    await open()
    expect(wrapper.find('.task').classes()).toContain('open')
    await advance(MINUTE)
    expect(wrapper.find('.task').classes()).toContain('overdue')
    expect(apiService.getDailyTasks).toHaveBeenCalledTimes(1)
  })
})

describe('Ticking off tasks', () => {
  // A promise to settle by hand, for testing what shows in between
  function hold(fn) {
    let settle
    fn.mockImplementationOnce(() => new Promise((resolve, reject) => { settle = { resolve, reject } }))
    return { resolve: async (v) => { settle.resolve(v); await flushPromises() }, reject: async () => { settle.reject(new Error('Network Error')); await flushPromises() } }
  }
  const serve = (...tasks) => apiService.getDailyTasks.mockResolvedValue(tasks)
  const a = (extra) => pill('2026-12-20', { task_id: 'a', task_name: 'A', ...extra })
  const b = (extra) => pill('2026-12-20', { task_id: 'b', task_name: 'B', ...extra })
  const open_ = () => wrapper.findAll('.task:not(.done) .title').map((t) => t.text())
  const tap = (title) => wrapper.findAll('.task').find((t) => t.find('.title').text() === title).trigger('click')

  it('shows a tap before the server answers', async () => {
    serve(a())
    await open()
    const saving = hold(apiService.completeTask)
    await tap('A')
    expect(open_()).toEqual([])
    expect(wrapper.find('.summary').text()).toBe('1 done')
    serve(a({ status: 'Completed' }))
    await saving.resolve({})
    expect(wrapper.find('.summary').text()).toBe('1 done')
  })

  it('puts the task back and says so if saving fails, then clears the message', async () => {
    serve(a())
    await open()
    apiService.completeTask.mockRejectedValueOnce(new Error('Network Error'))
    await tap('A')
    await flushPromises()
    expect(open_()).toEqual(['A'])
    expect(wrapper.find('.notice').text()).toBe("Can't update tasks")
    await advance(MINUTE)
    expect(wrapper.find('.notice').exists()).toBe(false)
  })

  it('says so right away when offline, and keeps saying so until tasks load again', async () => {
    serve(a())
    await open()
    apiService.completeTask.mockRejectedValueOnce(new Error('Network Error'))
    const reload = hold(apiService.getDailyTasks)
    await tap('A')
    await flushPromises()
    expect(wrapper.find('.notice').exists()).toBe(true) // the reload has not failed yet
    await reload.reject()
    await advance(MINUTE)
    expect(wrapper.find('.notice').exists()).toBe(true)
    await advance(5 * MINUTE)
    expect(wrapper.find('.notice').exists()).toBe(false)
  })

  it('undoes a done task', async () => {
    serve(a({ status: 'Completed' }))
    await open()
    await wrapper.find('.summary').trigger('click')
    serve(a())
    await tap('A')
    await flushPromises()
    expect(apiService.undoTaskCompletion).toHaveBeenCalledWith('a')
    expect(open_()).toEqual(['A'])
  })

  it('ignores a second tap while the first is saving', async () => {
    serve(a())
    await open()
    const saving = hold(apiService.completeTask)
    await tap('A')
    await wrapper.find('.summary').trigger('click')
    await tap('A')
    expect(apiService.undoTaskCompletion).not.toHaveBeenCalled()
    await saving.resolve({})
  })

  it('does not bring back a task when an older list arrives late', async () => {
    serve(a())
    await open()
    const refresh = hold(apiService.getDailyTasks)
    await advance(5 * MINUTE)
    serve(a({ status: 'Completed' }))
    await tap('A')
    await flushPromises()
    await refresh.resolve([a()])
    expect(open_()).toEqual([])
  })

  it('does not flicker when two tasks are tapped quickly', async () => {
    serve(a(), b())
    await open()
    const first = hold(apiService.completeTask)
    const second = hold(apiService.completeTask)
    await tap('A')
    await tap('B')
    serve(a({ status: 'Completed' }), b())
    await first.resolve({})
    expect(open_()).toEqual([])
    serve(a({ status: 'Completed' }), b({ status: 'Completed' }))
    await second.resolve({})
    expect(open_()).toEqual([])
    expect(wrapper.find('.summary').text()).toBe('2 done')
  })
})

describe('Main screen', () => {
  it('says so if tasks cannot be loaded, instead of looking caught up', async () => {
    apiService.getDailyTasks.mockRejectedValue(new Error('Network Error'))
    await open()
    expect(wrapper.find('.notice').text()).toBe("Can't update tasks")
  })

  it('does not blame tasks when only the weather fails', async () => {
    apiService.getWeather.mockRejectedValue(new Error('Network Error'))
    await open()
    expect(wrapper.find('.notice').exists()).toBe(false)
    expect(wrapper.find('.condition').text()).toBe('No weather')
  })

  it('shows House tasks in the strip', async () => {
    apiService.getDailyTasks.mockResolvedValue([pill('2026-12-20', { task_name: 'Bulbs', assigned_to: 'house', due_time: 'Anytime' })])
    await open()
    expect(wrapper.find('.strip .title').text()).toBe('Bulbs')
    expect(wrapper.find('.column .task').exists()).toBe(false)
  })

  it('keeps the weather and tabs on every tab', async () => {
    await open()
    for (const name of ['Meals', 'Admin', 'Activities']) {
      await button(name).trigger('click')
      await flushPromises()
      expect(wrapper.find('.panel').exists()).toBe(true)
      expect(button(name).attributes('aria-current')).toBe('page')
    }
  })

  it('opens Admin from Add task, until the new form is connected', async () => {
    await open()
    await wrapper.find('.add').trigger('click')
    expect(button('Admin').attributes('aria-current')).toBe('page')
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

  it('saves which picture a person has', async () => {
    await open()
    await button('Admin').trigger('click')
    await flushPromises()
    await button('Edit').trigger('click')
    await field('Picture').find('select').setValue('man')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(apiService.updateFamilyMember).toHaveBeenCalledWith('b', expect.objectContaining({ person_icon: 'man' }))

    await button('+ Add Member').trigger('click')
    await field('Type').find('select').setValue('Pet')
    expect(field('Picture')).toBeUndefined()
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
