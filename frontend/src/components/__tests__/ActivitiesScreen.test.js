import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import ActivitiesScreen from '../ActivitiesScreen.vue'
import { activitiesSampleData } from './activitiesSampleData.js'

const open = (props = {}) => mount(ActivitiesScreen, { props: { ...activitiesSampleData, ...props } })
const column = (wrapper, name) => wrapper.findAll('.column').find((c) => c.find('h2').text() === name)
const titles = (el) => el.findAll('.title').map((t) => t.text())

describe('ActivitiesScreen', () => {
  it('groups tasks: overdue, any time, morning, afternoon, evening', () => {
    const periods = ['evening', 'afternoon', 'morning', 'anytime']
    const tasks = periods.map((period) => ({ id: period, title: period, period, status: 'open' }))
    const wrapper = open({ tasksByMember: { bob: [...tasks, { id: 'x', title: 'late', period: 'morning', status: 'overdue' }] } })
    const bob = column(wrapper, 'Bob')
    expect(bob.findAll('h3').map((h) => h.text())).toEqual(['Overdue', 'Any time', 'Morning', 'Afternoon', 'Evening'])
    expect(titles(bob)).toEqual(['late', 'anytime', 'morning', 'afternoon', 'evening'])
  })

  it('counts overdue tasks on the badge', () => {
    const wrapper = open()
    expect(column(wrapper, 'Layla').find('.badge').text()).toBe('2 overdue')
    expect(column(wrapper, 'Bob').find('.badge').exists()).toBe(false)
  })

  it('says how late a task is', () => {
    expect(column(open(), 'Layla').find('.note').text()).toBe('3 days late')
  })

  it('hides done tasks until opened, then lets them be undone', async () => {
    const wrapper = open()
    const marjorie = column(wrapper, 'Marjorie')
    expect(marjorie.find('.task.done').exists()).toBe(false)
    expect(marjorie.find('.summary').text()).toBe('2 done')
    await marjorie.find('.summary').trigger('click')
    await marjorie.find('.task.done').trigger('click')
    expect(wrapper.emitted('toggle')[0][0]).toMatchObject({ status: 'done' })
  })

  it('invites House tasks when there are none', () => {
    expect(open({ houseTasks: [] }).find('.strip').text()).toContain('Jobs anyone can do go here')
  })

  it('puts names under the faces with six members', () => {
    expect(open().find('.many').exists()).toBe(false)
    const members = [...activitiesSampleData.members, { id: 'z', name: 'Zoe', icon: 'woman' }]
    expect(open({ members }).findAll('.many')).toHaveLength(6)
  })

  it('colors faces by the member\'s color, not their id', () => {
    const members = [{ id: '8a39a73f', name: 'Bob', icon: 'man', color: 'bob' }]
    expect(open({ members }).find('svg.face').attributes('data-member')).toBe('bob')
  })
})
