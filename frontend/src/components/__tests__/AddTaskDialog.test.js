import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import AddTaskDialog from '../AddTaskDialog.vue'
import { activitiesSampleData } from './activitiesSampleData.js'

let wrapper
const open = (props = {}) => {
  wrapper = mount(AddTaskDialog, { props: { members: activitiesSampleData.members, ...props }, attachTo: document.body })
}
const button = (text) => wrapper.findAll('button').find((b) => b.text() === text)
const pick = (...names) => names.reduce((p, name) => p.then(() => button(name).trigger('click')), Promise.resolve())
const title = () => wrapper.find('#add-task-title')
const date = () => wrapper.find('input[type="date"]')
const hint = () => wrapper.find('.hint').text()
async function save() {
  await wrapper.find('form').trigger('submit')
  return wrapper.emitted('save')?.at(-1)[0]
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 21, 22)) // already Dec 22 in UTC
})
afterEach(() => {
  wrapper.unmount()
  vi.useRealTimers()
})

describe('AddTaskDialog', () => {
  it('sends a bath every 6 weeks for both dogs', async () => {
    open()
    await title().setValue('  Bath ')
    await pick('Layla', 'Lucy', 'Every...')
    expect(date().element.value).toBe('2026-12-21')
    await date().setValue('2027-01-04')
    expect(await save()).toEqual({
      title: 'Bath', assignees: ['layla', 'lucy'], period: 'anytime', repeat: { unit: 'week', every: 6 }, startDate: '2027-01-04',
    })
  })

  it('sends a one-time House task without a date', async () => {
    open()
    await title().setValue('Buy light bulbs')
    await pick('Bob', 'House')
    expect(hint()).toBe("Stays until it's done")
    expect(await save()).toEqual({
      title: 'Buy light bulbs', assignees: ['house'], period: 'anytime', repeat: { unit: 'once', every: 0 }, startDate: null,
    })
  })

  it('explains what the choices mean', async () => {
    open()
    await pick('Evening')
    expect(hint()).toBe('Due today')
    await pick('Weekly')
    expect(hint()).toBe('Every Monday')
    await date().setValue('2027-01-02')
    expect(hint()).toBe('Every Saturday')
    await pick('Monthly')
    expect(hint()).toBe('On the 2nd')
    await date().setValue('2027-01-31')
    expect(hint()).toBe('On the last day')
    await date().setValue('2027-01-30')
    expect(hint()).toBe('On the 30th, or the last day')
  })

  it('has no date to choose for daily tasks', async () => {
    open()
    await title().setValue('Pills')
    await pick('Bob', 'Daily')
    expect(date().exists()).toBe(false)
    expect((await save()).startDate).toBe(null)
  })

  it('does not turn today into a due date when switching back to Once', async () => {
    open()
    await title().setValue('Bulbs')
    await pick('House', 'Weekly', 'Once')
    expect((await save()).startDate).toBe(null)
  })

  it('needs a title and someone, and cannot be sent twice', async () => {
    open()
    expect(await save()).toBeUndefined()
    await title().setValue('Bath')
    expect(await save()).toBeUndefined()
    await pick('Layla')
    await wrapper.setProps({ saving: true })
    expect(await save()).toBeUndefined()
    expect(button('Saving').attributes('disabled')).toBeDefined()
  })

  it('closes the on-screen keyboard on Done instead of sending the form', async () => {
    open()
    expect(document.activeElement).toBe(title().element)
    const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    title().element.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
    expect(document.activeElement).not.toBe(title().element)
  })

  it('stays open while saving', async () => {
    open({ saving: true })
    await wrapper.find('.shade').trigger('click')
    await wrapper.find('.shade').trigger('keydown', { key: 'Escape' })
    await button('Cancel').trigger('click')
    expect(wrapper.emitted('close')).toBeUndefined()
  })
})
